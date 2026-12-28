"""Render the KontribusiQ guide as transparent frames.

blender -b -t 2 --python render-team-guide.py -- OUTPUT_DIR [FRAME]
Frames 0–7 walk, 8–15 point, 16–23 celebrate, 24 rest.
Pack the PNG frames in order using ImageMagick 7 from the repository root:

magick montage -background none OUTPUT_DIR/*.png -tile 8x4 -geometry +0+0 \
    -quality 88 frontend/static/img/team/kontribusiq-guide.webp
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
output = Path(args[0])
output.mkdir(parents=True, exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def material(name, color, roughness=.32, metal=0):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_nodes = True
    bsdf = result.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    return result


blue = material("Cobalt enamel", (.027, .137, .8), .33, .12)
edge = material("Ultramarine rubber", (.013, .035, .19), .48)
ink = material("Ink blue joints", (.009, .017, .051), .38)
white = material("Porcelain", (.85, .92, 1), .29)
mint = material("Mint inlay", (.09, .88, .67), .28)
eye = material("Graphite", (.006, .012, .026), .19)


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def mesh(location, scale, mat, parent, bevel=None):
    if bevel is None:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12)
        obj = bpy.context.object
    else:
        bpy.ops.mesh.primitive_cube_add(size=2)
        obj = bpy.context.object
    obj.scale = scale
    if bevel is not None:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        mod = obj.modifiers.new("Rounded mould", "BEVEL")
        mod.width = bevel
        mod.segments = 5
        obj.modifiers.new("Weighted corners", "WEIGHTED_NORMAL")
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.parent = parent
    obj.location = location
    obj.data.materials.append(mat)
    return obj


def line(points, radius, mat, parent, loop=False):
    curve = bpy.data.curves.new("Inlay", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for p, coords in zip(spline.points, points):
        p.co = (*coords, 1)
    spline.use_cyclic_u = loop
    obj = bpy.data.objects.new("Inlay", curve)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.data.materials.append(mat)


root = empty("Root")
shell = empty("Body", root)
mesh((0, .025, 1.14), (.565, .324, .535), edge, shell, .205)
mesh((0, -.035, 1.17), (.565, .294, .522), blue, shell, .225)
mesh((0, -.314, 1.35), (.35, .07, .147), edge, shell, .068)
mesh((0, -.365, 1.35), (.31, .025, .109), white, shell, .024)
eyes = []
for side in (-1, 1):
    eyes.append(mesh((side * .12, -.389, 1.352), (.035, .014, .048), eye, shell))
    mesh((side * .12 - .010, -.401, 1.373), (.010, .005, .010), white, shell)

ring = [
    (-.043 + .139 * math.cos(i * math.tau / 80), -.333, 1.012 + .139 * math.sin(i * math.tau / 80))
    for i in range(80)
]
line(ring, .023, white, shell, loop=True)
tick = [(-.048, -.354, .977), (.039, -.354, .905), (.191, -.354, 1.083)]
line(tick, .026, mint, shell)
for point in tick:
    mesh(point, (.026, .026, .026), mint, shell)

arms = []
boots = []
for side in (-1, 1):
    shoulder = empty("Shoulder", shell)
    shoulder.location = (side * .526, 0, 1.21)
    mesh((side * .066, 0, -.02), (.100, .110, .114), white, shoulder)
    mesh((side * .114, 0, -.16), (.061, .065, .165), ink, shoulder)
    mesh((side * .12, -.019, -.288), (.099, .106, .097), blue, shoulder)
    glove = empty("Hand", shoulder)
    glove.location = (side * .122, -.02, -.334)
    mesh((0, -.014, -.028), (.104, .094, .103), white, glove)
    mesh((-side * .064, -.056, .006), (.048, .053, .055), white, glove)
    arms.append(shoulder)

    foot = empty("Foot", root)
    mesh((0, -.09, .079), (.151, .222, .076), ink, foot, .055)
    mesh((0, -.104, .135), (.147, .213, .093), blue, foot, .073)
    mesh((0, -.213, .149), (.137, .089, .061), white, foot, .052)
    mesh((0, .006, .24), (.073, .075, .14), ink, foot)
    mesh((0, .006, .40), (.064, .065, .12), edge, foot)
    boots.append(foot)


def pose(i):
    root.rotation_euler.z = .30
    shell.location = (0, 0, 0)
    shell.rotation_euler = (0, 0, 0)
    angle = (i % 8) * math.tau / 8
    for idx, side in enumerate((-1, 1)):
        arms[idx].rotation_euler = (0, -side * .25, 0)
        boots[idx].location = (side * .234, 0, .02)
        boots[idx].rotation_euler = (0, 0, side * .13)
        eyes[idx].scale.z = .048

    if i < 8:
        root.rotation_euler.z = .68
        shell.location.z = .053 * abs(math.cos(angle))
        shell.rotation_euler.y = .085 * math.sin(angle)
        shell.rotation_euler.x = -.06
        for idx in (0, 1):
            phase = angle + idx * math.pi
            swing = math.cos(phase)
            boots[idx].location.y = .295 * swing
            boots[idx].location.z = .02 + .16 * max(0, math.sin(phase))
            boots[idx].rotation_euler.x = .31 * math.sin(phase)
            arms[idx].rotation_euler.x = .77 * swing
    elif i < 16:
        reach = math.sin((i - 7) * math.pi / 9)
        shell.rotation_euler.y = -.11 * reach
        shell.rotation_euler.z = .12 * reach
        arms[1].rotation_euler = (.28 * reach, -(.25 + 1.78 * reach), -.10)
        arms[0].rotation_euler.x = -.23 * reach
        if i in (13, 14):
            eyes[0].scale.z = eyes[1].scale.z = .018
    elif i < 24:
        t = (i - 16) / 7
        jump = math.sin(t * math.pi)
        shell.location.z = .31 * jump
        shell.rotation_euler.y = .11 * math.sin(t * math.tau)
        for idx, side in enumerate((-1, 1)):
            boots[idx].location.z += .24 * jump
            boots[idx].rotation_euler.x = -side * .22 * jump
            arms[idx].rotation_euler.y = -side * (.25 + 1.96 * jump)


def point_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def light(name, location, color, power, size):
    data = bpy.data.lights.new(name, "AREA")
    data.color, data.energy, data.shape, data.size = color, power, "DISK", size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    point_at(obj, (0, 0, 1))


bpy.ops.object.camera_add(location=(2.75, -7.8, 2.52))
camera = bpy.context.object
camera.data.type = "ORTHO"
camera.data.ortho_scale = 2.65
point_at(camera, (0, 0, 1.08))
scene = bpy.context.scene
scene.camera = camera
light("Softbox", (-3.6, -4.0, 6.0), (.83, .91, 1), 680, 4.3)
light("Warm bounce", (4.2, -3.8, 3.4), (1, .84, .67), 270, 3)
light("Rim light", (1.3, 2.5, 5.0), (.51, .76, 1), 650, 2.5)
scene.world.color = (.19, .19, .19)
scene.render.engine = "CYCLES"
scene.cycles.samples = 32
scene.cycles.use_denoising = False
scene.render.resolution_x = 176
scene.render.resolution_y = 176
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

for i in [int(args[1])] if len(args) > 1 else range(25):
    pose(i)
    scene.render.filepath = str(output / f"{i:02}.png")
    bpy.ops.render.render(write_still=True)
