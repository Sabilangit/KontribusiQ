"""Compose the Blender passes with OpenCV. Run after render.py:
python film.py /tmp/press frontend/static/img/team/press [wide tall naila ...]
"""

from pathlib import Path
from math import sin, pi
from functools import lru_cache
import cv2 as cv
import numpy as np
from PIL import Image
import subprocess
import sys

cv.setNumThreads(1)
root, target = map(Path, sys.argv[1:3])
target.mkdir(parents=True, exist_ok=True)
members = ["naila", "ridho", "sabil", "raihan"]
fps = 24
dark = (34, 23, 13)
cream = (217, 241, 255)
blue = (206, 74, 17)
mint = (185, 228, 53)
gold = (36, 180, 251)
red = (31, 83, 252)
accent = [mint, blue, gold, red]


def smooth(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def slide(t, a, b):
    return smooth((t - a) / (b - a))


@lru_cache(None)
def sprite(name, width):
    im = cv.imread(str(root / (name + ".png")), cv.IMREAD_UNCHANGED)
    if im is None:
        raise ValueError(name)
    h, w = im.shape[:2]
    return cv.resize(im, (width, round(width * h / w)), interpolation=cv.INTER_AREA)


def paste(frame, layer, x, y):
    h, w = layer.shape[:2]
    x, y = round(x - w / 2), round(y - h / 2)
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(frame.shape[1], x + w), min(frame.shape[0], y + h)
    if x0 >= x1 or y0 >= y1:
        return
    src = layer[y0 - y : y1 - y, x0 - x : x1 - x]
    dst = frame[y0:y1, x0:x1]
    mask = src[:, :, 3:].astype("float32") / 255
    dst[:] = dst + (src[:, :, :3].astype("float32") - dst) * mask


def item(frame, layer, x, y, shade=6):
    if shade:
        shadow = np.zeros_like(layer)
        shadow[:, :, 3] = cv.GaussianBlur(layer[:, :, 3], (13, 13), 3) * 0.62
        paste(frame, shadow, x + shade * 0.46, y + shade)
    paste(frame, layer, x, y)


def wheel(frame, name, x, y, width, phase):
    im = sprite(name, width)
    rot = cv.getRotationMatrix2D((width / 2, width / 2), phase * 360, 1)
    item(frame, cv.warpAffine(im, rot, (width, width)), x, y)


def card(state):
    # Three physical print passes. Keep the slot transparent.
    a = np.zeros((300, 224, 4), np.uint8)
    cv.rectangle(a, (6, 6), (217, 293), (*cream, 255), 12, cv.LINE_AA)
    cv.rectangle(a, (6, 6), (217, 293), (*cream, 255), -1)
    cv.line(a, (91, 19), (133, 19), (0, 0, 0, 0), 11, cv.LINE_AA)
    cv.rectangle(
        a, (11, 38), (212, 241), (*(blue if state else (196, 219, 233)), 255), -1
    )
    if state:
        cv.circle(a, (107, 140), 58, (255, 255, 255, 255), 19, cv.LINE_AA)
    if state == 2:
        for u, v in [((105, 153), (136, 180)), ((136, 180), (193, 112))]:
            cv.line(a, u, v, (*mint, 255), 21, cv.LINE_AA)
    cv.rectangle(a, (12, 254), (135, 265), (*dark, 255), -1)
    cv.rectangle(a, (12, 273), (86, 279), (*blue, 255), -1)
    for x in range(161, 213, 9):
        cv.line(a, (x, 255), (x, 280), (*dark, 255), 3)
    return cv.resize(a, (112, 150), interpolation=cv.INTER_AREA)


cards = [card(i) for i in range(3)]


def mechanism(i, t, reverse):
    base = sprite("bed" + str(i), 400)[:, :, :3].copy()
    # Brass drives turn an integral number of times over a loop.
    phase = t / 3
    if i == 0:
        for side in (0, 1):
            wheel(base, "cog", 42 + 316 * side, 205, 80, phase * (-1 if side else 1))
        for j in range(4):
            x = 205 + round((0.5 + 0.5 * sin(phase * pi * 2 + j * 1.5)) * 48)
            cv.rectangle(
                base, (x, 113 + j * 32), (x + 24, 121 + j * 32), accent[3 - j], -1
            )
    elif i == 1:
        wheel(base, "drive", 88, 145, 128, phase)
        wheel(base, "cog", 201, 137, 128, -phase + 0.02)
        wheel(base, "drive", 314, 145, 128, phase)
    elif i == 2:
        wheel(base, "fly", 200, 143, 105, phase)
        for x in (96, 304):
            wheel(base, "cog", x, 178, 62, -phase)
    else:
        wheel(base, "fly", 200, 149, 145, phase)
        for x in (82, 318):
            wheel(base, "drive", x, 167, 120, -phase + 0.02)
    # A line of return rollers below the transport.
    for x in range(80, 380, 60):
        wheel(base, "cog" if x == 200 else "drive", x, 504, 53, -phase)
    step = -1 if reverse else 1
    for y in [285, 452]:
        for x in range(-40, 401, 40):
            u = x + round((step * phase * 240) % 40)
            cv.line(base, (u, y), (u + 22, y), (80, 85, 87), 3)
    return base


def paint(frame, x, y, origin, reverse):
    # Rollers expose the ink only behind each line of contact.
    direction = -1 if reverse else 1
    leads = (x + np.arange(112) - 56 - origin) * direction
    sheet = cards[0].copy()
    for index, pos in enumerate([96, 304], 1):
        sheet[:, leads > pos] = cards[index][:, leads > pos]
    item(frame, sheet, x, y, 7)


def layout(t, tall, focus):
    # Mobile folds the route into a U. The downstroke is hidden by the
    # two housings where the camera changes floors.
    stations = (
        [(0, 0), (400, 0), (400, 544), (0, 544)]
        if tall
        else [(i * 400, 0) for i in range(4)]
    )
    if focus is not None:
        stations = [((i - focus) * 400, 0) for i in range(4)]
    frame = np.empty(
        (
            544 if not tall else 1088,
            400 if focus is not None else 800 if tall else 1600,
            3,
        ),
        np.uint8,
    )
    for i, (x, y) in enumerate(stations):
        if focus is None or focus == i:
            frame[y : y + 544, x : x + 400] = mechanism(i, t, tall and i >= 2)
    _, pins, press, clasp = stations
    rev = -1 if tall else 1
    if focus is None or focus == 0:
        for j in range(4):
            item(frame, cards[0], 146 + j * 4, 381 - j * 4, 3)
    if focus is None:
        q = t
        if t < 2.25:
            x = 158 + 242 * slide(t, 0.34, 2.25)
        elif t < 3.95:
            x = 400 + 200 * slide(t, 2.25, 3.03)
        elif t < 5.35:
            x = 600 + (140 if tall else 200) * slide(t, 3.95, 4.78 if tall else 5.35)
        elif t < 7.65:
            x = (740 if tall else 800) + rev * (340 if tall else 400) * slide(
                t, 5.35, 7.65
            )
        else:
            x = clasp[0] + 200 - rev * 200 * (1 - slide(t, 7.65, 8.4))
        y = 369 + (544 * slide(t, 4.62, 5.62) if tall else 0)
        if t < 2.25:
            y -= 11 * sin(pi * slide(t, 0.34, 2.25))
        if t >= 8.4:
            y -= 463 * slide(t, 9.65, 11.34)
        if tall and t < 5.35:
            item(frame, cards[0], x, y)
        elif t >= 7.65:
            item(frame[clasp[1] :], cards[2], x, y - clasp[1])
        else:
            paint(frame, x, y, press[0] + (400 if tall else 0), tall)
    else:
        # Each close-up is an independent three second mechanism cycle.
        q = [t * 0.75, 2.25 + t, 5.35 + t * 0.77, 7.65 + t * 1.45][focus]
        x = -68 + 536 * slide(t, 0, 3)
        if focus == 0:
            item(
                frame,
                cards[0],
                158 + 315 * slide(t, 0.34, 2.57),
                369 - 12 * sin(pi * slide(t, 0.34, 2.57)),
            )
        if focus == 1:
            item(
                frame,
                cards[0],
                -68 + 268 * slide(t, 0, 0.8) + 268 * slide(t, 1.7, 2.98),
                369,
            )
        if focus == 2:
            paint(frame, x, 369, 0, False)
        if focus == 3:
            item(
                frame,
                cards[2],
                -68 + 268 * slide(q, 7.65, 8.4),
                369 - 463 * slide(q, 9.65, 11.32),
            )
    if focus in (0, None):
        lift = slide(q, 0.05, 0.38) - slide(q, 0.68, 1.3)
        item(frame, sprite("catch", 94), 158, 229 + 44 * lift)
    if focus in (1, None):
        hit = slide(q, 2.83, 3.12) - slide(q, 3.62, 3.95)
        item(frame, sprite("pins", 188), pins[0] + 200, 231 + 46 * hit)
    if focus in (2, None):
        for j in (0, 1):
            x = press[0] + (304 - j * 208 if tall else 96 + j * 208)
            y = press[1] + 369
            item(frame, sprite("roller" + str(j), 80), x, y)
            # Specular line travels across the ink cylinder.
            off = round(23 * sin(2 * pi * t + j))
            cv.line(
                frame,
                (x + off, y - 63),
                (x + off, y + 63),
                (203, 210, 161) if j else (252, 145, 62),
                2,
                cv.LINE_AA,
            )
    if focus in (3, None):
        grip = slide(q, 8.44, 9.38)
        lift = slide(q, 9.65, 11.32)
        top = clasp[1] + (
            208 + 66 * grip - 463 * lift
            if q < 11.32
            else -60 + 268 * slide(q, 11.32, 11.99)
        )
        u = clasp[0] + 200
        cv.rectangle(
            frame, (u - 13, clasp[1]), (u + 13, max(clasp[1], round(top))), blue, -1
        )
        for k in range(0, max(0, int(top - clasp[1] - 15)), 10):
            cv.line(frame, (u - 9, round(top) - k), (u - 6, round(top) - k), cream, 2)
        if tall:
            item(frame[544:], sprite("catch", 108), u, top - 544)
        else:
            item(frame, sprite("catch", 108), u, top)
    return frame


def sequence(name):
    active = members.index(name) if name in members else None
    count = (12 if active is None else 3) * fps
    for n in range(count):
        # Open the film on the inking pass.
        t = (n / fps + 6) % 12 if active is None else (n / fps + 1.5) % 3
        yield layout(t, name == "tall", active)


def encode(name):
    frames = sequence(name)
    first = next(frames)
    cv.imwrite(str(target / (name + ".webp")), first, [cv.IMWRITE_WEBP_QUALITY, 87])
    height, width = first.shape[:2]
    size, quality = {"wide": ("1360:462", "23"), "tall": ("552:750", "25")}.get(
        name, ("400:544", "18")
    )
    proc = subprocess.Popen(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "bgr24",
            "-s",
            f"{width}x{height}",
            "-r",
            str(fps),
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-vf",
            "scale=" + size + ",setsar=1",
            "-preset",
            "medium",
            "-threads",
            "2",
            "-crf",
            quality,
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(target / (name + ".mp4")),
        ],
        stdin=subprocess.PIPE,
    )
    proc.stdin.write(first.tobytes())
    for frame in frames:
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    if proc.wait():
        raise RuntimeError(name)


if __name__ == "__main__":
    for i, name in enumerate(members):
        cv.imwrite(
            str(target / (name + "-cover.webp")),
            sprite("cover" + str(i), 400),
            [cv.IMWRITE_WEBP_QUALITY, 86],
        )
    for name in sys.argv[3:] or ["wide", "tall", *members]:
        encode(name)
    previews = Path(__file__).resolve().parents[2] / "src/pages/index/team-previews"
    for file in target.glob("*.webp"):
        with Image.open(file) as image:
            image.thumbnail((72, 98) if file.stem.endswith("-cover") else (164, 132))
            image.save(previews / ("press-" + file.name), quality=55)
