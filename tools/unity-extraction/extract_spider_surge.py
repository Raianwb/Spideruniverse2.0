#!/usr/bin/env python3
"""Extract a reviewable first-pass inventory from a Unity game data folder.

Usage:
  python extract_spider_surge.py /path/to/SPIDER SURGE_Data output_dir

This exports source data only; it does not convert a rigged Unity character to GLB.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import UnityPy

EXPORT_TYPES = {
    "Texture2D",
    "Sprite",
    "Mesh",
    "AudioClip",
    "AnimationClip",
    "Animator",
    "Avatar",
    "GameObject",
    "Transform",
    "SkinnedMeshRenderer",
    "MonoBehaviour",
    "Material",
}

def safe_name(value: str, fallback: str) -> str:
    value = re.sub(r"[^A-Za-z0-9._-]+", "_", value or "").strip("._")
    return (value[:100] or fallback)

def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, default=str), encoding="utf-8")

def object_name(obj) -> str:
    try:
        name = obj.peek_name()
        if name:
            return str(name)
    except Exception:
        pass
    try:
        data = obj.parse_as_object()
        name = getattr(data, "m_Name", None)
        if name:
            return str(name)
    except Exception:
        pass
    return f"{obj.type.name}_{obj.path_id}"

def export_object(obj, out: Path, stem: str) -> str:
    kind = obj.type.name
    data = obj.parse_as_object()

    if kind == "Texture2D":
        if data.m_Width:
            path = out / "textures" / f"{stem}.png"
            path.parent.mkdir(parents=True, exist_ok=True)
            data.image.save(path)
            return str(path.relative_to(out))
    elif kind == "Sprite":
        path = out / "sprites" / f"{stem}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        data.image.save(path)
        return str(path.relative_to(out))
    elif kind == "Mesh":
        path = out / "meshes_obj" / f"{stem}.obj"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data.export(), encoding="utf-8", newline="")
        return str(path.relative_to(out))
    elif kind == "AudioClip":
        exported = []
        for sample_name, payload in data.samples.items():
            filename = safe_name(str(sample_name), stem)
            path = out / "audio" / f"{stem}_{filename}.wav"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(payload)
            exported.append(str(path.relative_to(out)))
        return "; ".join(exported)
    elif kind in {"AnimationClip", "Animator", "Avatar", "GameObject", "Transform",
                  "SkinnedMeshRenderer", "MonoBehaviour", "Material"}:
        # Keep Unity's serialized fields for later hierarchy/animation reconstruction.
        try:
            tree = obj.parse_as_dict()
        except Exception:
            tree = {"raw_data_hex": obj.get_raw_data().hex()}
        path = out / "unity_json" / kind / f"{stem}.json"
        write_json(path, tree)
        return str(path.relative_to(out))
    return ""

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("unity_data", type=Path, help="Unity *_Data folder or extracted asset directory")
    parser.add_argument("output", type=Path, help="Output directory")
    args = parser.parse_args()

    source = args.unity_data.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not source.exists():
        parser.error(f"Source path does not exist: {source}")

    output.mkdir(parents=True, exist_ok=True)
    print(f"Loading Unity data: {source}", flush=True)
    env = UnityPy.load(str(source))

    manifest = []
    errors = []
    counts = {}
    for index, obj in enumerate(env.objects, start=1):
        kind = obj.type.name
        counts[kind] = counts.get(kind, 0) + 1
        if kind not in EXPORT_TYPES:
            continue

        raw_name = object_name(obj)
        stem = f"{safe_name(raw_name, kind)}__{obj.path_id}"
        record = {
            "type": kind,
            "name": raw_name,
            "path_id": int(obj.path_id),
            "assets_file": str(getattr(obj.assets_file, "name", "")),
            "export": None,
        }
        try:
            exported = export_object(obj, output, stem)
            record["export"] = exported or None
        except Exception as exc:
            record["error"] = f"{type(exc).__name__}: {exc}"
            errors.append({**record, "error": record["error"]})
        manifest.append(record)

        if index % 250 == 0:
            print(f"Scanned {index}/{len(env.objects)} Unity objects...", flush=True)

    report = {
        "unitypy_version": getattr(UnityPy, "__version__", "unknown"),
        "source": str(source),
        "total_objects": len(env.objects),
        "type_counts": dict(sorted(counts.items())),
        "exported_or_indexed_objects": len(manifest),
        "errors": errors,
        "objects": manifest,
    }
    write_json(output / "manifest.json", report)
    print(json.dumps({
        "total_objects": report["total_objects"],
        "type_counts": report["type_counts"],
        "indexed": report["exported_or_indexed_objects"],
        "errors": len(errors),
        "manifest": str(output / "manifest.json"),
    }, ensure_ascii=False, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
