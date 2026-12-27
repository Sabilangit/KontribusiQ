// Koordinat tali dan kartu memakai satuan yang sama, 100 = lebar kartu.
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));

export function attachLanyard(node, activate) {
  const ribbon = node.querySelector(".team-ribbon path");
  const pivot = node.querySelector(".team-swing");
  let enabled = false;
  let drag = null;
  let dragged = false;
  let frame = 0;
  let last = 0;
  let x = 0, y = 0, vx = 0, vy = 0;
  let roll = 0, spin = 0;
  let hoverX = 0, hoverY = 0;

  function render() {
    // Ujung atas tetap terikat. Saat tali mengendur, lengkungannya bertambah.
    const bend = clamp(vx * .045, 12) + Math.min(y, 0) * (x < 0 ? -.65 : .65);
    ribbon.setAttribute("d", `M${50 + x} ${100 + y} C${50 + x * .77 + bend} 76 ${50 - bend} 42 50 14 V-500`);
    pivot.style.transform = `translate(${x}cqw, ${y}cqw) rotateZ(${roll}deg)`;
    reflect();
  }

  function reflect() {
    pivot.style.setProperty("--tilt", `${hoverX * 12 - x * .55 + spin * .025}deg`);
    pivot.style.setProperty("--pitch", `${hoverY * -8 - y * .45}deg`);
    pivot.style.setProperty("--shine-x", `${50 + clamp(hoverX * 44 + x, 48)}%`);
    pivot.style.setProperty("--shadow-x", `${2 - x * .09 - hoverX * 2}cqw`);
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
    const width = node.getBoundingClientRect().width;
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
      reflect();
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    dragged = true;
    node.classList.add("is-swinging");
    const nextX = clamp(drag.startX + dx * drag.unit * .75, 49);
    const nextY = clamp(drag.startY + dy * drag.unit * .48, 17) - nextX ** 2 / 155;
    const dt = Math.max(.008, (event.timeStamp - drag.time) / 1000);
    vx = clamp((nextX - x) / dt, 245);
    vy = clamp((nextY - y) / dt, 140);
    x = nextX;
    y = nextY;
    drag.time = event.timeStamp;
    wake();
  }

  function end(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (event.timeStamp - drag.time > 70) vx = vy = 0;
    drag = null;
    wake();
  }

  function leave() {
    if (!enabled || drag) return;
    hoverX = hoverY = 0;
    reflect();
  }

  function click(event) {
    if (!dragged || !event.detail) activate(event.detail === 0);
    dragged = false;
  }

  const events = { pointerdown: start, pointermove: move, lostpointercapture: end, pointerleave: leave, click };
  for (const [type, listener] of Object.entries(events)) node.addEventListener(type, listener);

  return {
    enable(value) {
      enabled = value;
      if (enabled) return;
      cancelAnimationFrame(frame);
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
      for (const [type, listener] of Object.entries(events)) node.removeEventListener(type, listener);
    },
  };
}
