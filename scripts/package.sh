#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p releases
python3 - <<'PY'
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import re
root = Path("addons/loglens")
version = re.search(r"^  version: '(\d+\.\d+\.\d+)'$", (root / "conf.yml").read_text(), re.M)
if not version:
    raise SystemExit("Expected numeric semantic version")
dist = root / "Frontend/Components/loglens/dist"
if not (dist / "index.html").is_file():
    raise SystemExit("Run scripts/build.sh before packaging")
files = {p: root / p for p in ["conf.yml", "LogLens.php", "Support/CustomRules.php", "Support/Discord.php",
    "Routes/loglens.php", "Frontend/sidebar.json", "Frontend/Components/icon.svg", "README.md"]}
files["LICENSE"] = Path("LICENSE")
for path in dist.rglob("*"):
    if not path.is_file():
        continue
    if path.suffix not in {".js", ".css", ".svg", ".html", ".json", ".woff2", ".png"}:
        raise SystemExit(f"Unexpected asset: {path}")
    files[path.relative_to(root).as_posix()] = path
out = Path(f"releases/loglens-{version[1]}.fpa")
tmp = out.with_suffix(".tmp")
with ZipFile(tmp, "w") as archive:
    for name, path in sorted(files.items()):
        if path.is_symlink() or not path.resolve().is_relative_to(Path.cwd()):
            raise SystemExit(f"Unsafe input: {path}")
        info = ZipInfo(name)
        info.external_attr = 0o100644 << 16
        archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(tmp) as archive:
    if archive.testzip() is not None:
        raise SystemExit("Corrupt archive")
tmp.replace(out)
print(out)
PY
cd releases
version=$(sed -n "s/^  version: '\(.*\)'$/\1/p" ../addons/loglens/conf.yml)
sha256sum "loglens-$version.fpa" > SHA256SUMS
sha256sum -c SHA256SUMS
