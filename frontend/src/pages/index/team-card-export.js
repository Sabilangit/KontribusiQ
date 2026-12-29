// Generator PNG lokal (Canvas 2D murni, tanpa library eksternal & tanpa upload).

export const CUSTOM_ROLES = [
  {
    id: "lead",
    label: "Ketua / Project Lead",
    short: "Ketua / Lead",
    stock: "#99e4c8",
    deep: "#0d5947",
    accent: "#137a60",
    motto: "Menjaga arah, prioritas, dan pembagian kerja tetap adil.",
  },
  {
    id: "eng",
    label: "Teknis / Riset",
    short: "Teknis / Riset",
    stock: "#adbbff",
    deep: "#1e2f78",
    accent: "#2845b8",
    motto: "Membangun solusi dan memastikan tiap progres punya bukti nyata.",
  },
  {
    id: "visual",
    label: "Visual / Presentasi",
    short: "Visual / Slide",
    stock: "#ffd565",
    deep: "#6e3c09",
    accent: "#a65b0b",
    motto: "Merangkai struktur visual, tipografi, dan cerita tim agar jernih.",
  },
  {
    id: "interaksi",
    label: "Alur / Strategi",
    short: "Alur / Strategi",
    stock: "#ff9779",
    deep: "#732312",
    accent: "#b83a1d",
    motto: "Menyatukan langkah anggota dan menjaga evaluasi tetap objektif.",
  },
];

export function initialsFromName(name) {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "KQ";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = typeof r === "number" ? [r, r, r, r] : r;
  const [tl, tr, br, bl] = rr;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function drawRoleMotif(ctx, roleId, x, y, w, h, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.22;

  if (roleId === "lead") {
    // Grid arah + panah prioritas
    for (let gx = x + 48; gx < x + w; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, y + 32);
      ctx.lineTo(gx, y + h - 32);
      ctx.stroke();
    }
    for (let gy = y + 64; gy < y + h; gy += 64) {
      ctx.beginPath();
      ctx.moveTo(x + 32, gy);
      ctx.lineTo(x + w - 32, gy);
      ctx.stroke();
    }
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.26;
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.54, 156, -Math.PI * 0.8, Math.PI * 0.25);
    ctx.stroke();
  } else if (roleId === "eng") {
    // Garis sirkuit & sudut kode
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 56, y + h * 0.34);
    ctx.lineTo(x + 140, y + h * 0.34);
    ctx.lineTo(x + 172, y + h * 0.42);
    ctx.moveTo(x + w - 56, y + h * 0.7);
    ctx.lineTo(x + w - 150, y + h * 0.7);
    ctx.lineTo(x + w - 186, y + h * 0.62);
    ctx.stroke();
    for (const [cx, cy] of [[x + 172, y + h * 0.42], [x + w - 186, y + h * 0.62], [x + 96, y + h * 0.76]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x + 96, y + h * 0.44);
    ctx.lineTo(x + 58, y + h * 0.54);
    ctx.lineTo(x + 96, y + h * 0.64);
    ctx.moveTo(x + w - 96, y + h * 0.44);
    ctx.lineTo(x + w - 58, y + h * 0.54);
    ctx.lineTo(x + w - 96, y + h * 0.64);
    ctx.stroke();
  } else if (roleId === "visual") {
    // Busur rasio & titik bezier
    ctx.lineWidth = 3.5;
    for (const r of [118, 178, 238]) {
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.54, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x + 48, y + h * 0.72);
    ctx.bezierCurveTo(x + w * 0.3, y + h * 0.28, x + w * 0.7, y + h * 0.78, x + w - 48, y + h * 0.34);
    ctx.stroke();
  } else {
    // Node alur interaksi
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(x + 68, y + h * 0.72);
    ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.24, x + w - 68, y + h * 0.64);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [cx, cy, r] of [[x + 68, y + h * 0.72, 11], [x + w * 0.5, y + h * 0.48, 14], [x + w - 68, y + h * 0.64, 11]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRoleIcon(ctx, roleId, cx, cy, size) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  const s = size / 32;
  ctx.scale(s, s);
  ctx.strokeStyle = "#101e43";
  ctx.lineWidth = 2.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (roleId === "lead") {
    ctx.moveTo(7, 27);
    ctx.lineTo(7, 6);
    ctx.bezierCurveTo(13, 1, 18, 11, 26, 6);
    ctx.lineTo(26, 19);
    ctx.bezierCurveTo(18, 24, 13, 14, 7, 19);
  } else if (roleId === "eng") {
    ctx.moveTo(10, 9);
    ctx.lineTo(3, 16);
    ctx.lineTo(10, 23);
    ctx.moveTo(22, 9);
    ctx.lineTo(29, 16);
    ctx.lineTo(22, 23);
    ctx.moveTo(19, 5);
    ctx.lineTo(13, 27);
  } else if (roleId === "visual") {
    ctx.moveTo(5, 5);
    ctx.lineTo(21, 9);
    ctx.lineTo(24, 20);
    ctx.lineTo(20, 24);
    ctx.lineTo(9, 21);
    ctx.closePath();
    ctx.moveTo(5, 5);
    ctx.lineTo(14, 14);
    ctx.moveTo(19, 25);
    ctx.lineTo(25, 19);
    ctx.lineTo(28, 22);
    ctx.lineTo(22, 28);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, 16, 2.4, 0, Math.PI * 2);
  } else {
    ctx.moveTo(6, 5);
    ctx.lineTo(27, 15);
    ctx.lineTo(18, 18);
    ctx.lineTo(15, 27);
    ctx.closePath();
    ctx.moveTo(19, 6);
    ctx.lineTo(20, 3);
    ctx.moveTo(24, 9);
    ctx.lineTo(27, 7);
    ctx.moveTo(6, 20);
    ctx.lineTo(3, 21);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBrandMark(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 512;
  ctx.scale(s, s);
  roundRectPath(ctx, 0, 0, 512, 512, 120);
  ctx.fillStyle = "#2563eb";
  ctx.fill();

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 40;
  ctx.beginPath();
  ctx.arc(235, 241, 113, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#60e9d6";
  ctx.lineWidth = 40;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(232, 276);
  ctx.lineTo(292, 327);
  ctx.lineTo(408, 189);
  ctx.stroke();
  ctx.restore();
}

export async function exportCustomCardPng({ name, roleId }) {
  const role = CUSTOM_ROLES.find((r) => r.id === roleId) ?? CUSTOM_ROLES[0];
  const displayName = String(name || "Anggota Tim").trim() || "Anggota Tim";
  const initials = initialsFromName(displayName);

  if (document.fonts?.ready) {
    try { await document.fonts.ready; } catch { /* fallback ke font sistem */ }
  }

  const W = 900;
  const H = 1260;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Latar studio Cetak Malam
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.38, 60, W * 0.5, H * 0.5, H * 0.72);
  bg.addColorStop(0, "#243a63");
  bg.addColorStop(1, "#0d1629");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Tali lanyard biru atas + pengait logam
  const strapW = 74;
  const strapX = (W - strapW) / 2;
  const strapGrad = ctx.createLinearGradient(strapX, 0, strapX + strapW, 0);
  strapGrad.addColorStop(0, "#163b92");
  strapGrad.addColorStop(0.5, "#306aff");
  strapGrad.addColorStop(1, "#163b92");
  ctx.fillStyle = strapGrad;
  ctx.fillRect(strapX, 0, strapW, 134);

  const claspGrad = ctx.createLinearGradient(W / 2 - 46, 0, W / 2 + 46, 0);
  claspGrad.addColorStop(0, "#66707d");
  claspGrad.addColorStop(0.25, "#f5f7fb");
  claspGrad.addColorStop(0.55, "#b8c0ce");
  claspGrad.addColorStop(0.85, "#eef1f6");
  claspGrad.addColorStop(1, "#6c7482");
  roundRectPath(ctx, W / 2 - 46, 110, 92, 62, 12);
  ctx.fillStyle = claspGrad;
  ctx.fill();
  ctx.strokeStyle = "#26344c66";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Badan kartu PVC putih
  const cardX = 110;
  const cardY = 160;
  const cardW = 680;
  const cardH = 925;
  ctx.save();
  ctx.shadowColor = "rgba(3, 10, 24, 0.52)";
  ctx.shadowBlur = 54;
  ctx.shadowOffsetY = 26;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.strokeStyle = "#cbd3df";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Area cetak berwarna di dalam kartu
  const pad = 16;
  const pX = cardX + pad;
  const pY = cardY + pad;
  const pW = cardW - pad * 2;
  const pH = Math.round(cardH * 0.71);
  ctx.save();
  roundRectPath(ctx, pX, pY, pW, pH, [30, 30, 10, 10]);
  ctx.clip();

  ctx.fillStyle = role.stock;
  ctx.fillRect(pX, pY, pW, pH);

  // Sorotan diagonal halus
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.beginPath();
  ctx.moveTo(pX, pY);
  ctx.lineTo(pX + pW * 0.58, pY);
  ctx.lineTo(pX + pW * 0.14, pY + pH);
  ctx.lineTo(pX, pY + pH);
  ctx.closePath();
  ctx.fill();

  // Pola halftone titik
  ctx.fillStyle = "rgba(17, 27, 66, 0.11)";
  for (let dy = pY + 12; dy < pY + pH; dy += 16) {
    for (let dx = pX + 12; dx < pX + pW; dx += 16) {
      const fade = ((dx - pX) / pW + (dy - pY) / pH) * 0.5;
      if (fade > 0.25) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Motif cetak geometris sesuai peran
  drawRoleMotif(ctx, role.id, pX, pY, pW, pH, role.deep);

  // Lubang slot lanyard atas
  roundRectPath(ctx, pX + pW * 0.395, pY + 26, pW * 0.21, 24, 12);
  ctx.fillStyle = "#3f4a59";
  ctx.fill();

  // Logo KontribusiQ & nomor cetak 05
  drawBrandMark(ctx, pX + 38, pY + 42, 74);

  ctx.fillStyle = "rgba(255, 255, 255, 0.64)";
  ctx.font = 'italic 900 220px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText("05", pX + pW - 34, pY + 26);

  // Monogram inisial besar di tengah kartu
  ctx.fillStyle = role.deep;
  ctx.font = '800 264px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(initials, pX + pW / 2, pY + pH * 0.58);

  // Label mikro edisi cetak di kiri bawah area cetak
  ctx.fillStyle = role.deep;
  ctx.globalAlpha = 0.72;
  ctx.font = '800 18px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("EDISI CETAK MALAM · #05", pX + 36, pY + pH - 26);
  ctx.restore();

  // Segel foil hologram
  const sealR = 58;
  const sealX = cardX + cardW - 92;
  const sealY = pY + pH - 6;
  ctx.save();
  ctx.shadowColor = "rgba(30, 37, 53, 0.3)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;
  const foil = ctx.createConicGradient(0.4, sealX, sealY);
  foil.addColorStop(0, "#9fd4ed");
  foil.addColorStop(0.18, "#fdf8ce");
  foil.addColorStop(0.36, "#dbbfff");
  foil.addColorStop(0.55, "#aceedd");
  foil.addColorStop(0.74, "#fff8ce");
  foil.addColorStop(0.9, "#b9bafa");
  foil.addColorStop(1, "#9fd4ed");
  ctx.beginPath();
  ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2);
  ctx.fillStyle = foil;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(sealX, sealY, sealR - 4, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.setLineDash([4, 6]);
  ctx.arc(sealX, sealY, sealR - 11, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(20, 27, 74, 0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  drawRoleIcon(ctx, role.id, sealX, sealY, 68);
  ctx.restore();

  // Nama & peran di bagian bawah putih
  const capX = cardX + 42;
  const capY = pY + pH + 56;
  ctx.fillStyle = "#0c1526";
  let nameSize = 54;
  ctx.font = `800 ${nameSize}px "Bricolage Grotesque", system-ui, sans-serif`;
  while (ctx.measureText(displayName).width > cardW - 110 && nameSize > 32) {
    nameSize -= 2;
    ctx.font = `800 ${nameSize}px "Bricolage Grotesque", system-ui, sans-serif`;
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(displayName, capX, capY);

  ctx.fillStyle = "#36435a";
  ctx.font = '600 32px Inter, system-ui, sans-serif';
  ctx.fillText(role.label, capX, capY + nameSize + 18);

  // Cap kaki studio
  ctx.fillStyle = "rgba(255, 242, 213, 0.72)";
  ctx.font = '700 22px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("KONTRIBUSIQ · KARTU TIM CETAK MALAM", W / 2, H - 56);

  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "anggota";

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `kartu-kontribusiq-${slug}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
