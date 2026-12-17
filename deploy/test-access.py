"""Linux integration tests. Uses only throwaway state and a private Unix socket."""
import json
import os
import socket
import subprocess
import tempfile
import time
from http.client import HTTPConnection
from pathlib import Path

app = Path(__file__).resolve().parents[1] / '.local/server'
origin = 'https://subdeck.test'
name = 'first.yaml'
source = 'proxies: []\nrules:\n  - MATCH,DIRECT\n'


class Local(HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(4)
        self.sock.connect(str(sock))


def request(path, status, method='GET', ip='', body=None):
    global cookie
    headers = {'Origin': origin, 'Content-Type': 'application/json', 'X-Subdeck': '1'}
    if ip:
        headers['X-Subdeck-IP'] = ip
    if body is not None:
        headers['Cookie'] = cookie
    conn = Local('localhost')
    conn.request(method, path, json.dumps(body) if body else None, headers)
    r = conn.getresponse()
    if r.getheader('Set-Cookie'):
        cookie = r.getheader('Set-Cookie').split(';')[0]
    result = r.read()
    conn.close()
    assert r.status == status, (status, r.status)
    if body is not None:
        return json.loads(result)
    if status == 200 and method == 'GET':
        assert result == source.encode()
    assert 'no-store' in r.getheader('Cache-Control')


def api(action, status=200, **data):
    return request('/subdeck/api/'+action, status, 'POST', body=data)


def change(**patch):
    global f
    f = api('access', name=name, accessRev=f['accessRev'], access={**f['access'], **patch})


with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    sock = root / 'app.sock'
    files = root / 'subs'
    files.mkdir()
    old = '/legacy.yaml'
    (files / name).write_text(source)
    (root / 'legacy.json').write_text(json.dumps({name: old}))
    (root / 'index.json').write_text(json.dumps({name: {'url': old, 'history': []}}))
    env = dict(os.environ, SUBDECK_APP=str(app), SUBDECK_FILES=str(files),
               SUBDECK_ROOT=temp, SUBDECK_ORIGIN=origin, SUBDECK_SOCKET=str(sock))
    command = ['node', str(app / 'server.cjs')]
    password = subprocess.check_output(command + ['--init'], env=env, text=True).strip()
    for run in range(2):
        cookie = ''
        if sock.exists():
            sock.unlink()
        server = subprocess.Popen(command, env=env)
        try:
            for _ in range(100):
                if sock.exists():
                    break
                time.sleep(.05)
            for action in ('access', 'rotate', 'records'):
                api(action, 401, name=name)
            items = api('login', username='admin', password=password)['files']
            if run:
                assert items[0]['url'] == f['url']
                request(old, 404)
                request(f['url'], 404)
                change(paused=False)
                request(f['url'], 200)
                break
            f, = items
            second = api('create', name='other.yml', source=source)['files'][1]
            request(old, 200)
            stale = f['accessRev']
            change(paused=True)
            request(old, 404)
            request(old+'?refresh=1', 404, 'HEAD')
            request(second['url'], 200)
            api('rotate', 409, name=name, accessRev=stale)
            change(paused=False, until=1)
            request(old, 404)
            for rule in ('bad', '192.0.2.1/33', '::1/129', '127.0.0.1,8.8.8.8'):
                api('access', 400, name=name, accessRev=f['accessRev'], access={**f['access'], 'allow':[rule]})
            change(until=int(time.time()*1000)+60000, allow=['192.0.2.0/24','2001:db8::/32','198.51.100.1'])
            for ip in ('', '198.51.100.2', '2001:db9::1'):
                request(old,404,ip=ip)
            for ip in ('192.0.2.99','::ffff:192.0.2.9','198.51.100.1','2001:db8::1'):
                request(old,200,ip=ip)
            rows = api('records', name=name)['records']
            assert {r['result'] for r in rows} == {'allowed','denied','expired','paused','unknown'}
            assert rows[0]['ip'] == '2001:db8:0::/48' and rows[1]['ip'] == '198.51.100.*'
            for _ in range(2):
                f = api('rotate', name=name, accessRev=f['accessRev'])
                request(old,404,ip='192.0.2.9')
                request(f['url'],404)
                request(f['url'],200,ip='192.0.2.9')
                old = f['url']
            old = '/legacy.yaml'
            for _ in range(102):
                request(f['url'],404)
            assert len(api('records',name=name)['records']) == 100
            change(allow=[], audit=False, paused=True, until=None)
            request(f['url'],404)
            assert not api('records',name=name)['records']
        finally:
            server.terminate()
            server.wait(timeout=5)
print('Subscription controls, migration, token rotation, isolation, audit and persistence passed')
