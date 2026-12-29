"""blender -b -t 2 -P render.py -- /tmp/press [asset ...]
Orthographic miniatures. Units in compositor pixels, depth toward the viewer.
"""

import bpy as b
from math import pi, sin, cos
from pathlib import Path
from mathutils import Vector
import sys

args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0])
out.mkdir(exist_ok=True, parents=True)
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.world = b.data.worlds.new("Studio")
scene.world.color = (0.32, 0.37, 0.48)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"


def material(code, metal=0, rough=0.36):
    mat = b.data.materials.new(code)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Base Color"].default_value = [
        pow(int(code[i : i + 2], 16) / 255, 2.2) for i in (0, 2, 4)
    ] + [1.0]
    return mat


iron = material("262e3f", 0.6)
rubber = material("151826", 0, 0.59)
steel = material("aebecb", 0.83, 0.25)
ivory = material("fce9bf", 0.13)
brass = material("f2a64c", 0.7, 0.29)
navy = material("223963", 0.32)
blue = material("1353db", 0.18)
green = material("15c494", 0.23)
orange = material("f65722", 0.19)
yellow = material("ffb517", 0.21)
colors = [green, blue, yellow, orange]
objects = []


def finish(m, bevel):
    o = b.context.object
    objects.append(o)
    o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new("Edge", "BEVEL")
        mod.width = bevel
        mod.segments = 4
        mod.harden_normals = True
        o.modifiers.new("Normals", "WEIGHTED_NORMAL")
    return o


def box(x, y, z, w, h, d, m, r=2, a=0):
    b.ops.mesh.primitive_cube_add(size=1, location=(x, -y, z))
    o = b.context.object
    o.dimensions = (w, h, d)
    b.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler.z = -a
    return finish(m, r)


def disc(x, y, z, r, h, m, e=1, angle=0, n=64):
    b.ops.mesh.primitive_cylinder_add(
        vertices=n, radius=r, depth=h, location=(x, -y, z), rotation=(angle, 0, 0)
    )
    return finish(m, e)


def pipe(points, z, r, m):
    path = b.data.curves.new("Bend", "CURVE")
    path.dimensions = "3D"
    path.bevel_depth = r
    path.bevel_resolution = 4
    path.resolution_u = 10
    spline = path.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for p, (x, y) in zip(spline.bezier_points, points):
        p.co = (x, -y, z)
        p.handle_left_type = p.handle_right_type = "AUTO"
    o = b.data.objects.new("Tube", path)
    scene.collection.objects.link(o)
    objects.append(o)
    o.data.materials.append(m)


def bolt(x, y, z, r=6):
    disc(x, y, z, r + 1, 3, rubber)
    disc(x, y, z + 2, r, 4, steel, 1, n=6)
    box(x, y, z + 4, r * 1.2, 1.6, 1, iron, 0.4, 0.7)


def render(name, w=400, h=544, s=1.5):
    if len(args) == 1 or name in args:
        cam = b.data.cameras.new("Top")
        eye = b.data.objects.new("Lens", cam)
        scene.collection.objects.link(eye)
        objects.append(eye)
        scene.camera = eye
        eye.location = (w / 2, -h / 2, 1800)
        cam.type = "ORTHO"
        cam.ortho_scale = max(w, h)
        cam.clip_end = 4000
        for x, y, power, size, color in [
            (-270, 300, 9600000, 420, (1, 0.83, 0.62)),
            (w + 160, -h, 5900000, 295, (0.55, 0.74, 1)),
            (w / 2, 120, 2400000, 210, (1, 0.97, 0.91)),
        ]:
            data = b.data.lights.new("Light", "AREA")
            data.energy = power * 0.35
            data.color = color
            data.size = size
            ob = b.data.objects.new("Light", data)
            objects.append(ob)
            scene.collection.objects.link(ob)
            ob.location = (x, y, 490)
            ob.rotation_euler = (
                (Vector((w / 2, -h / 2, 0)) - ob.location)
                .to_track_quat("-Z", "Y")
                .to_euler()
            )
        scene.render.resolution_x = int(w * s)
        scene.render.resolution_y = int(h * s)
        scene.render.filepath = str(out / (name + ".png"))
        b.ops.render.render(write_still=True)
    for o in objects:
        b.data.objects.remove(o, do_unlink=True)
    objects.clear()


def gear(name, m):
    disc(100, 100, 0, 83, 13, m, 3)
    for i in range(24):
        a = pi * i / 12
        box(100 + 87 * cos(a), 100 + 87 * sin(a), 0, 18, 13, 12, m, 2, a)
    disc(100, 100, 7, 68, 3, iron)
    disc(100, 100, 9, 63, 4, m)
    for i in range(6):
        a = pi * i / 3
        x, y = 100 + 47 * cos(a), 100 + 47 * sin(a)
        disc(x, y, 11, 14, 3, iron, 2)
        disc(x, y, 13, 11, 1, rubber, 0.4)
    disc(100, 100, 13, 30, 12, steel, 3)
    disc(100, 100, 19, 22, 4, iron)
    bolt(100, 100, 23, 15)
    box(100, 25, 8, 5, 9, 2, ivory)
    render(name, 200, 200)


def rail(y):
    box(200, y, 12, 412, 21, 14, iron, 3)
    box(200, y - 4, 21, 412, 4, 5, steel)
    for x in range(10, 400, 40):
        bolt(x, y + 3, 20, 3)


def bed(i):
    accent = colors[i]
    box(200, 272, -18, 420, 564, 25, navy, 9)
    box(200, 150, 1, 368, 228, 23, iron, 11)
    for x in [35, 69, 335, 369]:
        disc(x, 140, 14, 8, 249, steel, 1, pi / 2)
        for y in [84, 229]:
            disc(x, y, 14, 12, 14, brass, 1, pi / 2)
    for j in range(3):
        y = 190 + j * 20
        pipe(
            [
                (-10, 85 + 24 * j),
                (95, 85 + 24 * j),
                (144, y),
                (285, y),
                (325, 105 + 24 * j),
                (415, 105 + 24 * j),
            ],
            26,
            6,
            [brass, accent, steel][j],
        )
    for x in [100, 301]:
        disc(x, 154, 29, 68, 14, navy, 4)
        disc(x, 154, 37, 61, 6, rubber)
        disc(x, 154, 41, 48, 4, iron)
    box(200, 369, 0, 408, 188, 12, rubber)
    for x in range(0, 410, 25):
        disc(x, 369, 6, 11.8, 171, iron, 2, pi / 2)
    for y in [271, 466]:
        rail(y)
    box(200, 507, 6, 408, 65, 14, iron)
    for j in range(3):
        box(200, 488 + j * 15, 18, 410, 9, 10, [brass, steel, navy][j])
    for x in [26, 374]:
        box(x, 503, 24, 26, 62, 17, accent, 5)
        bolt(x, 484, 33)
        bolt(x, 522, 33)
    if i == 0:
        for j in range(4):
            box(201, 215 - j * 32, 53, 181, 26, 35, colors[j], 5)
            box(200, 212 - j * 32, 73, 136, 12, 10, ivory, 2)
            box(164, 210 - j * 32, 80, 43, 3, 2, iron)
        for x in [94, 306]:
            box(x, 168, 57, 20, 168, 30, steel, 6)
    if i == 1:
        for x in [116, 171, 226, 281]:
            disc(x, 221, 53, 12, 104, steel, 2, pi / 2)
            disc(x, 230, 54, 16, 36, brass, 3, pi / 2)
    if i == 2:
        for j, x in enumerate([96, 304]):
            disc(x, 178, 56, 47, 130, steel, 5, pi / 2)
            disc(x, 178, 56, 48, 88, [blue, green][j], 4, pi / 2)
            for y in [123, 233]:
                disc(x, y, 56, 48, 9, iron, 2, pi / 2)
            disc(x, 258, 58, 15, 27, brass, 2, pi / 2)
    if i == 3:
        for x in [140, 260]:
            box(x, 159, 38, 23, 268, 21, steel, 6)
            box(x, 159, 49, 6, 263, 4, iron)
        for j in range(3):
            disc(200, 152, 31, 48 - j * 14, 16 + j * 19, [brass, iron, orange][j], 4)
    render("bed" + str(i))


for i in [1, 2, 0, 3]:
    if len(args) == 1 or "bed" + str(i) in args:
        bed(i)
for name, m in [("cog", brass), ("drive", steel), ("fly", orange)]:
    gear(name, m)


def cover(i):
    m = colors[i]
    box(200, 38, 43, 400, 76, 32, m, 10)
    box(200, 70, 42, 390, 15, 15, iron, 5)
    for x in [27, 373]:
        box(x, 98, 40, 54, 182, 31, m, 12)
        for j in range(6):
            box(x, 80 + 12 * j, 56, 26, 6, 4, rubber, 1.8)
        bolt(x, 168, 56, 8)
        bolt(x, 25, 57, 8)
    box(200, 34, 60, 116, 36, 13, iron, 6)
    box(200, 34, 68, 91, 19, 6, rubber, 3)
    for x in [151, 249]:
        bolt(x, 34, 67, 4)
    for j in range(4):
        disc(75 + 14 * j, 36, 59, 4, 6, ivory if i == j else iron)
    for j in range(5):
        box(286 + j * 11, 35, 59, 6, 24, 5, ivory, 1, 0.44)
    box(200, 516, 46, 400, 56, 31, m, 10)
    box(200, 517, 63, 186, 31, 4, iron, 2)
    for x in [23, 377]:
        bolt(x, 517, 62, 8)
    render("cover" + str(i))


for i in range(4):
    if len(args) == 1 or "cover" + str(i) in args:
        cover(i)
for j, m in enumerate([blue, green]):
    disc(40, 117, 43, 29, 183, rubber, 4, pi / 2)
    disc(40, 117, 43, 30, 144, m, 4, pi / 2)
    for y in [26, 208]:
        box(40, y, 42, 72, 40, 51, yellow, 9)
        box(40, y, 68, 53, 24, 9, iron, 4)
        for x in [23, 57]:
            bolt(x, y, 73)
    render("roller" + str(j), 80, 234, 2)
box(54, 25, 15, 102, 40, 24, orange, 7)
box(54, 47, 13, 38, 32, 17, steel, 4)
box(54, 62, 15, 61, 14, 19, iron, 4)
for x in [18, 90]:
    bolt(x, 25, 27, 8)
box(54, 27, 29, 29, 5, 3, ivory)
render("catch", 108, 74, 2)
box(94, 33, 15, 182, 46, 28, blue, 8)
for j in range(4):
    x = 31 + 42 * j
    disc(x, 61, 12, 8, 41, steel, 1, pi / 2)
    box(x, 79, 13, 26, 13, 24, iron, 3)
    disc(x, 32, 30, 11, 7, iron)
    disc(x, 32, 34, 6, 4, ivory)
render("pins", 188, 90, 2)
