import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = [
    "manifest.json",
    "background.js",
    "content.js",
    "popup.html",
    "popup.js",
    "styles.css",
    "icon.png",
    "LICENSE",
]


def build():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8-sig"))
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    target = dist / f"chatgpt-voice-reader-{manifest['version']}.xpi"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in FILES:
            archive.write(ROOT / name, name)
    print(target)


if __name__ == "__main__":
    build()
