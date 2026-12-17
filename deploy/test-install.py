"""Run on a disposable subdeck.test or loopback VM only. Creates a real subscription."""
import http.client
import json
from pathlib import Path
import re
import ssl
import sys

settings = dict(line.split("=", 1) for line in Path("/etc/subdeck/origin").read_text().splitlines())
origin = settings["SUBDECK_ORIGIN"]
plain = origin.startswith("http://")
if plain:
    assert settings.get("SUBDECK_ALLOW_HTTP") == "1"
    assert re.fullmatch(r"http://127\.0\.0\.1(:[0-9]+)?", origin)
    domain = origin.removeprefix("http://")
else:
    domain = "subdeck.test"
    assert origin == "https://" + domain
    ctx = ssl.create_default_context(cafile="/etc/subdeck/fullchain.pem")
password = Path("/etc/subdeck/initial-password").read_text().strip()
cookie = ""


def request(method, path, status, data=None, headers=None):
    if plain:
        conn = http.client.HTTPConnection(domain, timeout=10)
    else:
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
        assert "HttpOnly" in token and "SameSite=Strict" in token
        if plain:
            assert token.startswith("subdeck_http_") and "Secure" not in token and "Path=/subdeck/" in token
        else:
            assert token.startswith("__Host-subdeck=") and "Secure" in token and "Path=/;" in token
        cookie = token.split(";")[0]
    return json.loads(content)


assert request("GET", "/subdeck", 302)[0].getheader("Location") == "/subdeck/"
assert b'rel="icon"' in request("GET", "/subdeck/", 200)[1]
api("list", 401)
request("POST", "/subdeck/api/login", 403)
request("POST", "/subdeck/api/list", 403, {}, {"Content-Type": "application/json",
        "X-Subdeck": "1", "Origin": "https://wrong.example.com"})
files = api("login", username="admin", password=password)["files"]
name = "test.yml"
source = "proxies: []\nrules:\n  - MATCH,DIRECT\n"
updated = source + "mode: rule\n"
if "--after-upgrade" in sys.argv:
    assert len(files) == 1 and files[0]["source"] == updated
    assert files[0]["url"] == Path("/root/expected-url").read_text()
    assert request("GET", files[0]["url"], 200)[1] == updated.encode()
    print("Upgrade retained password, URL, content and access")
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
print("HTTP" if plain else "HTTPS", "favicon, login, CRUD, history, conflict, restore and logout passed")
