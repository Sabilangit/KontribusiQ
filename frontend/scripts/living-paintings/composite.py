"""Composite ImageGen artwork and Blender's baked rigs, then encode the loops.

Usage: python composite.py MEMBER WORK_DIR OUTPUT_DIR [--preview FRAME]
WORK_DIR contains MEMBER.png, MEMBER-clean.png and MEMBER-rig.npz.
Dependencies: Pillow, numpy, opencv-python-headless, moderngl, FFmpeg and an EGL driver.
The full-size master, mobile and desktop encodes share the same rendered frames.
"""

import argparse
import json
from math import tau, cos, sin
from pathlib import Path
import subprocess

import cv2
import moderngl
import numpy as np
from PIL import Image

from scenes import FPS, FRAMES, SCENES, FOIL_AREAS, points
WIDTH, HEIGHT = 1080, 1472

VERTEX = """
#version 330
in vec3 position;
in vec2 pigment_uv;
out vec2 uv;
out vec2 painting;
uniform float aspect_crop;
uniform int scene;
uniform int pass_id;
void main() {
    painting = position.xy / vec2(543.0, 724.0);
    vec2 screen = vec2(painting.x * 2.0 - 1.0, 1.0 - painting.y * 2.0);
    screen.x *= aspect_crop;
    screen *= 1.0 + position.z * .00065;
    // Preserve the portions of the original illustration cut by the canvas.
    if (pass_id == 1 && (scene == 0 || scene == 1)) {
        screen.y = mix(1.0 - pigment_uv.y * 2.0, screen.y, smoothstep(0., .13, pigment_uv.y));
    }
    if (pass_id == 1 && scene == 3) {
        float originalX = (pigment_uv.x * 2.0 - 1.0) * aspect_crop;
        screen.x = mix(originalX, screen.x, smoothstep(0., .17, pigment_uv.x));
    }
    gl_Position = vec4(screen, 0, 1);
    uv = pigment_uv;
}
"""

FRAGMENT = """
#version 330
uniform sampler2D pigment;
uniform float moment;
uniform int scene;
uniform int pass_id;
uniform float layer_alpha;
in vec2 uv;
in vec2 painting;
out vec4 pixel;

float ring(vec2 p, vec2 origin, float phase) {
    vec2 offset = (p - origin) * vec2(.82, 1.23);
    float a = atan(offset.y, offset.x);
    float r = length(offset) + .0011*sin(5.*a + moment);
    float edge = exp(-pow((r-(.025+.175*phase))/.0028, 2.));
    return edge * sin(3.14159*phase) * (.51+.26*cos(2.*a)+.23*sin(7.*a));
}
void main() {
    vec2 tex = uv;
    if (pass_id == 0 && scene == 1) {
        float water = smoothstep(.73, .94, uv.y);
        tex += water * vec2(.019*sin(2.*moment+13.*uv.y)*smoothstep(0.,.035,min(uv.x,1.-uv.x)),
                           .013*sin(2.*moment+14.*uv.x)*smoothstep(0.,.035,1.-uv.y));
    }
    if (pass_id == 0 && scene == 0) {
        tex.x += .0075*sin(moment+15.*uv.y) * smoothstep(.32,.58,uv.y) * smoothstep(0.,.025,min(uv.x,1.-uv.x));
    }
    pixel = texture(pigment, tex);
    if (pass_id == 0 && scene == 2) {
        float r = ring(painting, vec2(.405,.495), fract(2.*moment/6.2831853))
                + ring(painting, vec2(.575,.61), fract(2.*moment/6.2831853+.44));
        pixel.rgb = mix(pixel.rgb, vec3(.83,.86,.71), .36*r);
    }
    if (pass_id == 0 && scene == 1) {
        float streak = exp(-pow((painting.y-.51+.047*sin(painting.x*7.+moment))/.027,2.));
        pixel.rgb = mix(pixel.rgb, vec3(.57,.59,.60), .18*streak);
    }
    if (pass_id == 1 && (scene == 1 || scene == 2)) {
        float gold = smoothstep(.04,.29,pixel.r-pixel.b) * smoothstep(.39,.71,pixel.r);
        float sheen = .14*pow(max(0.,sin(moment*2.-8.*uv.y-5.*uv.x)),4.);
        pixel.rgb = mix(pixel.rgb, vec3(.98,.83,.49), gold*sheen);
    }
    pixel.a *= layer_alpha;
}
"""

MEMBERS = ("naila", "ridho", "sabil", "raihan")
PARTICLES = {
    "naila": ("151,477 144,474 148,468 158,464 165,460 165,468 160,473",
              [(73,214,.80), (238,204,.65), (426,349,.84), (325,465,1.07)]),
    "raihan": ("295,400 308,395 299,390 306,391 303,383 316,386 321,382 325,395 333,386 339,385 331,396 322,399 321,404 315,408 318,401 305,405",
               [(440,119,.78), (119,161,.65), (324,478,.8), (435,551,.59)]),
}


def path_mask(path, size):
    mask = np.zeros(size, np.uint8)
    grid = np.asarray(path) * (size[1]/543, size[0]/724)
    cv2.fillPoly(mask, [grid.round().astype(np.int32)], 255, lineType=cv2.LINE_AA)
    return mask


def extract(master, contour, strict):
    """Refine a hand-drawn matte in a narrow band of the original pigment."""
    sketch = path_mask(contour, master.shape[:2])
    trimap = np.full_like(sketch, cv2.GC_BGD)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27,27))
    inner = cv2.erode(sketch, kernel)
    outer = cv2.dilate(sketch, kernel)
    trimap[outer > 0] = cv2.GC_PR_BGD
    trimap[sketch >= 128] = cv2.GC_PR_FGD
    trimap[inner >= 128] = cv2.GC_FGD
    if strict:
        models = [np.zeros((1,65), np.float64) for _ in range(2)]
        cv2.grabCut(master, trimap, None, *models, 2, cv2.GC_INIT_WITH_MASK)
        sketch = ((trimap == cv2.GC_PR_FGD) | (trimap == cv2.GC_FGD)).astype("u1") * 255
    return cv2.GaussianBlur(sketch, (0,0), 1.45 if strict else 3.2)


def prepare(member, work, output):
    cv2.setNumThreads(2)
    master = np.array(Image.open(work / f"{member}.png").convert("RGB"))
    h, w = master.shape[:2]
    clean = np.array(Image.open(work / f"{member}-clean.png").convert("RGB").resize((w,h), Image.Resampling.LANCZOS))
    masks = {actor["name"]: extract(master, actor["path"], member != "ridho") for actor in SCENES[member]}
    if member == "naila":
        # The fine beak and toes are too thin to supply GrabCut foreground seeds.
        extremities = [
            "445,147 466,143 485,137 515,130 514,134 494,144 475,154 454,167 440,166",
            "24,521 35,504 59,486 91,453 123,420 134,418 132,435 109,450 85,478 64,494 50,508"
        ]
        for shape in extremities:
            mask = path_mask(points(shape), (h,w))
            masks["crane"] = np.maximum(masks["crane"], cv2.GaussianBlur(mask,(0,0),.95))
    union = np.maximum.reduce(list(masks.values()))
    repair = cv2.dilate((union > 24).astype("u1"), np.ones((17,17), np.uint8))
    if member == "naila":
        feather_tip = path_mask(points("94,0 129,0 122,39 115,54 96,45"), (h,w))
        repair = np.maximum(repair, (feather_tip > 0).astype("u1"))
    mf, cf = master.astype("f4"), clean.astype("f4")
    known = 1 - repair.astype("f4")
    known3 = known[:,:,None]
    # Match the repair plate's color to the adjoining original pigment before feathering it in.
    distance = cv2.GaussianBlur(known, (0,0), 42)[:,:,None]
    correction = cv2.GaussianBlur((mf-cf)*known3, (0,0), 42) / np.maximum(.035, distance)
    adjusted = np.clip(cf+np.clip(correction,-46,46),0,255)
    blend = cv2.GaussianBlur(repair.astype("f4"), (0,0), 3.5)[:,:,None]
    matte = (mf*(1-blend) + adjusted*blend).astype("u1")
    Image.fromarray(matte).save(work / f"{member}-plate.webp", quality=95)
    output.mkdir(parents=True, exist_ok=True)
    center_crop = (w-h*(810/1104))/2
    poster = Image.fromarray(master).crop((round(center_crop),0,round(w-center_crop),h))
    for suffix, size, quality in [("",(810,1104),91),("-small",(540,736),88)]:
        poster.resize(size, Image.Resampling.LANCZOS).save(output / f"{member}{suffix}.webp", quality=quality)
    gold_hue = np.clip((mf[:,:,0]-mf[:,:,2]-16)/49,0,1)
    gold_bright = np.clip((mf[:,:,0]-127)/82,0,1)
    region = np.maximum.reduce([path_mask(points(poly), (h,w)) for poly in FOIL_AREAS[member]])
    alpha = gold_hue * gold_bright * region * .72 * (1-union/255)
    foil = np.full((h,w,4), [252,222,160,0], dtype="u1")
    foil[:,:,3] = alpha.astype("u1")
    Image.fromarray(foil).crop((round(center_crop),0,round(w-center_crop),h)).resize((540,736), Image.Resampling.LANCZOS).save(output / f"{member}-foil.webp", quality=86)
    if member in PARTICLES:
        path = points(PARTICLES[member][0])
        mask = path_mask(path, (h,w))
        piece = Image.fromarray(np.dstack([master, mask]))
        piece.crop(piece.getbbox()).save(output / f"{member}-particle.webp", quality=92)
    for name, mask in masks.items():
        Image.fromarray(mask).save(work / f"{member}-{name}-mask.png")
    return master, matte, masks


class Painter:
    def __init__(self, member, master, matte, masks, rig, dimensions):
        self.member = member
        self.ctx = moderngl.create_standalone_context(backend="egl")
        self.ctx.enable(moderngl.BLEND)
        self.ctx.blend_func = moderngl.SRC_ALPHA, moderngl.ONE_MINUS_SRC_ALPHA
        self.target = self.ctx.simple_framebuffer(dimensions, components=3)
        self.target.use()
        self.program = self.ctx.program(vertex_shader=VERTEX, fragment_shader=FRAGMENT)
        self.program["scene"] = MEMBERS.index(member)
        self.program["aspect_crop"] = (543/724)/(dimensions[0]/dimensions[1])
        self.program["pigment"] = 0
        self.background = self.texture(matte)
        self.quad, self.quad_vao = self.mesh(np.array([(0,0,0,0,0),(543,0,0,1,0),
                                                       (0,724,0,0,1),(543,724,0,1,1)], dtype="f4"),
                                            np.array([0,1,2,2,1,3],"i4"))
        self.figures = []
        if member == "sabil":
            leaf = points("""375,5 399,0 543,0 543,163 533,174 520,177 499,178 480,175
                465,170 442,160 425,149 414,137 409,126 406,117 408,105 385,112
                363,115 344,113 330,110 317,103 303,96 299,84 293,75 294,63 298,49
                309,37 329,27 343,25 348,15 362,10""")
            self.lotus = self.texture(np.dstack([master, cv2.GaussianBlur(
                path_mask(leaf, master.shape[:2]),(0,0),1.45)]))
        else:
            self.lotus = None
        for actor in SCENES[member]:
            key = actor["name"]
            texture = self.texture(np.dstack([master, masks[key]]))
            uv = rig[f"{key}_uv"]
            positions = rig[f"{key}_frames"]
            verts = np.zeros((len(uv),5), dtype="f4")
            verts[:,3:] = uv
            buf, vao = self.mesh(verts, rig[f"{key}_indices"])
            self.figures.append((texture, positions, verts, buf, vao))
        if member in PARTICLES:
            path, self.particles = PARTICLES[member]
            coordinates = np.asarray(points(path))
            particle_mask = path_mask(coordinates, master.shape[:2])
            self.particle_texture = self.texture(np.dstack([master, particle_mask]))
            self.particle_bounds = coordinates.min(axis=0)-2, coordinates.max(axis=0)+2
            self.particle_buffer, self.particle_vao = self.mesh(np.zeros((4,5),"f4"),
                                                                np.array([0,1,2,2,1,3],"i4"))
        else:
            self.particles = ()

    def texture(self, array):
        height, width, channels = array.shape
        texture = self.ctx.texture((width,height), channels, np.ascontiguousarray(array).tobytes(), alignment=1)
        texture.filter = moderngl.LINEAR, moderngl.LINEAR
        texture.repeat_x = texture.repeat_y = False
        return texture

    def mesh(self, vertices, indices):
        buf = self.ctx.buffer(vertices.tobytes())
        vao = self.ctx.vertex_array(self.program, [(buf, "3f 2f", "position", "pigment_uv")],
                                    self.ctx.buffer(indices.tobytes()))
        return buf, vao

    def frame(self, index):
        angle = index * tau / FRAMES
        self.target.clear(.1,.1,.1)
        self.program["moment"] = angle
        self.program["layer_alpha"] = 1.0
        self.program["pass_id"] = 0
        self.background.use()
        self.quad_vao.render()
        self.program["pass_id"] = 1
        for texture, positions, verts, buf, vao in self.figures:
            texture.use()
            verts[:,:3] = positions[index]
            buf.write(verts.tobytes())
            vao.render()
        self.program["pass_id"] = 2
        if self.lotus is not None:
            self.lotus.use()
            self.quad_vao.render()
        for i,(x,y,scale) in enumerate(self.particles):
            low,high = self.particle_bounds
            corners = np.array([(low[0],low[1]),(high[0],low[1]),(low[0],high[1]),(high[0],high[1])])
            relative = (corners - (low+high)/2)*scale
            b = angle + i*1.37
            drift = (index/FRAMES + i*.27) % 1
            spin = .85*sin(b*2)+.62*cos(b)
            rotate = np.array([[cos(spin),sin(spin)],[-sin(spin),cos(spin)]])
            position = relative @ rotate + [x+70*(drift-.5)+28*sin(b), y+168*(drift-.5)]
            self.program["layer_alpha"] = min(1., 4.*sin(drift*tau*.5)**2)
            xyz = np.column_stack((position, np.full(len(position), 8)))
            bounds = np.column_stack((xyz, corners / [543,724])).astype("f4")
            self.particle_texture.use()
            self.particle_buffer.write(bounds.tobytes())
            self.particle_vao.render()
        return self.target.read(components=3, alignment=1)


def encode(painter, dimensions, work, output, member):
    size = "x".join(map(str, dimensions))
    master = work / f"{member}-master.mp4"
    flags = ["-an","-c:v","libx264","-threads","2","-pix_fmt","yuv420p","-movflags","+faststart"]
    cmd = ["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24",
           "-s",size,"-framerate",str(FPS),"-i","-","-vf","vflip",*flags,
           "-preset","veryfast","-crf","16",str(master)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for frame in range(FRAMES):
            encoder.stdin.write(painter.frame(frame))
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Master video encoding failed")
    for suffix, width, height, quality in [("",810,1104,91),("-small",540,736,88)]:
        name = output / f"{member}{suffix}.webp"
        # Match the first decoded frame so the painting already looks composed during a flip.
        subprocess.run(["ffmpeg","-v","error","-y","-i",str(master),"-frames:v","1",
                        "-vf",f"scale={width}:{height}:flags=lanczos","-c:v","libwebp",
                        "-quality",str(quality),str(name)], check=True)
    for suffix,height,quality,cap in [("",736,20,1240),("-large",1104,20,2510)]:
        subprocess.run(["ffmpeg","-v","error","-y","-i",str(master),"-vf",f"scale=-2:{height}:flags=lanczos",
                        *flags,"-preset","fast","-crf",str(quality),"-maxrate",f"{cap}k",
                        "-bufsize",f"{cap//2}k",str(output / f"{member}{suffix}.mp4")], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("member", choices=MEMBERS)
    parser.add_argument("work", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--preview", type=int)
    args = parser.parse_args()
    master, matte, masks = prepare(args.member, args.work, args.output)
    rig_data = np.load(args.work / f"{args.member}-rig.npz")
    dimensions = (810,1104) if args.preview is not None else (WIDTH,HEIGHT)
    if args.member == "ridho":
        uv = rig_data["dragon_uv"]
        positions = rig_data["dragon_frames"]
        # Keep the iris reflection on its painted anatomical landmark.
        dx = (uv[:,0]*543-278.4)**2 + (uv[:,1]*724-147.8)**2
        nearest = np.argsort(dx)[:4]
        weights = 1/np.maximum(dx[nearest], .002)
        weights /= weights.sum()
        landmark = (positions[::4,nearest,:] * weights[None,:,None]).sum(axis=1)
        result = []
        for x,y,z in landmark:
            screen_x = .5 + (x/543-.5) * ((543/724)/(810/1104)) * (1+z*.00065)
            screen_y = .5 + (y/724-.5) * (1+z*.00065)
            result.append([round(float(screen_x)*100,2),round(float(screen_y)*100,2)])
        (args.output / "ridho-iris.json").write_text(json.dumps(result,separators=(",",":")))
    painter = Painter(args.member, master, matte, masks, rig_data, dimensions)
    if args.preview is None:
        encode(painter, dimensions, args.work, args.output, args.member)
    else:
        rgb = painter.frame(args.preview)
        Image.frombytes("RGB", dimensions, rgb).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(
            args.work / f"{args.member}-preview-{args.preview}.png")


if __name__ == "__main__":
    main()
