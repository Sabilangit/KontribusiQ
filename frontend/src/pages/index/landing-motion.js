// Waktu dalam milidetik. Gerak berhenti saat jarak tersisa di bawah 0,1 px.
export function approach(from, to, dt, response = 52) {
  const next = to + (from - to) * Math.exp(-dt / response);
  return Math.abs(next - to) < .1 ? to : next;
}

// Tahan sebentar di setiap sisi, dengan kecepatan nol di ujung perpindahan.
export function sceneProgress(value, last) {
  const x = Math.max(0, Math.min(last, value));
  const index = Math.floor(x);
  const t = Math.max(0, Math.min(1, (x - index - .12) / .76));
  return index + t * t * (3 - 2 * t);
}

// offsetTop tidak ikut berubah ketika kartu dimiringkan atau diputar.
export function layoutBox(node) {
  let top = 0;
  for (let el = node; el; el = el.offsetParent) top += el.offsetTop;
  return { top, height: node.offsetHeight };
}

// Gabungkan event pointer dan baca geometri paling banyak sekali per frame.
export function followPointer(node, apply) {
  let pointer, id, last;
  let width = 1, height = 1;
  let x = 0, y = 0, tx = 0, ty = 0;
  function draw(now) {
    id = 0;
    if (pointer) {
      const r = node.getBoundingClientRect();
      width = r.width || 1;
      height = r.height || 1;
      tx = pointer.clientX - r.left - r.width / 2;
      ty = pointer.clientY - r.top - r.height / 2;
      pointer = null;
    }
    const dt = last ? now - last : 16;
    last = now;
    x = approach(x, tx, dt, 65);
    y = approach(y, ty, dt, 65);
    apply(x, y, width, height);
    if (x !== tx || y !== ty) id = requestAnimationFrame(draw);
    else last = 0;
  }
  function move(event) {
    pointer = event;
    if (!id) id = requestAnimationFrame(draw);
  }
  function leave() {
    tx = ty = 0;
    move(null);
  }
  node.addEventListener("mousemove", move);
  node.addEventListener("mouseleave", leave);
  return () => {
    cancelAnimationFrame(id);
    node.removeEventListener("mousemove", move);
    node.removeEventListener("mouseleave", leave);
    apply(0, 0, width, height);
  };
}

// Zona kecil di sekitar titik tengah mencegah teks bolak-balik saat scroll berhenti.
export function activeScene(progress, current) {
  return Math.abs(progress - current) < .55 ? current : Math.round(progress);
}
