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
    # Real swimming state: distinct from high-speed surface skim.
    replace_once("game/city_actions.gd",
        "var skim=false\nvar surf_age=0.",
        "var skim=false\nvar swimming=false\nvar swim_age=0.\nvar swim_travel=0.\nvar dive_requested=false\nvar surf_age=0.")
    replace_once("game/city_actions.gd",
        "\tskim=false\n\trebound_lock=0.",
        "\tskim=false\n\tswimming=false\n\tswim_age=0.\n\tswim_travel=0.\n\trebound_lock=0.")
    replace_once("game/city_actions.gd",
        """func touchdown(before:Vector3,dt:float,c:Dictionary)->bool:
\tvar pos:Vector3=actor.position""",
        """func touchdown(before:Vector3,dt:float,c:Dictionary)->bool:
\tvar pos:Vector3=actor.position
\t# Enter swimming only while airborne below the ocean surface and clear of
\t# street geometry. The city collision query rejects roads, piers and land.
\tif not actor.grounded and actor.anchor.is_empty() and pos.y < -.55 and pos.y > -18.:
\t\tvar blocked := actor.street.hit(pos+U*2.,pos-U*3.)
\t\tif not blocked:
\t\t\tif not swimming:
\t\t\t\tswim_age=0.
\t\t\t\tswim_travel=0.
\t\t\t\tskim=false
\t\t\t\tactor.cue.emit("skim",.42)
\t\t\tswimming=true
\t\t\tactor.position.y=clampf(actor.position.y,-1.25,-.82)
\t\t\tactor.velocity.y=move_toward(actor.velocity.y,0.,dt*18.)
\t\t\tactor._air_jump_available=true
\t\t\tactor._air_from_swing=false
\t\t\tactor._air_flip_time=0.
\t\t\treturn true
\tif swimming:
\t\tif pos.y > -.48 or actor.grounded or not actor.anchor.is_empty():
\t\t\tswimming=false
\t\telse:
\t\t\tactor.position.y=clampf(actor.position.y,-2.8,-.82)
\t\t\treturn true""")
    replace_once("game/city_actions.gd",
        "func steer_water(dt,wish,sprint):",
        """func steer_swim(dt,wish,sprint,dive=false,surface=false):
\tvar flat := actor.velocity.slide(U)
\tvar speed := flat.length()
\tvar heading := flat.normalized() if speed > .15 else actor.look
\tif wish.length_squared() > .01:
\t\tvar target := wish.normalized()
\t\tvar angle := heading.signed_angle_to(target,U)
\t\theading=heading.rotated(U,clampf(angle,-dt*2.1,dt*2.1))
\t\tvar cruise := 7.5 if sprint else 4.8
\t\tspeed=move_toward(speed,cruise,dt*(5.5 if sprint else 4.0))
\telse:
\t\tspeed=move_toward(speed,0.,dt*1.8)
\tvar target_y := -2.35 if dive else (-.55 if surface else -1.18)
\tvar vertical := clampf((target_y-actor.position.y)*3.4,-2.8,2.8)
\tactor.velocity=heading*speed+U*vertical
\tactor.position.y=move_toward(actor.position.y,target_y,dt*(2.8 if surface else 1.7))
\tswim_age+=dt
\tswim_travel+=speed*dt

func steer_water(dt,wish,sprint):""")
    replace_once("game/traversal.gd",
        """func _integrate(dt: float, wish: Vector3, sprint: bool) -> void:
\tif nyc_active and actions.skim""",
        """func _integrate(dt: float, wish: Vector3, sprint: bool) -> void:
\tif nyc_active and actions.swimming and anchor.is_empty():
\t\tactions.steer_swim(dt,wish,sprint,actions.dive_requested,false)
\t\treturn
\tif nyc_active and actions.skim""")
    replace_once("game/city_actions.gd",
        "func step(dt:float,c:Dictionary)->bool:\\n\\tcooldown=maxf",
        "func step(dt:float,c:Dictionary)->bool:\\n\\tdive_requested=c.get(\\\"dive\\\",false)\\n\\tcooldown=maxf")
    replace_once("game/city_actions.gd",
        "func water_draw(dt):\\n\\tif actor.pole.active",
        "func swim_balance(hero):\\n\\tvar beat := sin(swim_travel*2.7)\\n\\tvar wave := sin(swim_travel*1.35)\\n\\tfor side in [true,false]:\\n\\t\\tvar prefix := \"Left\" if side else \"Right\"\\n\\t\\tvar sign := 1. if side else -1.\\n\\t\\tvar arm := hero.bone(prefix+\"Arm\")\\n\\t\\tvar elbow := hero.bone(prefix+\"ForeArm\")\\n\\t\\tvar leg := hero.bone(prefix+\"UpLeg\")\\n\\t\\tvar knee := hero.bone(prefix+\"Leg\")\\n\\t\\tif arm >= 0:hero.rotate_joint(arm,Vector3.RIGHT,sign*(.72+.58*beat))\\n\\t\\tif elbow >= 0:hero.rotate_joint(elbow,Vector3.RIGHT,-(.48+.34*beat))\\n\\t\\tif leg >= 0:hero.rotate_joint(leg,Vector3.RIGHT,sign*.32*wave)\\n\\t\\tif knee >= 0:hero.rotate_joint(knee,Vector3.RIGHT,-.42-.24*wave)\\n\\nfunc water_draw(dt):\\n\\tif actor.pole.active")
    replace_once("game/traversal.gd",
        "func _update_pose(wish: Vector3, sprint: bool) -> void:\\n\\tif nyc_active and actions.skim:",
        "func _update_pose(wish: Vector3, sprint: bool) -> void:\\n\\tif nyc_active and actions.swimming:\\n\\t\\tphase=\"Swimming\"\\n\\t\\thero.play_motion(\"fall\")\\n\\t\\treturn\\n\\tif nyc_active and actions.skim:")
    replace_once("game/traversal.gd",
        "\\t\\tif actions.skim:actions.surf_balance(hero)\\n\\t\\tif actions.hold or actions.skim:",
        "\\t\\tif actions.skim:actions.surf_balance(hero)\\n\\t\\tif actions.swimming:actions.swim_balance(hero)\\n\\t\\tif actions.hold or actions.skim or actions.swimming:")
    print("Android tuning and nearby pedestrian collision capsules applied.")
if __name__ == "__main__":
    main()
