"""Integration test for a disposable subdeck.test VM only. Creates a real subscription."""
import http.client
import json
from pathlib import Path
import re
import ssl
import sys

domain = "subdeck.test"
assert Path("/etc/subdeck/origin").read_text().strip() == "SUBDECK_ORIGIN=https://" + domain
ctx = ssl.create_default_context(cafile="/etc/subdeck/fullchain.pem")
password = Path("/etc/subdeck/initial-password").read_text().strip()
cookie = ""
origin = "https://" + domain


def request(method, path, status, data=None, headers=None):
    conn = http.client.HTTPSConnection(domain, context=ctx, timeout=10)
    conn.request(method, path, json.dumps(data) if data else None, headers or {})
    res = conn.getresponse()
    content = res.read()
    conn.close()
    assert res.status == status, (method, res.status, status)
    return res, content


def api(action, status=200, **body):
    global cookie
    res, content = request("POST", "/subdeck/api/" + action, status, body or {"test": True},
                           {"Content-Type": "application/json", "Origin": origin,
                            "X-Subdeck": "1", "Cookie": cookie})
    token = res.getheader("Set-Cookie")
    if token:
        assert "Secure" in token and "HttpOnly" in token and "SameSite=Strict" in token
        cookie = token.split(";")[0]
    return json.loads(content)


assert request("GET", "/subdeck", 302)[0].getheader("Location") == "/subdeck/"
assert b'rel="icon"' in request("GET", "/subdeck/", 200)[1]
api("list", 401)
request("POST", "/subdeck/api/login", 403)
files = api("login", username="admin", password=password)["files"]
name = "test.yml"
source = "proxies: []\nrules:\n  - MATCH,DIRECT\n"
updated = source + "mode: rule\n"
if "--after-upgrade" in sys.argv:
    assert len(files) == 1 and files[0]["source"] == updated
    assert files[0]["url"] == Path("/root/expected-url").read_text()
    assert request("GET", files[0]["url"], 200)[1] == updated.encode()
    print("Upgrade retained password, URL, content and HTTPS access")
    sys.exit()
assert not files
request("GET", "/s/" + "0" * 64, 404)
api("create", 422, name=name, source="proxies: [")
file, = api("create", name=name, source=source)["files"]
url = file["url"]
assert re.fullmatch(r"/s/[a-f0-9]{64}", url)
Path("/root/expected-url").write_text(url)
assert request("GET", url, 200)[1] == source.encode()
request("GET", "/test.yml", 404)
saved, = api("save", name=name, rev=file["rev"], source=updated)["files"]
api("save", 409, name=name, rev=file["rev"], source=source)
assert api("history", name=name, rev=saved["rev"], version=file["rev"])["source"] == source
assert request("GET", url, 200)[1] == updated.encode()
api("delete", name=name, rev=saved["rev"])
request("GET", url, 404)
api("restore", name=name, rev=saved["rev"])
assert request("GET", url, 200)[1] == updated.encode()
api("logout")
api("list", 401)
print("HTTPS, favicon, login, CRUD, history, conflict, restore and logout passed")
