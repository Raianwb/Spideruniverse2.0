#!/usr/bin/env python3
"""Guarded gameplay tuning for the Android SpiderMan payload."""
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
    replace_once("game/playtest.gd",
        'city._print.set_shader_parameter("reflection_steps", 10 if weight < .45 else (6 if weight < .84 else 4))',
        'city._print.set_shader_parameter("reflection_steps", 2 if phone else (10 if weight < .45 else (6 if weight < .84 else 4)))')
    replace_once("game/facade_mirror.gd",
        'var h := 240 if quality > .58 else (320 if quality > .2 else 448)',
        'var h := 160 if quality > .82 else (240 if quality > .58 else (320 if quality > .2 else 448))')
    replace_once("game/swing_profile.gd",
        'var drop := relaxed + AIR_GRAVITY * (1.0 + .30 * tuck - .48 * spread) * dt',
        """var descent_scale := 2.0 if velocity.y < 0.0 else 1.0
\tvar drop := relaxed + AIR_GRAVITY * descent_scale * (1.0 + .30 * tuck - .48 * spread) * dt""")
    replace_once("game/traversal.gd",
        """func _begin_step(impulse:float)->void:
\tvelocity.y=impulse""",
        """func _begin_step(impulse:float)->void:
\t# Compensate takeoff against stronger falling-only gravity.
\tvelocity.y=impulse*1.12""")
    replace_once("game/traversal.gd",
        """\telse:
\t\tvelocity.y -= G * lerpf(1.0, .35, air_float) * dt""",
        """\telse:
\t\t# Godot uses negative Y for descent. Keep ascent unchanged.
\t\tvar fall_scale := 2.0 if velocity.y < 0.0 else 1.0
\t\tvelocity.y -= G * fall_scale * lerpf(1.0, .35, air_float) * dt""")
    replace_once("game/charge_jump.gd", 'var rise := 12. + 21. * charge', 'var rise := (12. + 21. * charge) * 1.12')
    replace_once("game/thread_zip.gd",
        'actor.velocity.y=maxf(actor.velocity.y,sqrt(2.*actor.G*maxf(8.,12.-offset.y)))',
        'actor.velocity.y=maxf(actor.velocity.y,1.12*sqrt(2.*actor.G*maxf(8.,12.-offset.y)))')
    print("Android tuning applied: 2x gravity during descent, 12% launch compensation, reduced mobile reflection cost.")
if __name__ == "__main__":
    main()
