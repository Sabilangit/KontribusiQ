import { movePainting, setPaintingPose } from "./team-paint-interaction.js";

// Koordinat tali dan kartu memakai satuan yang sama, 100 = lebar kartu.
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));

export function attachLanyard(node, activate, bump, playCue) {
  const strands = node.querySelectorAll(".team-ribbon path");
  const pivot = node.querySelector(".team-swing");
  const tilt = node.querySelector(".team-tilt");
  const portrait = node.querySelector(".team-face");
  let previousPose = "";
  let enabled = false;
  let drag = null;
  let dragged = false;
  let frame = 0;
  let reflectFrame = 0;
  let last = 0;
  let x = 0, y = 0, vx = 0, vy = 0;
  let roll = 0, spin = 0;
  let hoverX = 0, hoverY = 0;
  let lastPaintResponse = -500;

  function openPainting() {
    if (!node.classList.contains("is-front") || !node.classList.contains("is-flipped")) return;
    return node.querySelector(".team-back-art[data-live=true]");
  }

  function respond(art, event, force = 0, bounds) {
    if (!art || (!force && event.timeStamp - lastPaintResponse < 320)) return;
    lastPaintResponse = event.timeStamp;
    const rect = bounds ?? node.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width;
    const v = (event.clientY - rect.top) / rect.height;
    movePainting(art, Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v)), force);
  }

  function render() {
    // Ujung atas tetap terikat. Saat tali mengendur, lengkungannya bertambah.
    const bend = clamp(vx * .045, 12) + Math.min(y, 0) * (x < 0 ? -.65 : .65);
    const line = `M${50 + x} ${100 + y} C${50 + x * .77 + bend} 76 ${50 - bend} 42 50 14 V-500`;
    for (const path of strands) path.setAttribute("d", line);
    pivot.style.transform = `translate(${x}cqw, ${y}cqw) rotateZ(${roll}deg)`;
    reflect();
  }

  // Ubah lapisan yang bergerak saja agar gaya seluruh isi kartu tidak dihitung ulang.
  function reflect() {
    const yaw = hoverX * 12 - x * .55 + spin * .025;
    const pitch = -hoverY * 8 - y * .45;
    tilt.style.transform = `rotateY(${yaw.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg)`;
    const dx = clamp(hoverX * 4 - x * .09, 5);
    portrait.style.transform = `translate3d(${-50 + dx}%, 0, 0) scale(${1 + Math.abs(dx) * .012})`;
    const art = openPainting();
    if (art) setPaintingPose(art, hoverX, hoverY, x, y, spin);
  }

  function scheduleReflection() {
    if (reflectFrame) return;
    reflectFrame = requestAnimationFrame(() => {
      reflectFrame = 0;
      reflect();
    });
  }

  function wake() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  function step(now) {
    frame = 0;
    // Integrasi dalam langkah kecil agar ayunan stabil pada frame rate rendah.
    let remaining = Math.min(.064, (now - last) / 1000);
    last = now;
    while (remaining > 0) {
      const dt = Math.min(1 / 120, remaining);
      if (!drag) {
        vx -= (120 * x + 6.6 * vx) * dt;
        vy -= (250 * y + 14 * vy) * dt;
        x += vx * dt;
        y += vy * dt;
      }
      // Kartu mengejar gerak kait dengan sedikit jeda.
      spin -= (265 * (roll + .41 * x) + 16 * spin) * dt;
      roll += spin * dt;
      remaining -= dt;
    }
    const settled = Math.abs(roll + .41 * x) + Math.abs(spin) * .1 < .06;
    if (settled && (drag || Math.abs(x) + Math.abs(y) + .1 * (Math.abs(vx) + Math.abs(vy)) < .06)) {
      if (!drag) x = y = vx = vy = 0;
      roll = -.41 * x;
      spin = 0;
      if (!drag) node.classList.remove("is-swinging");
    } else {
      frame = requestAnimationFrame(step);
    }
    render();
  }

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    if (!enabled) return;
    const bounds = node.getBoundingClientRect();
    const width = bounds.width;
    if (event.pointerType !== "mouse") respond(openPainting(), event, 0, bounds);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: x, startY: y, unit: 100 / width, time: event.timeStamp };
    vx = vy = hoverX = hoverY = 0;
    node.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (!enabled || !event.isPrimary) return;
    if (!drag) {
      if (event.pointerType !== "mouse") return;
      const rect = node.getBoundingClientRect();
      hoverX = 2 * (event.clientX - rect.left) / rect.width - 1;
      hoverY = 2 * (event.clientY - rect.top) / rect.height - 1;
      scheduleReflection();
      respond(openPainting(), event, 0, rect);
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged) {
      const art = openPainting();
      if (art || node.querySelector(".river-paper")) {
        playCue("drag");
        respond(art, event, Math.sign(dx || 1) * .54);
      }
    }
    dragged = true;
    node.classList.add("is-swinging");
    const nextX = clamp(drag.startX + dx * drag.unit * .75, 49);
    const nextY = clamp(drag.startY + dy * drag.unit * .48, 17) - nextX ** 2 / 155;
    const dt = Math.max(.008, (event.timeStamp - drag.time) / 1000);
    vx = clamp((nextX - x) / dt, 245);
    vy = clamp((nextY - y) / dt, 140);
    x = nextX;
    y = nextY;
    // Teruskan sebagian momentum sekali saat tepi kartu menyentuh tetangganya.
    if (!drag.touched && Math.abs(x) > 14) {
      drag.touched = true;
      bump(Math.sign(x), .5 + Math.abs(vx) / 190);
    }
    drag.time = event.timeStamp;
    wake();
  }

  function end(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (event.timeStamp - drag.time > 70) vx = vy = 0;
    if (dragged) {
      const art = openPainting();
      if (art || node.querySelector(".river-paper")) {
        playCue("release");
        respond(art, event, clamp((vx || x * 3) / 150, 1) || .18);
      }
    }
    drag = null;
    wake();
  }

  function leave() {
    if (!enabled || drag) return;
    hoverX = hoverY = 0;
    scheduleReflection();
  }

  function click(event) {
    if (!dragged || !event.detail) activate(event.detail === 0);
    dragged = false;
  }

  const events = { pointerdown: start, pointermove: move, lostpointercapture: end, pointerleave: leave, click };
  for (const [type, listener] of Object.entries(events)) node.addEventListener(type, listener);

  return {
    // Satu transformasi lokal per kartu. Kartu yang sudah di luar layar
    // tidak memerlukan pembaruan posisi saat profil lain berganti.
    position(group, focus, turn, entry) {
      const key = [group, focus, turn, entry].join();
      if (key === previousPose) return;
      previousPose = key;
      const away = Math.abs(turn);
      const spread = group * (1 - focus) ** 2;
      const lift = away * (1 - focus);
      const x = `calc(var(--column) * var(--gap) * ${spread} + var(--focus-x) * ${1 - spread} + var(--travel) * ${turn})`;
      const y = `calc(var(--row) * ${group} + var(--focus-y) * ${focus} - ${lift * 96 + entry * 29}cqh)`;
      const lean = `calc(var(--lean) * ${1 + entry - .5 * focus} - ${turn * 29}deg)`;
      const scale = `calc(${1 - away * .28} + ${focus} * (var(--zoom) - 1))`;
      node.style.setProperty("--team-pose", `translate3d(${x}, ${y}, 0) rotateZ(${lean}) scale(${scale})`);
      tilt.style.rotate = `y calc(${-65 * turn}deg + var(--lean) * ${entry * 6})`;
    },
    enable(value) {
      enabled = value;
      if (enabled) return;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(reflectFrame);
      reflectFrame = 0;
      frame = x = y = vx = vy = roll = spin = hoverX = hoverY = 0;
      drag = null;
      node.classList.remove("is-swinging");
      render();
    },
    nudge(direction) {
      if (!enabled || drag) return;
      vx = 65 * direction;
      vy = 44;
      wake();
    },
    destroy() {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(reflectFrame);
      reflectFrame = 0;
      for (const [type, listener] of Object.entries(events)) node.removeEventListener(type, listener);
    },
  };
}
