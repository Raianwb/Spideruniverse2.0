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
    # Add lightweight collision capsules only to the already-promoted pedestrian actors.
    # The visual crowd remains GPU-instanced; distant pedestrians get no physics body.
    replace_once("game/city_street_life.gd",
        "\tvar animation_elapsed := 0.0",
        "\tvar animation_elapsed := 0.0\n\tvar collision_body: StaticBody3D")
    replace_once("game/city_street_life.gd",
        """\t\t\tactor.tracked = -1
\t\t\tactor.model.hide()""",
        """\t\t\tactor.tracked = -1
\t\t\tif actor.collision_body != null and is_instance_valid(actor.collision_body):
\t\t\t\tactor.collision_body.collision_layer = 0
\t\t\tactor.model.hide()""")
    replace_once("game/city_street_life.gd",
        """\tactor.model.position = Vector3(pose.x, pose.y + .018, pose.z)
\tactor.model.rotation.y = actor.yaw + PI""",
        """\tactor.model.position = Vector3(pose.x, pose.y + .018, pose.z)
\tactor.model.rotation.y = actor.yaw + PI
\t# Only detailed, nearby walkers receive a capsule. Distant crowd instances
\t# stay GPU-only to keep Android physics broadphase small.
\tvar camera := get_viewport().get_camera_3d()
\tvar eye := camera.global_position if camera != null else actor.model.global_position
\tif actor.model.global_position.distance_squared_to(eye) <= 18.0 * 18.0:
\t\tif actor.collision_body == null or not is_instance_valid(actor.collision_body):
\t\t\tvar body := StaticBody3D.new()
\t\t\tbody.name = "PedestrianContact"
\t\t\tbody.collision_layer = 1
\t\t\tbody.collision_mask = 0
\t\t\tvar collider := CollisionShape3D.new()
\t\t\tvar capsule := CapsuleShape3D.new()
\t\t\tcapsule.radius = .27
\t\t\tcapsule.height = 1.62
\t\t\tcollider.shape = capsule
\t\t\tcollider.position.y = .81
\t\t\tbody.add_child(collider)
\t\t\tadd_child(body)
\t\t\tactor.collision_body = body
\t\tactor.collision_body.global_position = actor.model.global_position
\t\tactor.collision_body.global_rotation.y = actor.model.global_rotation.y
\telse:
\t\tif actor.collision_body != null and is_instance_valid(actor.collision_body):
\t\t\tactor.collision_body.collision_layer = 0""")
    replace_once("game/city_street_life.gd",
        """\t\tif actor.tracked != -1:
\t\t\t_pose_walker(actor, delta)""",
        """\t\tif actor.tracked != -1:
\t\t\t_pose_walker(actor, delta)""")
    print("Android tuning and nearby pedestrian collision capsules applied.")
if __name__ == "__main__":
    main()
