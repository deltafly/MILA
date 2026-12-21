#!/usr/bin/env python3
"""Mila csomagoló — két build ugyanabból a forrásból.

    python tools/build.py            # mindkettő
    python tools/build.py store      # csak a Chrome Web Store-zip
    python tools/build.py dev        # csak a fejlesztői (GitHub release) zip

store: a /* @dev-only:start */ ... /* @dev-only:end */ blokkokat kivágja (a szabad run_js eszközt:
       MV3-szabály szerint modell által írt kód nem futhat), majd ellenőrzi, hogy nem maradt
       eval / RUN_JS / @dev-only a saját kódban, és (ha van node) szintaxis-ellenőrzést futtat.
dev:   a forrás változatlanul, run_js-sel.

Kimenet: dist/mila-<variant>-<version>.zip. Csak stdlib.
"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
INCLUDE_DIRS = ["_locales", "icons", "lib", "skills"]
INCLUDE_EXT = {".js", ".html", ".css", ".json"}
INCLUDE_FILES = ["LICENSE", "PRIVACY.md"]
EXCLUDE_FILES = {"package.json", "package-lock.json"}  # fejlesztői fájlok, nem a bővítmény része
DEV_BLOCK = re.compile(r"[ \t]*/\* @dev-only:start \*/.*?/\* @dev-only:end \*/[ \t]*\r?\n?", re.S)
FORBIDDEN = [re.compile(p) for p in (r"@dev-only", r"\bRUN_JS\b", r"\beval\s*\(", r"new\s+Function\s*\(")]


def source_files():
    for p in sorted(ROOT.iterdir()):
        if p.is_file() and p.name not in EXCLUDE_FILES and (p.suffix in INCLUDE_EXT or p.name in INCLUDE_FILES):
            yield p
    for d in INCLUDE_DIRS:
        for p in sorted((ROOT / d).rglob("*")):
            if p.is_file():
                yield p


def build(variant: str) -> Path:
    version = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8-sig"))["version"]
    DIST.mkdir(exist_ok=True)
    out = DIST / f"mila-{variant}-{version}.zip"
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        for src in source_files():
            rel = src.relative_to(ROOT)
            dst = tmp / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            if variant == "store" and src.suffix == ".js" and rel.parts[0] != "lib":
                text = src.read_text(encoding="utf-8")
                stripped, n = DEV_BLOCK.subn("", text)
                for rx in FORBIDDEN:
                    m = rx.search(stripped)
                    if m:
                        line = stripped.count("\n", 0, m.start()) + 1
                        sys.exit(f"HIBA [{variant}] {rel}:{line}: tiltott minta maradt: {m.group(0)!r}")
                dst.write_text(stripped, encoding="utf-8", newline="")
                if n:
                    print(f"  {rel}: {n} dev-only blokk kivágva")
            else:
                shutil.copy2(src, dst)
        if variant == "store" and shutil.which("node"):
            for js in tmp.glob("*.js"):
                r = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True)
                if r.returncode:
                    sys.exit(f"HIBA [{variant}] {js.name}: szintaxis-hiba a kivágás után:\n{r.stderr}")
        if out.exists():
            out.unlink()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(tmp.rglob("*")):
                if f.is_file():
                    z.write(f, f.relative_to(tmp).as_posix())
    print(f"OK  {out.relative_to(ROOT)}  ({out.stat().st_size // 1024} KB)")
    return out


def build_companion():
    """Az MCP-companion külön zipben (a release-hez): companion/server.js + README.md."""
    out = ROOT / "dist" / "mila-mcp-companion.zip"
    out.parent.mkdir(exist_ok=True)
    if out.exists():
        out.unlink()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in ("server.js", "README.md"):
            z.write(ROOT / "companion" / name, name)
    print(f"OK  {out.relative_to(ROOT)}  ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    variants = sys.argv[1:] or ["store", "dev", "companion"]
    for v in variants:
        if v == "companion":
            build_companion()
            continue
        if v not in ("store", "dev"):
            sys.exit(f"ismeretlen variáns: {v} (store | dev | companion)")
        build(v)
