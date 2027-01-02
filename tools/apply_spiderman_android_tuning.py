#!/usr/bin/env python3
"""Apply reviewed Android gameplay tuning to the pinned upstream source."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = ROOT / "upstream" / "SpiderMan"

def replace_once(path: str, old: str, new: str) -> None:
    target = UPSTREAM / path
    source = target.read_text(encoding="utf-8")
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"{path}: expected exactly one patch anchor, found {count}")
    target.write_text(source.replace(old, new, 1), encoding="utf-8")

def main() -> None:
    replace_once(
        "game/playtest.gd",
        'city._print.set_shader_parameter("reflection_steps", 10 if weight < .45 else (6 if weight < .84 else 4))',
        'city._print.set_shader_parameter("reflection_steps", 2 if phone else (10 if weight < .45 else (6 if weight < .84 else 4)))'
    )
    replace_once(
        "game/facade_mirror.gd",
        'var h := 240 if quality > .58 else (320 if quality > .2 else 448)',
        'var h := 160 if quality > .82 else (240 if quality > .58 else (320 if quality > .2 else 448))'
    )
    replace_once(
        "game/swing_profile.gd",
        'const AIR_GRAVITY := 20.8',
        'const AIR_GRAVITY := 23.0'
    )
    print("Android tuning applied: 2-step screen reflections, 160px high-tier facade mirror, stronger free-fall gravity.")

if __name__ == "__main__":
    main()
