#!/usr/bin/env python3
"""Create a reproducible, integrity-manifested archive of the upstream dist tree."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "spiderman-payload.zip")
DIST = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ROOT / "dist"
MANIFEST_NAME = "spiderman-payload-manifest.json"
CHUNK = 8 * 1024 * 1024

def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(CHUNK), b""):
            h.update(block)
    return h.hexdigest()

def main() -> None:
    if not (DIST / "index.html").is_file():
        raise SystemExit(f"{DIST}/index.html ausente; execute tools/build.py primeiro")
    files = sorted(p for p in DIST.rglob("*") if p.is_file())
    if not files:
        raise SystemExit("dist vazio")
    records = []
    for path in files:
        rel = path.relative_to(DIST).as_posix()
        if rel.startswith("/") or ".." in Path(rel).parts:
            raise SystemExit(f"Caminho inválido: {rel}")
        records.append({"path": rel, "size": path.stat().st_size, "sha256": sha256(path)})
    manifest = {
        "format": 1,
        "source": "v1shay/SpiderMan",
        "source_commit": "d51ea6d3c40bfc6a7b66c62e45a3d069be7e8ec9",
        "entry": "index.html",
        "files": records,
        "total_bytes": sum(item["size"] for item in records),
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as archive:
        archive.writestr(MANIFEST_NAME, json.dumps(manifest, separators=(",", ":"), sort_keys=True))
        for path in files:
            archive.write(path, path.relative_to(DIST).as_posix())
    with zipfile.ZipFile(OUTPUT) as archive:
        bad = archive.testzip()
        if bad:
            raise SystemExit(f"ZIP corrompido: {bad}")
        names = set(archive.namelist())
        if MANIFEST_NAME not in names or "index.html" not in names:
            raise SystemExit("Pacote final incompleto")
    print(f"Pacote: {OUTPUT}")
    print(f"Arquivos: {len(records)}")
    print(f"Payload: {manifest['total_bytes']} bytes")
    print(f"ZIP: {OUTPUT.stat().st_size} bytes")

if __name__ == "__main__":
    main()
