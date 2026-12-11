// Geometri figur 3D untuk kartu peran di halaman depan. Hanya data murni; Page.svelte yang merendernya.

// Warna hex digeser kecerahannya (faktor f) menjadi rgb(...) untuk sisi kotak.
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return "rgb(" + [16, 8, 0].map((k) => Math.min(255, Math.round(((n >> k) & 255) * f))).join(",") + ")";
}

// Enam sisi kotak. Setiap sisi punya ukuran, posisi di dalam kotak, transform, dan warna.
export function boxFaces(w, h, d, c) {
  return [
    { w, h, t: `translateZ(${d / 2}px)`, l: 0, tp: 0, bg: shade(c, 1) },
    { w, h, t: `rotateY(180deg) translateZ(${d / 2}px)`, l: 0, tp: 0, bg: shade(c, 0.7) },
    { w: d, h, t: `rotateY(90deg) translateZ(${w / 2}px)`, l: (w - d) / 2, tp: 0, bg: shade(c, 0.86) },
    { w: d, h, t: `rotateY(-90deg) translateZ(${w / 2}px)`, l: (w - d) / 2, tp: 0, bg: shade(c, 0.8) },
    { w, h: d, t: `rotateX(90deg) translateZ(${h / 2}px)`, l: 0, tp: (h - d) / 2, bg: shade(c, 1.1) },
    { w, h: d, t: `rotateX(-90deg) translateZ(${h / 2}px)`, l: 0, tp: (h - d) / 2, bg: shade(c, 0.6) },
  ];
}

function box(w, h, d, c, eyes = false) {
  return { w, h, d, c, eyes, faces: boxFaces(w, h, d, c) };
}

// Bagian figur untuk kartu peran ke-i (0 = Mahasiswa, 1 = Ketua, 2 = Dosen).
// Bagian: x/y posisi wrapper; sw = ayun dengan jeda dl (detik); z = translateZ kotak;
// kids = kotak yang menempel di lengan kanan (ra) dan ikut ayun bersamanya.
export function figure(i) {
  const [c0, c1] = [
    ["#5b8cff", "#12306b"],
    ["#1f5eff", "#0c1526"],
    ["#0c1526", "#2a3a58"],
  ][i];
  const sk = "#eaf1ff";
  const ink = "#0c1526";
  const parts = [];
  const add = (b, x, y, { sw = false, dl = 0, z = null } = {}) => {
    const p = { box: b, x, y, sw, dl, z, kids: [] };
    parts.push(p);
    return p;
  };
  const kid = (p, b, x, y, z) => p.kids.push({ box: b, x, y, z });

  add(box(46, 56, 26, c0), -23, 42);
  add(box(40, 40, 40, sk, true), -20, 0);
  add(box(20, 52, 22, c1), -22, 98, { sw: true, dl: -0.65 });
  add(box(20, 52, 22, c1), 2, 98, { sw: true, dl: 0 });
  add(box(14, 50, 14, c0), -37, 44, { sw: true, dl: 0 });
  const ra = add(box(14, 50, 14, c0), 23, 44, { sw: true, dl: -0.65 });

  if (i === 0) {
    add(box(42, 12, 42, ink), -21, -8);
    add(box(36, 44, 14, "#1f5eff"), -18, 46, { z: -20 });
    kid(ra, box(22, 5, 16, "#eaf1ff"), -4, 44, 14);
  }
  if (i === 1) {
    add(box(44, 10, 44, "#1f5eff"), -22, -9);
    add(box(30, 4, 18, "#1f5eff"), -15, -2, { z: 28 });
    kid(ra, box(4, 80, 4, "#9fb4d9"), 5, -32, 10);
    kid(ra, box(30, 18, 2, "#1f5eff"), 9, -32, 10);
  }
  if (i === 2) {
    add(box(60, 6, 60, ink), -30, -13);
    add(box(36, 10, 36, ink), -18, -7);
    add(box(4, 22, 4, "#6b97ff"), 26, -10);
    add(box(30, 7, 2, ink), -15, 15, { z: 21 });
    add(box(8, 26, 2, "#1f5eff"), -4, 46, { z: 14 });
    kid(ra, box(3, 72, 3, "#9fb4d9"), 5, -14, 10);
  }
  return parts;
}
