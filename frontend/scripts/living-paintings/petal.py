"""blender -b -t 3 -P petal.py -- /tmp/petal/
Pack 48 frames horizontally into river-petal.webp.
"""
import bpy
import sys
from math import sin, cos, pi

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 88
scene.render.resolution_percentage = 100
scene.render.filepath = sys.argv[-1]
scene.world = bpy.data.worlds.new('Sky')
scene.world.color = (.55, .45, .46)
bpy.ops.object.camera_add(location=(0, 0, 5))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 2.45
bpy.ops.object.light_add(type='AREA', location=(-1, 1, 3))
light = bpy.context.object.data
light.energy, light.size = 190, 3
vertices, faces = [], []
for i in range(33):
    t = (i + .01) / 32.02
    for j in range(25):
        u = j / 12 - 1
        width = .66 * sin(pi * t)**.53 * (.6 + .6 * t)
        vertices.append((u * width, 2*t - 1 - .19*t**6*(1-abs(u))**5,
                         .32*u*u*sin(pi*t) + .16*sin(5*t) + .12*u*t))
        if i and j:
            n = len(vertices)-1
            faces.append((n-26, n-25, n, n-1))
mesh = bpy.data.meshes.new('Sakura')
mesh.from_pydata(vertices, [], faces)
petal = bpy.data.objects.new('Petal', mesh)
scene.collection.objects.link(petal)
for i in range(32):
    material = bpy.data.materials.new(str(i))
    t = i/32
    material.diffuse_color = (1, .04+.55*t, .12+.52*t, 1)
    mesh.materials.append(material)
for face in mesh.polygons:
    face.material_index = face.index // 24
    face.use_smooth = True
for frame in range(1, 49):
    angle = (frame-1)*pi/24
    petal.rotation_euler = (.7*sin(angle), angle, .6*cos(angle))
    petal.keyframe_insert(data_path="rotation_euler", frame=frame)
scene.frame_end = 48
bpy.ops.render.render(animation=True)
