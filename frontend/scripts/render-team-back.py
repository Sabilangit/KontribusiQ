"""Render Living Cards with Blender 4.3 and encode them with FFmpeg.

blender -b -t 2 --python frontend/scripts/render-team-back.py -- OUTPUT MEMBER [FRAME|depth]
Use a zero-based FRAME to preview one frame, or depth to render only the foreground.
With neither argument the script
renders the loop and a transparent foreground plate. Run once per member
(naila, ridho, sabil, raihan), then encode from the repository root:

assets=frontend/static/img/team/diorama
ffmpeg -framerate 30 -i OUTPUT/MEMBER/%03d.png -an -c:v libx264 -crf 22 \
    -pix_fmt yuv420p -movflags +faststart "$assets/MEMBER.mp4"
ffmpeg -i OUTPUT/MEMBER/000.png -frames:v 1 -c:v libwebp -quality 88 "$assets/MEMBER.webp"
ffmpeg -i OUTPUT/MEMBER/depth.png -frames:v 1 -c:v libwebp -quality 85 "$assets/MEMBER-depth.webp"
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector


TAU = math.tau
FPS = 30
FRAMES = FPS * 6
MATERIALS = {}
GOLD = "#fdbb54"


def color(hexcode):
    channels = (int(hexcode[i:i+2], 16) / 255 for i in (1, 3, 5))
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels)


def finish(obj, name, xyz, tint, parent=None, smooth=False):
    obj.name = name
    obj.parent = parent
    obj.location = xyz
    if tint not in MATERIALS:
        mat = bpy.data.materials.new(tint)
        mat.diffuse_color = (*color(tint), 1)
        MATERIALS[tint] = mat
    obj.data.materials.append(MATERIALS[tint])
    if smooth and obj.type == "MESH":
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj


def group(name, xyz=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz
    return obj


def mesh(name, xyz, verts, faces, tint, parent=None):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(verts, [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, xyz, tint, parent)


def box(name, xyz, size, tint, parent=None, bevel=.06):
    x, y, z = (v / 2 for v in size)
    verts = [(-x,-y,-z), (x,-y,-z), (x,y,-z), (-x,y,-z),
             (-x,-y,z), (x,-y,z), (x,y,z), (-x,y,z)]
    obj = mesh(name, xyz, verts, [(3,2,1,0),(4,5,6,7),(0,1,5,4),
                                 (1,2,6,5),(2,3,7,6),(3,0,4,7)], tint, parent)
    if bevel:
        edge = obj.modifiers.new("Rounded edges", "BEVEL")
        edge.width, edge.segments = bevel, 2
        obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return obj


def orb(name, xyz, size, tint, parent=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4 if max(size) > .65 else 3)
    obj = finish(bpy.context.object, name, xyz, tint, parent, smooth=True)
    obj.scale = size
    return obj


def tube(name, points, width, tint, parent=None, closed=False):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth, data.bevel_resolution = width, 2
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for p, (x, y, z) in zip(spline.points, points):
        p.co = (x, y, z, 1)
    spline.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, (0, 0, 0), tint, parent)


def ring(name, x, y, z, rx, rz, width, tint, parent=None):
    return tube(name, [(x+rx*math.cos(a*TAU/64), y, z+rz*math.sin(a*TAU/64))
                       for a in range(64)], width, tint, parent, True)


def studio(background):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x, scene.render.resolution_y = 540, 736
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 15
    scene.view_settings.view_transform = "Standard"
    scene.display.render_aa = "8"
    shade = scene.display.shading
    shade.light = "STUDIO"
    shade.studio_light = "paint.sl"
    shade.color_type = "MATERIAL"
    shade.show_shadows = False
    shade.show_cavity = True
    shade.cavity_type = "BOTH"
    shade.cavity_ridge_factor = 1.15
    shade.cavity_valley_factor = 1.1
    shade.curvature_ridge_factor = .75
    shade.curvature_valley_factor = .75
    box("Backdrop", (0, 7.5, 0), (36,.15,40), background, bevel=0)
    bpy.ops.object.camera_add(location=(0, -15, 2.4))
    cam = bpy.context.object
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 10.3
    scene.camera = cam
    camera(cam)
    return scene, cam


def camera(cam, x=0, z=0, bank=0):
    cam.location = (x, -15, 2.4 + z)
    cam.rotation_euler = (Vector((x, 0, z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.rotation_euler.rotate_axis("Z", bank)


def cloud(name, xyz, size, tint, parent=None):
    root = group(name, xyz, parent)
    for x, y, z, scale in [(-.72,.14,-.07,.62), (-.26,.22,.28,.83), (.31,.1,.04,.73),
                            (.76,.19,-.17,.55), (.04,-.24,-.20,.74)]:
        orb("Cloud lobe", (x*size,y*size,z*size),
            (scale*size,scale*size*.79,scale*size*.75), tint, root)
    return root


def origami(name, scale, tint, shade, parent=None):
    root = group(name, parent=parent)
    for sign in (-1, 1):
        for verts, face_color in [
            ([(0,1.20,.04),(1.03,-.62,.19),(.18,-.39,.04)], tint),
            ([(0,1.20,.04),(.18,-.39,.04),(0,-.70,-.27)], shade),
        ]:
            obj = mesh("Folded paper", (0,0,0), [(x*sign,y,z) for x,y,z in verts],
                       [(0,1,2) if sign > 0 else (2,1,0)], face_color, root)
            obj.modifiers.new("Paper thickness", "SOLIDIFY").thickness = .017
    root.scale = (scale,) * 3
    return root


def clouds(cam, foreground):
    cloud("Low cloud in front", (-3.72,-3,-4.72), 1.06, "#e1f3da", foreground)
    cloud("High cloud in front", (4.52,-3,3.62), .91, "#c3e9d6", foreground)
    palette = ["#75c6b4","#9adeca","#cbebd7","#eff7de"]
    banks = []
    for i, (x,y,z,size) in enumerate([
        (-2.9,4,3.9,1.42),(2.6,3,2.9,1.56),(-3.25,2,.85,1.31),
        (3.4,1,-.42,1.48),(-2.6,-.5,-2.16,1.06),(2.35,2,-3.25,1.62),
        (-1.4,5,-4.1,1.4),(1.1,4,5.0,1.23),(-.8,5,1.3,.73)
    ]):
        banks.append((cloud("Cloud bank", (x,y,z), size, palette[i%4]), x,z))
    mist = cloud("Passing ivory cloud", (0,-1.47,1.44), 1.23, "#f1f6dd")
    sun = orb("Warm paper sun", (1.34,5,2.16), (1.35,.05,1.35), "#f9d68b")
    sun.rotation_euler.x = .16
    plane = origami("Gold paper glider", 1.62, "#ffd46c", "#db721f")
    birds = [origami("Small ivory glider", s, "#fff6d7", "#a4cfbe")
             for s in (.54,.44,.34)]
    def pose(a):
        for i, (bank,x,z) in enumerate(banks):
            bank.location.x = x + .66*math.sin(a+i*.9)
            bank.location.z = z + .44*math.cos(a+i*.7)
        for i, obj in enumerate([plane,*birds]):
            b = a-.35*i
            obj.location = (1.38*math.sin(b) - .35*i, -.3 + .47*i,
                            .96*math.cos(b) - .67*i + .38)
            obj.rotation_euler = (.82 + .29*math.sin(2*b), -.32*math.sin(b),
                                  -.76 - .63*math.cos(b) + .09*i)
        mist.location.x = 5.4*math.sin(a+.11)
        mist.location.z = 2.10+.61*math.cos(a)
        camera(cam, .44*math.sin(a), .36*math.cos(a), -.065*math.sin(a))
    return pose


def midnight(cam, foreground):
    steel, dark, blue, pale = "#3f678e", "#14233e", "#3b8aaf", "#98eadb"
    rng = random.Random(7)
    structures = []
    for i in range(8):
        x = i*2.1
        tower = group("Scrolling engine columns", (x,4.45,-.8))
        z = rng.uniform(-1.2,1.3)
        box("Tower spine", (0,.2,z), (1.47,1.1,12), "#233d5d", tower)
        for j in range(7):
            zz = z + (j-3)*1.24
            box("Vent", (0,-.39,zz), (1.22,.18,.18), steel, tower)
            box("Status strip", (-.37,-.51,zz), (.27,.075,.075), pale if j%3==i%3 else blue, tower)
        structures.append((tower,x))
    fan = group("Flywheel", (1.73,3.17,2.5))
    ring("Flywheel rim",0,0,0,1.2,1.2,.16,steel,fan)
    ring("Inner rim",0,-.065,0,1.02,1.02,.032,pale,fan)
    for i in range(7):
        angle = i*TAU/7
        spoke = box("Spoke", (.57*math.sin(angle),.028,.57*math.cos(angle)),
                    (.21,.21,1.1),blue,fan)
        spoke.rotation_euler.y = angle
    orb("Flywheel hub",(0,-.09,0),(.33,.17,.33),GOLD,fan)
    track = []
    for i in range(10):
        tile=group("Conveyor tile",(0,.25,-1.49))
        box("Tile shell",(0,0,0),(1.08,2.35,.42),steel,tile,.1)
        box("Rubber surface",(0,0,.21),(.96,2.19,.11),dark,tile,.055)
        for y in (-1.08,.82):
            box("Edge inlay",(0,y,.267),(.89,.115,.036),pale,tile,.018)
        box("Amber signal",(0,-1.19,-.068),(.22,.04,.09),GOLD,tile)
        track.append(tile)
    bot = group("Runner")
    box("Jacket",(0,0,.23),(.89,.60,.82),"#d5e9da",bot,.13)
    box("Belt",(0,.028,-.16),(.89,.65,.18),blue,bot)
    box("Head",(0,-.027,1.04),(1.11,.76,.83),"#e4eee0",bot,.18)
    box("Visor",(.101,-.397,1.066),(.76,.10,.39),dark,bot,.14)
    for x in (-.07,.31):
        box("Eye",(x,-.456,1.066),(.09,.024,.15),pale,bot,.02)
    orb("Radio earpiece",(-.53,0,1.02),(.14,.2,.21),GOLD,bot)
    tube("Antenna",[(-.39,0,1.45),(-.43,0,1.73)],.046,steel,bot)
    orb("Antenna tip",(-.43,0,1.75),(.09,)*3,GOLD,bot)
    jet = orb("Booster flame", (-.43,.23,-.13), (.20,.13,.42), "#fa8b39",bot)
    jet.rotation_euler.y = .53
    legs,arms=[],[]
    for i in (-1,1):
        d=i*.27
        leg=group("Hip",(i*.23,d,-.14),bot)
        box("Upper leg",(0,0,-.18),(.22,.24,.41),steel,leg)
        shin=group("Knee",(0,0,-.37),leg)
        orb("Joint",(0,0,0),(.132,)*3,GOLD,shin)
        box("Shin",(0,0,-.19),(.22,.24,.35),blue,shin)
        box("Shoe",(.105,-.015,-.35),(.46,.29,.17),"#d5e9da",shin)
        arm=group("Shoulder",(i*.41,d*1.52,.48),bot)
        box("Sleeve",(0,0,-.18),(.24,.21,.47),steel,arm)
        box("Glove",(.10,0,-.37),(.24,.25,.19),GOLD,arm)
        legs.append((leg,shin))
        arms.append(arm)
    hoop=group("Maintenance portal", (0,1.35,.12))
    ring("Portal frame",0,0,0,.85,1.63,.13,steel,hoop)
    ring("Portal indicator",0,-.09,0,.79,1.56,.034,pale,hoop)
    for x in (-1,1):
        box("Foreground girder",(x*3.69,-2.8,-3.54),(.86,.72,3.3),dark,foreground,.13)
        for z in (-4.35,-4.0,-3.65):
            box("Hazard insert",(x*3.62,-3.17,z),(.55,.08,.10),GOLD,foreground)
    def pose(a):
        t=a/TAU
        for tower,x in structures:
            tower.location.x = (x-16.8*t+8.4)%16.8-8.4
        phase = (t-.42)%1
        jump = max(0,math.sin(math.pi*phase/.36))**1.1 if phase < .36 else 0
        for i,tile in enumerate(track):
            x=(i*1.22-12.2*t+6.1)%12.2-6.1
            tile.location.x = x
            tile.location.z = -1.49 - 1.86 * jump * math.exp(-((x+.14)/1.55)**4)
        hoop.location.x = 6.1-12.2*((t+.055)%1)
        jet.scale = (.20*jump,.13*jump,.44*jump*(1+.17*math.sin(17*a)))
        fan.rotation_euler.y = a
        gait = 6*a
        bot.location = (-.44 + .62*math.sin(a-.56) + .22*jump,-.63,-.31 + .10*abs(math.sin(gait)) + 1.96*jump)
        bot.rotation_euler.y = .16 - .34*jump + .13*math.sin(2*a)*jump
        bot.rotation_euler.z = .29 + .13*math.sin(a)
        for i,(leg,shin) in enumerate(legs):
            strike=math.cos(gait+math.pi*i)
            leg.rotation_euler.y = .55*strike*(1-jump) + (i-.5)*1.1*jump
            shin.rotation_euler.y = .65*max(0,-strike)*(1-jump) + .71*jump
            arms[i].rotation_euler.y = -.72*strike*(1-jump)-.63*jump
        camera(cam, .21*math.sin(a), .53*jump, .042*math.cos(a))
    return pose


def brush(name, points, width, tint, parent=None):
    verts = []
    for i,(x,y,z) in enumerate(points):
        before,after = points[max(0,i-1)], points[min(len(points)-1,i+1)]
        dx,dz = after[0]-before[0], after[2]-before[2]
        length = math.hypot(dx,dz) or 1
        taper = .025 + .975 * math.sin(math.pi*i/(len(points)-1))**.66
        for side in (-1,1):
            w = side*width*taper
            verts.append((x+w*dz/length,y,z-w*dx/length))
    faces = [(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(points)-1)]
    return mesh(name,(0,0,0),verts,faces,tint,parent)


def koi(tint, accent, size):
    root = group("Paper koi")
    root.scale = (size,)*3
    orb("Body",(0,0,.035),(.38,.19,.93),tint,root)
    for x,y,z,sx,sz in [(-.12,-.153,.41,.22,.26),(.13,-.169,-.03,.22,.23),
                         (-.12,-.143,-.45,.14,.24)]:
        orb("Ink markings",(x,y,z),(sx,.055,sz),accent,root)
    for side in (-1,1):
        orb("Eye",(side*.19,-.139,.58),(.052,)*3,"#231b2a",root)
        fin=mesh("Pectoral fin",(0,.048,-.02),[(side*x,y,z) for x,y,z in
             [(.23,0,.28),(.55,.05,.05),(.70,.05,-.35),(.50,0,-.38),(.24,0,-.21)]],
             [(0,1,2,3,4)],"#f8dca4",root)
        fin.modifiers.new("Paper thickness","SOLIDIFY").thickness=.028
    tail = group("Tail hinge",(0,.013,-.69),root)
    orb("Tail stem",(0,0,-.085),(.167,.09,.35),tint,tail)
    for side in (-1,1):
        mesh("Tail fin",(0,0,0),[(side*x,y,z) for x,y,z in
             [(0,0,-.21),(.19,-.02,-.33),(.49,.05,-.92),(.18,-.06,-.81),(0,-.02,-.53)]],
             [(0,1,2,3,4)],accent,tail).modifiers.new("Fin thickness","SOLIDIFY").thickness=.022
    return root, tail


def aquarium(cam, foreground):
    for j,(cx,cz,rx,rz,tint) in enumerate([
        (-2.0,1.8,2.17,3.95,"#b9c3d4"),(2.56,-1.09,2.4,3.83,"#e59477"),
        (.06,-2.1,3.97,4.12,"#dac19a"),(.22,.5,3.41,4.31,"#476598")
    ]):
        for i in range(5):
            pts=[]
            for k in range(64):
                a=(k/63)*4.68+j*.93
                r=1+.082*i+.053*math.sin(a*4+j)
                pts.append((cx+r*rx*math.cos(a),3.6-.11*j-.02*i,cz+r*rz*math.sin(a)))
            brush("Dry brush stroke",pts,.14 if i==0 else .038,tint)
    for sign in (-1,1):
        pts=[(sign*(3.98-.76*math.sin(k*math.pi/34)),-2.13,
              sign*(k*.078+2.27)) for k in range(35)]
        brush("Near ink stroke",pts,.177,"#526d93" if sign<0 else "#bd573d",foreground)
    waves=group("Rotating water lines",(0,1.23,0))
    for i in range(14):
        a=i*TAU/14
        r=2.4+.51*math.sin(7*a+1)
        points=[(r*math.cos(b),-.12*i/14,(r+.70)*math.sin(b))
                for b in (a+.022*k for k in range(21))]
        brush("Water line",points,.09,"#dcc59b" if i%3 else "#b48e69",waves)
    fish=[koi("#fae3b4","#c3472b",1.20),koi("#395882","#f4bc4b",.97)]
    trails=[]
    for i in range(2):
        tint="#d2704c" if i==0 else "#788cab"
        trail=tube("Trailing ink",[(0,0,0)]*40,.128,tint)
        for n,point in enumerate(trail.data.splines[0].points):
            point.radius=(1-n/39)**.86*(1+.13*math.sin(.53*n))
        trails.append(trail)
    def path(b):
        return Vector((1.81*math.cos(b)+.21*math.sin(2*b), 0, 2.94*math.sin(b)))
    def pose(a):
        waves.rotation_euler.y = .26*math.sin(a)
        for i,(root,tail) in enumerate(fish):
            b=a+math.pi*i+.55
            pos=path(b)
            root.location=(pos.x,-.67,pos.z)
            delta=path(b+.015)-path(b-.015)
            root.rotation_euler=(.12*math.sin(2*b), math.atan2(delta.x,delta.z), .17*math.sin(3*b))
            tail.rotation_euler.y=.44*math.sin(5*b)
            tail.rotation_euler.x=.23*math.cos(5*b)
            for j,point in enumerate(trails[i].data.splines[0].points):
                q=path(b-.38-.023*j)
                point.co=(q.x+.18*math.sin(4*b+j*.18),.51+.009*j,q.z,1)
        camera(cam, -.32*math.cos(a), .23*math.sin(a), .041*math.sin(a))
    return pose


def playground(cam, foreground):
    purple, coral, pale = "#412d64", "#e86956", "#ffe3af"
    assembly=group("Rotating gravity board")
    box("Main board",(0,2.33,0),(16,.62,16),"#f38c72",assembly,.19)
    for i in range(7):
        z=(i-3)*1.06
        box("Recessed panel", (0,2.006,z), (15.8,.019,.025), "#c75f57",assembly,.009)
    for i in range(-8,9):
        for j in range(-8,9):
            if (i+j)%3 == 0:
                box("Printed perforation",(i*.68,1.992,j*.68),(.095,.011,.095),
                    "#d87061",assembly,.048)
    for i,(x,z,r) in enumerate([(-1.74,2.43,.49),(1.88,2.54,.38),(1.38,-.05,.47),
                                 (-2.05,-2.01,.39),(.29,-2.52,.59)]):
        bumper=group("Rubber bumper",(x,0,z),assembly)
        ring("Bumper bezel",0,.94,0,r,r,.13,purple,bumper)
        orb("Bumper cap",(0,.98,0),(r*.87,.17,r*.87),pale if i%2 else "#b67ca8",bumper)
        orb("Bumper center",(0,.79,0),(r*.33,.11,r*.33),coral,bumper)
    def path(t):
        a=t*TAU
        return Vector((2.37*math.sin(a)+.28*math.sin(3*a), -.12+.42*math.cos(2*a),
                       3.08*math.cos(a)-.42*math.sin(2*a)))
    for side in (-1,1):
        pts=[]
        for k in range(192):
            t=k/192
            p=path(t)
            d=path(t+.001)-path(t-.001)
            n=Vector((d.z,0,-d.x)).normalized()*.24*side
            pts.append(p+n+Vector((0,.29,0)))
        tube("Nylon track",pts,.072,purple if side<0 else pale,assembly,True)
    for i in range(4):
        t=.57+.025*i
        p=path(t)
        d=path(t+.001)-path(t-.001)
        bridge=group("Tunnel rib",p+Vector((0,.14,0)),assembly)
        bridge.rotation_euler.y=math.atan2(d.x,d.z)
        tube("Curved tunnel",[(.49*math.cos(a*math.pi/24),-.53*math.sin(a*math.pi/24),0)
             for a in range(25)],.077,purple,bridge)
    pedal=group("Spring trigger",path(.36)+Vector((-.38,0,0)),assembly)
    box("Trigger head",(0,-.07,0),(.54,.35,.45),coral,pedal,.11)
    tube("Spring coil",[(.17*math.cos(i*TAU/16),i*.012,.17*math.sin(i*TAU/16))
                      for i in range(64)],.037,pale,pedal)
    for x,z in [(-1.3,1.38),(-1.92,-.49),(.82,.94),(1.68,-1.64)]:
        part=box("Sloped deflector",(x,.81,z),(1.12,.40,.21),"#ad5d6c",assembly,.08)
        part.rotation_euler.y=.76 if x<0 else -.62
        cap=box("Deflector insert",(x,.58,z),(.78,.12,.084),pale,assembly,.035)
        cap.rotation_euler.y=part.rotation_euler.y
    dial=group("Gravity selector",(-.16,1.36,.11),assembly)
    ring("Selector dial",0,0,0,.60,.60,.057,purple,dial)
    for i in range(8):
        a=i*TAU/8
        orb("Dial marking",(.48*math.cos(a),-.028,.48*math.sin(a)),(.045,)*3,pale,dial)
    arrow=mesh("Gold gravity pointer",(0,-.07,0),[(-.18,0,0),(0,0,-.35),
               (.18,0,0),(.047,0,-.017),(.047,0,.25),(-.047,0,.25),(-.047,0,-.017)],
               [(0,1,2,3,4,5,6)],GOLD,dial)
    arrow.modifiers.new("Pointer thickness","SOLIDIFY").thickness=.046
    ball=orb("Gold ball",(0,0,0),(.23,)*3,GOLD,assembly)
    orb("Ball glint",(.017,-.19,.076),(.065,.036,.044),"#fff4b7",ball).location *= 4.15
    for sign in (-1,1):
        tube("Foreground machine rail",[(sign*3.57,-2.5,-5.7),(sign*3.16,-2.5,-4.09),
                                        (sign*4.18,-2.5,-3.31)],.23,purple,foreground)
        for i in range(3):
            orb("Rivet",(sign*(3.17+.27*i),-2.73,-4.09+.20*i),(.08,)*3,pale,foreground)
    def pose(a):
        t=a/TAU
        ball_t=t+.058*math.sin(a)-.039*math.sin(2*a)
        ball.location=path(ball_t) + Vector((0,-.14,0))
        ball.rotation_euler=(3*a,-2*a,a)
        pedal.scale.y=1-.46*math.exp(-((ball_t-.36)/.035)**2)
        lift = max(0, 1-abs((ball_t-.43)/.07))
        ball.location.y -= .50*lift
        ball.location.z += .33*lift
        arrow.rotation_euler.y = -a
        tilt = .5-.5*math.cos(a)
        assembly.rotation_euler.y=1.57*(tilt*tilt*(3-2*tilt))
        camera(cam, .29*math.sin(a),-.29*math.cos(a),-.047*math.sin(a))
    return pose


SCENES = {
    "naila": ("#64b8a9", clouds),
    "ridho": ("#0d1e38", midnight),
    "sabil": ("#f6dfb4", aquarium),
    "raihan": ("#ec8869", playground),
}


def render():
    args = sys.argv[sys.argv.index("--")+1:]
    target = Path(args[0]) / args[1]
    target.mkdir(parents=True, exist_ok=True)
    tint, build = SCENES[args[1]]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene, cam = studio(tint)
    near = group("Parallax plate")
    pose = build(cam, near)
    foreground = set(near.children_recursive)
    for obj in foreground:
        obj.hide_render=True
    mode = args[2] if len(args) > 2 else None
    if mode != "depth":
        frames = [int(mode)] if mode else range(FRAMES)
        start = 24 if args[1] == "naila" else 0
        for frame in frames:
            pose(((start + frame) % FRAMES) * TAU / FRAMES)
            scene.render.filepath = str(target / f"{frame:03d}.png")
            bpy.ops.render.render(write_still=True)
        if mode:
            return
    for obj in scene.objects:
        if obj.type in {"MESH","CURVE"}:
            obj.hide_render=obj not in foreground
    camera(cam)
    scene.render.film_transparent=True
    scene.render.filepath = str(target / "depth.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    render()
