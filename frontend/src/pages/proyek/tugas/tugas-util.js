import { getOptionalRuntimeApi } from "../../../lib/runtime-api.js";
// Fungsi murni dan konstanta untuk tab Tugas. Dipakai komponen Svelte di folder ini dan dialog tugas
// (pratinjau "Bantu bagi tugas" dan salinan roadmap WhatsApp).

export const STATUS_TUGAS = {
  belum_dimulai: { label: "Belum dimulai", kelas: "", ikon: null },
  sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
  selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
};

export const STATUS_TAHAP_META = {
  selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
  terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
  sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
  menunggu: { label: "Menunggu prasyarat", kelas: "badge-warning", ikon: "clock" },
  belum_dimulai: { label: "Belum dimulai", kelas: "", ikon: null },
};

export const PETA_GALAT_PROGRES = {
  "Persentase harus bilangan bulat 0 sampai 100.": "persen",
  "Catatan progres wajib diisi.": "catatan",
  "Catatan maksimal 1000 karakter.": "catatan",
  "Tautan bukti harus diawali http:// atau https://.": "bukti_url",
  "Screenshot harus berupa gambar PNG, JPG, atau WEBP.": "screenshot",
  "Ukuran screenshot maksimal 2 MB.": "screenshot",
  "Lampiran bukti harus berupa gambar PNG/JPG/WEBP atau dokumen PDF.": "screenshot",
  "Ukuran screenshot gambar maksimal 2 MB.": "screenshot",
  "Ukuran berkas bukti maksimal 5 MB (gambar maks. 2 MB, PDF maks. 5 MB).": "screenshot",
};

export const MAKS_FILE = 2 * 1024 * 1024;
export const MAKS_FILE_PDF = 5 * 1024 * 1024;

const BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function terlambat(t, hariIni) {
  return Boolean(t.persen < 100 && t.deadline && t.deadline < hariIni);
}

export function inisial(nama) {
  const b = String(nama || "").trim().split(/\s+/).filter(Boolean);
  return ((b[0] || "?").charAt(0) + (b[1] || "").charAt(0)).toUpperCase();
}

// Tanggal tampilan dd/mm/yyyy untuk deadline.
export function formatTanggal(s) {
  if (!s) return "Tanpa deadline";
  const [year, month, day] = s.split("-");
  return `${day}/${month}/${year}`;
}

export function formatWaktu(s) {
  return new Date(s.replace(" ", "T") + "Z").toLocaleString("id-ID");
}

// Label tahap untuk pil tabel dan kartu: "T1 · Nama", "Nama", atau "Tahap 1".
export function labelTahap(t) {
  if (t.urutan_tahap && t.tahap) return `T${t.urutan_tahap} · ${t.tahap}`;
  if (t.tahap) return t.tahap;
  if (t.urutan_tahap) return `Tahap ${t.urutan_tahap}`;
  return "";
}

export function parseIsoMs(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function selisihHariInklusif(mulai, selesai) {
  const a = parseIsoMs(mulai);
  const b = parseIsoMs(selesai);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.round((b - a) / 86400000) + 1;
}

export function formatTanggalPendek(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${BULAN_SINGKAT[m - 1] || m} ${y}`;
}

export function formatRentangTanggal(mulai, selesai, { denganDurasi = false } = {}) {
  const hasStart = typeof mulai === "string" && /^\d{4}-\d{2}-\d{2}$/.test(mulai);
  const hasEnd = typeof selesai === "string" && /^\d{4}-\d{2}-\d{2}$/.test(selesai);
  if (!hasStart && !hasEnd) return "Jadwal belum diatur";
  if (hasStart && !hasEnd) return `Mulai ${formatTanggalPendek(mulai)}`;
  if (!hasStart && hasEnd) return `Deadline ${formatTanggalPendek(selesai)}`;
  const [y1, m1, d1] = mulai.split("-").map(Number);
  const [y2, m2, d2] = selesai.split("-").map(Number);
  let label;
  if (mulai === selesai) {
    label = `${d1} ${BULAN_SINGKAT[m1 - 1]} ${y1}`;
  } else if (y1 === y2 && m1 === m2) {
    label = `${d1}–${d2} ${BULAN_SINGKAT[m1 - 1]} ${y1}`;
  } else if (y1 === y2) {
    label = `${d1} ${BULAN_SINGKAT[m1 - 1]} – ${d2} ${BULAN_SINGKAT[m2 - 1]} ${y1}`;
  } else {
    label = `${d1} ${BULAN_SINGKAT[m1 - 1]} ${y1} – ${d2} ${BULAN_SINGKAT[m2 - 1]} ${y2}`;
  }
  if (!denganDurasi) return label;
  const durasi = selisihHariInklusif(mulai, selesai);
  return durasi ? `${label} (${durasi} hari)` : label;
}

export function parsePrasyaratTeks(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 15))].sort((a, b) => a - b);
  }
  const teks = String(raw || "").trim();
  if (!teks) return [];
  const parts = teks.split(",").map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 1 || n > 15) return null;
    if (!out.includes(n)) out.push(n);
  }
  return out.slice(0, 5).sort((a, b) => a - b);
}

export function rentangTumpangTindih(aStart, aEnd, bStart, bEnd) {
  const s1 = parseIsoMs(aStart || aEnd);
  const e1 = parseIsoMs(aEnd || aStart);
  const s2 = parseIsoMs(bStart || bEnd);
  const e2 = parseIsoMs(bEnd || bStart);
  if (!Number.isFinite(s1) || !Number.isFinite(e1) || !Number.isFinite(s2) || !Number.isFinite(e2)) return false;
  return s1 <= e2 && s2 <= e1;
}

// Mengelompokkan tugas per tahap roadmap dan menghitung rentang, progres, serta keterkaitan tahap.
export function kelompokkanTahapRoadmap(items, { hariIni = null, namaMap = null } = {}) {
  const groups = new Map();
  const unstaged = [];

  for (const item of items || []) {
    const hasOrder = Number.isInteger(Number(item.urutan_tahap)) && Number(item.urutan_tahap) >= 1;
    const order = hasOrder ? Number(item.urutan_tahap) : null;
    const stageName = String(item.tahap || "").trim();
    if (!order && !stageName) {
      unstaged.push(item);
      continue;
    }
    const key = order ? `ord:${order}` : `name:${stageName.toLowerCase()}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        urutan: order,
        nama: stageName || `Tahap ${order}`,
        isUnstaged: false,
        tasks: [],
      });
    }
    const grp = groups.get(key);
    if (stageName && (!grp.nama || grp.nama === `Tahap ${order}`)) {
      grp.nama = stageName;
    }
    grp.tasks.push(item);
  }

  const stages = [...groups.values()].sort((a, b) => {
    const oa = a.urutan ?? 999;
    const ob = b.urutan ?? 999;
    if (oa !== ob) return oa - ob;
    const da = a.tasks[0]?.tanggal_mulai || a.tasks[0]?.deadline || "9999";
    const db = b.tasks[0]?.tanggal_mulai || b.tasks[0]?.deadline || "9999";
    return String(da).localeCompare(String(db)) || a.nama.localeCompare(b.nama, "id");
  });

  if (unstaged.length) {
    stages.push({
      key: "unstaged",
      urutan: null,
      nama: stages.length ? "Tugas Lainnya (Tanpa Tahap)" : "Daftar Tugas Proyek",
      isUnstaged: true,
      tasks: unstaged,
    });
  }

  const stageByOrder = new Map();
  for (const st of stages) {
    st.tasks.sort((a, b) =>
      String(a.tanggal_mulai || a.deadline || "9999").localeCompare(String(b.tanggal_mulai || b.deadline || "9999")) ||
      String(a.deadline || "9999").localeCompare(String(b.deadline || "9999")) ||
      (Number(a.id) || 0) - (Number(b.id) || 0)
    );

    let minStart = null;
    let maxEnd = null;
    const picMap = new Map();
    const depSet = new Set();
    let totalBobot = 0;
    let weightedPersen = 0;
    let adaTerlambat = false;
    let semuaSelesai = st.tasks.length > 0;
    let adaProgres = false;

    for (const t of st.tasks) {
      const sDate = t.tanggal_mulai || t.deadline || null;
      const eDate = t.deadline || t.tanggal_mulai || null;
      if (sDate && (!minStart || sDate < minStart)) minStart = sDate;
      if (eDate && (!maxEnd || eDate > maxEnd)) maxEnd = eDate;

      const pid = Number(t.pic_id);
      const pNama = t.pic_nama || (namaMap && namaMap.get(pid)) || "Anggota";
      if (pid && !picMap.has(pid)) picMap.set(pid, { id: pid, nama: pNama });
      else if (!pid && pNama && !picMap.has(pNama)) picMap.set(pNama, { id: null, nama: pNama });

      const rawDeps = Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : [];
      for (const d of rawDeps) {
        const n = Number(d);
        if (Number.isInteger(n) && n >= 1 && (!st.urutan || n < st.urutan)) depSet.add(n);
      }

      const bobot = Number.isFinite(Number(t.bobot)) ? Math.max(1, Number(t.bobot)) : 1;
      const persen = Math.max(0, Math.min(100, Number(t.persen) || 0));
      totalBobot += bobot;
      weightedPersen += bobot * persen;
      if (persen < 100) semuaSelesai = false;
      if (persen > 0) adaProgres = true;
      if (persen < 100 && t.deadline && hariIni && t.deadline < hariIni) adaTerlambat = true;
    }

    st.mulai = minStart;
    st.selesai = maxEnd;
    st.durasiHari = selisihHariInklusif(minStart, maxEnd);
    st.pics = [...picMap.values()];
    st.prasyarat = [...depSet].sort((a, b) => a - b);
    st.totalBobot = totalBobot;
    st.persen = totalBobot > 0 ? Math.round((weightedPersen / totalBobot) * 10) / 10 : 0;
    st.adaTerlambat = adaTerlambat;
    st.semuaSelesai = semuaSelesai;
    st.adaProgres = adaProgres;
    if (st.urutan) stageByOrder.set(st.urutan, st);
  }

  // Hitung status tahap, kesiapan prasyarat, dan deteksi tahap paralel.
  for (const st of stages) {
    st.prasyaratBelumSelesai = [];
    st.prasyaratTerlambat = [];
    for (const depOrd of st.prasyarat) {
      const depStage = stageByOrder.get(depOrd);
      if (!depStage) continue;
      if (!depStage.semuaSelesai) {
        st.prasyaratBelumSelesai.push({ urutan: depOrd, nama: depStage.nama, persen: depStage.persen });
      }
      if (depStage.adaTerlambat) {
        st.prasyaratTerlambat.push(depOrd);
      }
    }

    if (st.semuaSelesai) st.status = "selesai";
    else if (st.adaTerlambat) st.status = "terlambat";
    else if (st.adaProgres) st.status = "sedang_dikerjakan";
    else if (st.prasyaratBelumSelesai.length) st.status = "menunggu";
    else st.status = "belum_dimulai";

    st.paralelDengan = [];
    if (!st.isUnstaged && st.urutan) {
      for (const other of stages) {
        if (other === st || other.isUnstaged || !other.urutan) continue;
        if (rentangTumpangTindih(st.mulai, st.selesai, other.mulai, other.selesai)) {
          st.paralelDengan.push(other.urutan);
        }
      }
    }
  }

  let minDate = null;
  let maxDate = null;
  for (const st of stages) {
    if (st.mulai && (!minDate || st.mulai < minDate)) minDate = st.mulai;
    if (st.selesai && (!maxDate || st.selesai > maxDate)) maxDate = st.selesai;
  }
  const minMs = parseIsoMs(minDate);
  const maxMs = parseIsoMs(maxDate);
  const totalSpanDays = Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs >= minMs
    ? Math.round((maxMs - minMs) / 86400000) + 1
    : 0;
  const todayMs = parseIsoMs(hariIni);
  let todayRatio = null;
  if (totalSpanDays > 0 && Number.isFinite(todayMs) && todayMs >= minMs && todayMs <= maxMs) {
    const dayIdx = (todayMs - minMs) / 86400000;
    todayRatio = Math.max(0, Math.min(100, ((dayIdx + 0.5) / totalSpanDays) * 100));
  }

  return { stages, minDate, maxDate, totalSpanDays, todayRatio };
}

// Memecah deskripsi tugas menjadi panduan kerja: langkah, target selesai, dan saran bukti.
export function parsePanduanTugas(raw) {
  const teks = String(raw || "").trim();
  if (!teks) return { structured: false, intro: [], langkah: [], targetSelesai: "", saranBukti: "" };
  const baris = teks.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const intro = [];
  const langkah = [];
  let targetSelesai = "";
  let saranBukti = "";
  let dalamLangkah = false;

  for (const line of baris) {
    if (/^langkah\s+kerja\s*:?$/i.test(line)) {
      dalamLangkah = true;
      continue;
    }
    const mTarget = line.match(/^target\s+selesai\s*:\s*(.+)$/i);
    if (mTarget) {
      targetSelesai = mTarget[1].trim();
      dalamLangkah = false;
      continue;
    }
    const mBukti = line.match(/^(?:bukti\s+disarankan|saran\s+bukti)\s*:\s*(.+)$/i);
    if (mBukti) {
      saranBukti = mBukti[1].trim();
      dalamLangkah = false;
      continue;
    }
    const mNomor = line.match(/^\d+[.)]\s+(.+)$/);
    if (mNomor) {
      langkah.push(mNomor[1].trim());
      dalamLangkah = true;
      continue;
    }
    const mBullet = line.match(/^[-•*]\s+(.+)$/);
    if (mBullet && dalamLangkah) {
      langkah.push(mBullet[1].trim());
      continue;
    }
    if (!langkah.length && !targetSelesai && !saranBukti) {
      intro.push(line);
    } else if (dalamLangkah) {
      langkah.push(line);
    } else {
      intro.push(line);
    }
  }

  const structured = langkah.length > 0 || Boolean(targetSelesai) || Boolean(saranBukti);
  return { structured, intro, langkah, targetSelesai, saranBukti };
}

export function ringkasDeskripsiTugas(raw) {
  const parsed = parsePanduanTugas(raw);
  if (!parsed.structured) return String(raw || "");
  if (parsed.langkah.length && parsed.targetSelesai) {
    return `${parsed.langkah.length} langkah · Target: ${parsed.targetSelesai}`;
  }
  if (parsed.langkah.length) {
    return `${parsed.langkah.length} langkah · ${parsed.langkah[0]}`;
  }
  if (parsed.targetSelesai) return `Target: ${parsed.targetSelesai}`;
  if (parsed.saranBukti) return `Bukti: ${parsed.saranBukti}`;
  return String(raw || "");
}

export function rapikanTautan(raw) {
  const ui = getOptionalRuntimeApi("UI");
  if (typeof ui?.normalisasiTautan === "function") {
    return ui.normalisasiTautan(raw);
  }
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s) || /^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]{2,})+(?:[/:?#]\S*)?$/i.test(s)) {
    return "https://" + s;
  }
  return s;
}

// Label dan judul kartu tautan bukti. Data dari server (serverMeta) diutamakan.
export function analisisTautanBukti(rawUrl, serverMeta) {
  if (serverMeta && typeof serverMeta === "object" && serverMeta.label) return serverMeta;
  if (typeof rawUrl !== "string" || !/^https?:\/\//i.test(rawUrl.trim())) return null;
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const parts = u.pathname.split("/").filter(Boolean);
    if (host === "github.com") {
      if (parts[2] === "pull" && parts[3]) return { provider: "github", label: "GitHub PR", title: `${parts[0]}/${parts[1]} #${parts[3]}`, host };
      if (parts[2] === "commit" && parts[3]) return { provider: "github", label: "GitHub Commit", title: `${parts[0]}/${parts[1]} @ ${parts[3].slice(0, 7)}`, host };
      if (parts.length >= 2) return { provider: "github", label: "GitHub Repo", title: `${parts[0]}/${parts[1]}`, host };
    }
    if (host === "figma.com") return { provider: "figma", label: "Figma", title: "Berkas Desain Figma", host };
    if (host === "docs.google.com") return { provider: "gdocs", label: "Google Docs", title: "Dokumen Google", host };
    if (host === "drive.google.com") return { provider: "gdrive", label: "Google Drive", title: "Berkas Google Drive", host };
    if (host === "notion.so" || host.endsWith(".notion.site")) return { provider: "notion", label: "Notion", title: "Halaman Notion", host };
    if (host === "canva.com") return { provider: "canva", label: "Canva", title: "Desain Canva", host };
    if (host === "youtube.com" || host === "youtu.be") return { provider: "youtube", label: "YouTube", title: "Video Demo YouTube", host };
    return { provider: "web", label: "Tautan Bukti", title: host, host };
  } catch {
    return null;
  }
}

export function formatUkuran(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
