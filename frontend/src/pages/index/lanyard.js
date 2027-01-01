// Koordinat tali dan kartu memakai satuan yang sama, 100 = lebar kartu.
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));

export function attachLanyard(node, activate, bump, playCue) {
  const strands = node.querySelectorAll(".team-ribbon path");
  const pivot = node.querySelector(".team-swing");
  const clasp = node.querySelector(".team-clasp");
  const tilt = node.querySelector(".team-tilt");
  const portrait = node.querySelector(".team-face");
  let previousPose = "";
  let enabled = false;
  let drag = null;
  let dragged = false;
  let frame = 0;
  let pointer = null;
  let hoverTargetX = 0, hoverTargetY = 0;
  let lastLine = "";
  let wasAtRest = false;
  let last = 0;
  let x = 0, y = 0, vx = 0, vy = 0;
  let roll = 0, spin = 0;
  let hoverX = 0, hoverY = 0;
  let hinge = 0, hingeSpeed = 0;
  let contactLeft = Infinity, contactRight = Infinity;
  let chainDepth = 0;
  let swingBumpSide = 0;

  function neighborRig(sibling) {
    return sibling?.classList.contains("team-rig") ? sibling : null;
  }

  function inPressWall() {
    return Boolean(node.closest(".is-press")) && !node.classList.contains("custom-pass-rig");
  }

  function measureContacts() {
    if (node.classList.contains("custom-pass-rig") || node.closest(".is-press, .is-workflow, .is-profile")) {
      contactLeft = contactRight = Infinity;
      return;
    }
    const bounds = node.getBoundingClientRect();
    contactLeft = contactDistance(bounds, neighborRig(node.previousElementSibling), -1);
    contactRight = contactDistance(bounds, neighborRig(node.nextElementSibling), 1);
  }

  // Posisi genggaman menentukan torsi. Genggaman dekat kait memberi
  // lengan momen yang lebih pendek daripada tarikan di tepi bawah.
  function targetRoll() {
    if (!drag) return -.41 * x;
    return clamp(-(.14 + .39 * drag.depth) * x + drag.side * y * .44, 28);
  }

  function contactDistance(bounds, neighbor, side) {
    if (!neighbor) return Infinity;
    const other = neighbor.getBoundingClientRect();
    if (bounds.bottom <= other.top || other.bottom <= bounds.top) return Infinity;
    const gap = side > 0 ? other.left - bounds.right : bounds.left - other.right;
    return Math.max(4, gap * 100 / bounds.width + 3);
  }

  function render() {
    // Saat hanya hover, tali dan pengait tidak perlu dihitung ulang.
    const atRest = !(x || y || vx || roll || hinge);
    if (atRest && wasAtRest) {
      reflect();
      return;
    }
    wasAtRest = atRest;
    // Ujung atas tetap terikat. Saat tali mengendur, lengkungannya bertambah.
    const bend = clamp(vx * .045, 12) + Math.min(y, 0) * (x < 0 ? -.65 : .65);
    const mid = 50 + x * .49 + bend;
    const line = `M${(50 + x).toFixed(2)} ${(100 + y).toFixed(2)} Q${(50 + x + hinge * .36).toFixed(2)} ${(79 + y).toFixed(2)} ${mid.toFixed(2)} 57 T50 14 V-500`;
    if (clasp) clasp.style.transform = `rotateZ(${hinge - roll}deg)`;

    if (line !== lastLine) {
      for (const path of strands) path.setAttribute("d", line);
      lastLine = line;
    }
    pivot.style.transform = `translate(${x}cqw, ${y}cqw) rotateZ(${roll}deg)`;
    reflect();
  }

  // Ubah lapisan yang bergerak saja agar gaya seluruh isi kartu tidak dihitung ulang.
  function reflect() {
    const yaw = hoverX * 12 - x * .55 + spin * .025;
    const pitch = -hoverY * 8 - y * .45;
    tilt.style.transform = `rotateY(${yaw.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg)`;
    if (inPressWall()) return;
    const dx = clamp(hoverX * 4 - x * .09, 5);
    if (portrait) portrait.style.transform = `translate3d(${-50 + dx}%, 0, 0) scale(${1 + Math.abs(dx) * .012})`;
    tilt.style.setProperty("--glint", (50 + clamp(yaw * 2.4, 45)).toFixed(1) + "%");
  }

  function updateHover(dt) {
    // Coalesce high-frequency pointer events into one read per frame.
    if (pointer) {
      const rect = node.getBoundingClientRect();
      hoverTargetX = clamp(2 * (pointer.x - rect.left) / rect.width - 1, 1);
      hoverTargetY = clamp(2 * (pointer.y - rect.top) / rect.height - 1, 1);
      pointer = null;
    }
    const weight = 1 - Math.exp(-dt / .048);
    hoverX += (hoverTargetX - hoverX) * weight;
    hoverY += (hoverTargetY - hoverY) * weight;
    if (Math.abs(hoverTargetX - hoverX) + Math.abs(hoverTargetY - hoverY) > .002) return false;
    hoverX = hoverTargetX;
    hoverY = hoverTargetY;
    return true;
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
    let remaining = Math.max(0, Math.min(.064, (now - last) / 1000));
    const hoverSettled = updateHover(remaining);
    last = now;
    while (remaining > 0) {
      const dt = Math.min(1 / 120, remaining);
      if (!drag) {
        vx -= (120 * x + 7.6 * vx) * dt;
        vy -= (250 * y + 14 * vy) * dt;
        x += vx * dt;
        y += vy * dt;
        // Rantai momentum ala bandul Newton saat kartu yang dilepas menyentuh tetangganya.
        if (chainDepth < 3) {
          if (Math.abs(x) < 4) swingBumpSide = 0;
          if (x > contactRight && vx > 24 && swingBumpSide !== 1) {
            swingBumpSide = 1;
            const impulse = Math.min(2.1, .65 + Math.abs(vx) / 135);
            vx *= -.32;
            chainDepth += 1;
            bump?.(1, impulse, chainDepth);
            playCue?.("clack", 1 + (chainDepth - 1) * .09);
          } else if (x < -contactLeft && vx < -24 && swingBumpSide !== -1) {
            swingBumpSide = -1;
            const impulse = Math.min(2.1, .65 + Math.abs(vx) / 135);
            vx *= -.32;
            chainDepth += 1;
            bump?.(-1, impulse, chainDepth);
            playCue?.("clack", 1 + (chainDepth - 1) * .09);
          }
        }
      }
      // Kartu mengejar gerak kait dengan sedikit jeda.
      hingeSpeed += (480 * (-.54 * x - hinge) - 30 * hingeSpeed) * dt;
      hinge += hingeSpeed * dt;
      spin -= (265 * (roll - targetRoll()) + 16 * spin) * dt;
      roll += spin * dt;
      remaining -= dt;
    }
    const settled = Math.abs(roll - targetRoll()) + Math.abs(spin) * .1 < .06 &&
      Math.abs(hinge + .54 * x) + Math.abs(hingeSpeed) * .05 < .06;
    if (hoverSettled && settled && (drag || Math.abs(x) + Math.abs(y) + .1 * (Math.abs(vx) + Math.abs(vy)) < .06)) {
      if (!drag) x = y = vx = vy = 0;
      roll = targetRoll();
      hinge = -.54 * x;
      hingeSpeed = spin = 0;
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
    const left = contactDistance(bounds, neighborRig(node.previousElementSibling), -1);
    const right = contactDistance(bounds, neighborRig(node.nextElementSibling), 1);
    contactLeft = left;
    contactRight = right;
    chainDepth = 0;
    swingBumpSide = 0;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, startX: x, startY: y,
      unit: 100 / width, time: event.timeStamp,
      depth: clamp((event.clientY - bounds.top) / bounds.height, 1),
      side: clamp(2 * (event.clientX - bounds.left) / width - 1, 1),
      left,
      right,
    };
    pointer = null;
    vx = vy = hoverTargetX = hoverTargetY = 0;
    wake();
    node.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (!enabled || !event.isPrimary) return;
    if (!drag) {
      if (event.pointerType !== "mouse" || inPressWall()) return;
      pointer = { x: event.clientX, y: event.clientY };
      wake();
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged && event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return;
    if (!dragged) playCue?.("drag");
    dragged = true;
    node.classList.add("is-swinging");
    const nextX = clamp(drag.startX + dx * drag.unit * .75, 49);
    const startHeight = drag.startY + drag.startX ** 2 / 155;
    const nextY = clamp(startHeight + dy * drag.unit * .48, 17) - nextX ** 2 / 155;
    const dt = Math.max(.008, (event.timeStamp - drag.time) / 1000);
    const weight = 1 - Math.exp(-dt / .022);
    vx += (clamp((nextX - x) / dt, 245) - vx) * weight;
    vy += (clamp((nextY - y) / dt, 140) - vy) * weight;
    x = nextX;
    y = nextY;
    // Teruskan sebagian momentum sekali saat tepi kartu menyentuh tetangganya.
    if (!drag.touched && Math.abs(x) > (x > 0 ? drag.right : drag.left)) {
      drag.touched = true;
      bump?.(Math.sign(x), .5 + Math.abs(vx) / 190, 1);
      playCue?.("clack", 1);
    }
    drag.time = event.timeStamp;
    wake();
  }

  function end(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const decay = Math.exp(-Math.max(0, event.timeStamp - drag.time - 16) / 32);
    vx *= decay;
    vy *= decay;
    if (event.type === "pointercancel") vx = vy = 0;
    if (dragged) playCue?.(event.type === "pointercancel" ? "cancel" : "release");
    drag = null;
    wake();
  }

  function leave() {
    if (!enabled || drag) return;
    pointer = null;
    hoverTargetX = hoverTargetY = 0;
    wake();
  }

  function click(event) {
    if (!dragged || !event.detail) activate(event.detail === 0);
    dragged = false;
  }

  const events = { pointerdown: start, pointermove: move, lostpointercapture: end, pointercancel: end, pointerleave: leave, click };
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
      pointer = null;
      hoverTargetX = hoverTargetY = 0;
      frame = x = y = vx = vy = roll = spin = hinge = hingeSpeed = hoverX = hoverY = 0;
      chainDepth = swingBumpSide = 0;
      contactLeft = contactRight = Infinity;
      drag = null;
      node.classList.remove("is-swinging");
      render();
    },
    nudge(direction, depth = 0) {
      if (!enabled || drag) return;
      chainDepth = depth;
      swingBumpSide = 0;
      if (depth < 3) measureContacts();
      else contactLeft = contactRight = Infinity;
      vx = clamp(65 * direction, 220);
      vy = 44;
      wake();
    },
    destroy() {
      cancelAnimationFrame(frame);
      pointer = null;
      hoverTargetX = hoverTargetY = 0;
      for (const [type, listener] of Object.entries(events)) node.removeEventListener(type, listener);
    },
  };
}
