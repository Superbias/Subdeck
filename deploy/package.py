"""Build release assets from a clean checkout after npm ci."""
import gzip
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import tarfile

root = Path(__file__).resolve().parents[1]
version = json.loads((root / "package.json").read_text())["version"]
name = "subdeck-" + version
out = root / ".local" / "release"
out.mkdir(parents=True, exist_ok=True)
for flags in ([], ["--server"]):
    subprocess.run(["node", "build.mjs", *flags], cwd=root, check=True)
shutil.copyfile(root / "Subdeck.html", out / "Subdeck.html")
paths = ["README.md", "install.sh", "deploy/subdeck.service", "deploy/http.conf",
         "deploy/https.conf", "deploy/ip.conf", "deploy/nginx.locations", "deploy/renew-nginx",
         ".local/server/index.html", ".local/server/server.cjs"]
archive = out / (name + ".tar.gz")
with gzip.GzipFile(str(archive), mode="wb", mtime=0) as stream:
    with tarfile.open(fileobj=stream, mode="w") as tar:
        for path in paths:
            content = (root / path).read_bytes().replace(b"\r\n", b"\n")
            info = tarfile.TarInfo(name + "/" + path.replace(".local/server/", "dist/"))
            info.size = len(content)
            info.mode = 0o755 if path in ("install.sh", "deploy/renew-nginx") else 0o644
            tar.addfile(info, io.BytesIO(content))
with (out / "SHA256SUMS").open("w", encoding="ascii", newline="\n") as sums:
    for item in [archive, out / "Subdeck.html"]:
        print(hashlib.sha256(item.read_bytes()).hexdigest(), item.name, sep="  ", file=sums)
print(out)
