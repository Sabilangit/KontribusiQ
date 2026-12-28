"""Bake editable Blender armatures to indexed vertex animation for offline compositing.

blender -b --python frontend/scripts/living-paintings/rig.py -- MEMBER WORK_DIR
The optional --save-blend retains the armatures, UV layers, and baked motion.
"""

import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from scenes import FPS, FRAMES, SCENES, dragon_sway, motion


def ramp(values, start, end):
    part = np.clip((values-start)/(end-start), 0, 1)
    return part * part * (3-2*part)


def joint_weights(name, joint, xx, yy, x, y, rx, ry):
    distance = ((xx-x)/rx)**2 + ((yy-y)/ry)**2
    standard = np.clip(1-distance, 0, 1)**2
    # Keep weight on the tips of wings and tails, far from the shoulder joint.
    if name == "crane" and joint == "far-wing":
        return 2.5*ramp(yy, 293, 148)*ramp(xx, 285, 190)
    if name == "crane" and joint == "near-wing":
        return 2.6*ramp(xx, 276, 430)*ramp(yy, 270, 330)
    if name == "fox" and joint == "tail-tip":
        return 1.8*ramp(xx, 177, 51)*ramp(yy, 373, 322)
    if name == "fox" and joint == "fore-paw":
        return 1.9*ramp(xx, 404, 483)*ramp(yy, 331, 381)
    if name == "fox" and joint == "hind-leg":
        return 1.9*ramp(xx, 221, 92)*ramp(yy, 373, 439)
    if name == "dragon":
        return 2.25*standard
    if joint == "tail" and name in ("kohaku", "asagi"):
        return 2.1*ramp(yy, y-51, y+31)
    return standard


def rig(actor):
    name, contour = actor["name"], np.asarray(actor["path"])
    cx, cy = actor["pivot"]
    low, high = contour.min(axis=0) - 10, contour.max(axis=0) + 10
    xs = np.linspace(low[0], high[0], math.ceil((high[0]-low[0]) / 8) + 1)
    ys = np.linspace(low[1], high[1], math.ceil((high[1]-low[1]) / 8) + 1)
    xx, yy = np.meshgrid(xs, ys)
    sx, sy = (high - low) / 3.3
    # A shallow curved surface gives the UVs depth when a bone pitches.
    zz = 18 * np.exp(-.5*((xx-cx)/sx)**2 - .5*((yy-cy)/sy)**2)
    corners = np.stack([xx, -yy, zz], axis=-1).reshape(-1, 3)
    uv = np.stack([xx / 543, yy / 724], axis=-1).reshape(-1, 2)
    indices = []
    for row in range(len(ys)-1):
        for col in range(len(xs)-1):
            i = row * len(xs) + col
            j = i + len(xs)
            indices += [(i,j,i+1), (i+1,j,j+1)]

    geo = bpy.data.meshes.new(name + " pigment surface")
    geo.from_pydata(corners.tolist(), [], indices)
    geo.update()
    surface = bpy.data.objects.new(name + " painting", geo)
    bpy.context.collection.objects.link(surface)
    paint_uv = geo.uv_layers.new(name="Pigment")
    for loop in geo.loops:
        u, v = uv[loop.vertex_index]
        paint_uv.data[loop.index].uv = (u, 1-v)

    skeleton = bpy.data.armatures.new(name + " joints")
    armature = bpy.data.objects.new(name + " armature", skeleton)
    bpy.context.collection.objects.link(armature)
    bpy.context.view_layer.objects.active = armature
    armature.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    root = skeleton.edit_bones.new("body")
    root.head, root.tail = (cx,-cy,0), (cx,-cy+24,0)
    for joint, (x,y), _ in actor["joints"]:
        bone = skeleton.edit_bones.new(joint)
        bone.head, bone.tail = (x,-y,0), (x,-y+18,0)
        bone.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")
    armature.select_set(False)
    modifier = surface.modifiers.new("Anatomical articulation", "ARMATURE")
    modifier.object = armature
    modifier.use_deform_preserve_volume = True

    local_weights = []
    for joint, (x,y), (rx,ry) in actor["joints"]:
        local_weights.append(joint_weights(name, joint, xx, yy, x, y, rx, ry).ravel())
    local = np.array(local_weights)
    body_weight = np.maximum(.12, 1-local.sum(axis=0))
    all_weights = np.vstack([body_weight, local])
    all_weights /= all_weights.sum(axis=0)
    for label, weights in zip(["body", *(j[0] for j in actor["joints"])], all_weights):
        group = surface.vertex_groups.new(name=label)
        for idx in np.flatnonzero(weights > .001):
            group.add([int(idx)], float(weights[idx]), "REPLACE")
    for bone in armature.pose.bones:
        bone.rotation_mode = "XYZ"

    return surface, armature, uv.astype("f4"), np.asarray(indices, dtype="i4")


def bake(member, output, save_blend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_end = FRAMES
    actors = [(actor, *rig(actor)) for actor in SCENES[member]]
    result = {}
    for actor, surface, _, uv, indices in actors:
        key = actor["name"]
        result[f"{key}_uv"] = uv
        result[f"{key}_indices"] = indices
        result[f"{key}_frames"] = np.empty((FRAMES, len(surface.data.vertices), 3), dtype="f4")
    graph = bpy.context.evaluated_depsgraph_get()
    for frame in range(FRAMES):
        for actor, _, armature, _, _ in actors:
            translation, gestures = motion(member, actor["name"], frame/FRAMES)
            dx, dy, dz, heading, scale = translation
            body = armature.pose.bones["body"]
            body.location = (dx, -dy, dz)
            body.scale = (scale,) * 3
            body.rotation_euler.z = -math.radians(heading)
            for joint, angles in gestures.items():
                armature.pose.bones[joint].rotation_euler = [math.radians(angle) for angle in angles]
            if member == "ridho":
                for joint, (sway_x, sway_y) in dragon_sway(frame/FRAMES).items():
                    armature.pose.bones[joint].location = (sway_x, -sway_y, 0)
            if save_blend:
                for bone in armature.pose.bones:
                    bone.keyframe_insert(data_path="location", frame=frame+1)
                    bone.keyframe_insert(data_path="rotation_euler", frame=frame+1)
                body.keyframe_insert(data_path="scale", frame=frame+1)
        bpy.context.view_layer.update()
        for actor, surface, _, _, _ in actors:
            evaluated = surface.evaluated_get(graph)
            target = result[f"{actor['name']}_frames"][frame]
            evaluated.data.vertices.foreach_get("co", target.ravel())
            target[:, 1] *= -1

    output.mkdir(parents=True, exist_ok=True)
    np.savez(output / f"{member}-rig.npz", **result)
    if save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(output / f"{member}.blend"))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:]
    bake(args[0], Path(args[1]), "--save-blend" in args)
