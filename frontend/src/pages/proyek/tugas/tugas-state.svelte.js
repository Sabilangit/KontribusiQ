// Keadaan tab Tugas. Dipakai komponen Svelte di folder ini dan dialog tugas (DialogTugas, DialogAiTugas).
import { emitUtEvent } from "../../../lib/app.js";

const KUNCI_VIEW = "kontribusiq-tugas-view";
const VIEW_VALID = ["tabel", "kanban", "roadmap"];

function bacaView() {
  try {
    const saved = localStorage.getItem(KUNCI_VIEW);
    return VIEW_VALID.includes(saved) ? saved : "tabel";
  } catch {
    return "tabel";
  }
}

function simpanView(v) {
  try {
    localStorage.setItem(KUNCI_VIEW, v);
  } catch {
    // Abaikan bila localStorage tidak tersedia.
  }
}

// view: "tabel" | "kanban" | "roadmap". menu: id tugas yang menunya terbuka.
// detail: { id, kunci } untuk dialog detail ("progres" | "diskusi" | "riwayat"), atau null.
export const tugasUi = $state({
  view: "tabel",
  filter: "semua",
  query: "",
  menu: null,
  detail: null,
});

let pemicuDetail = null;

// Dipanggil Main.svelte setelah alamat halaman dibaca. Filter awal berasal dari ?filter=.
export function initTugasUi(filterAwal) {
  tugasUi.view = bacaView();
  tugasUi.filter = filterAwal || "semua";
  tugasUi.query = "";
  tugasUi.menu = null;
  tugasUi.detail = null;
  pemicuDetail = null;
}

export function aturTampilan(v) {
  if (!VIEW_VALID.includes(v) || tugasUi.view === v) return;
  tugasUi.view = v;
  simpanView(v);
  if (v === "kanban") {
    emitUtEvent({ kind: "ui", action: "kanban_view" });
  }
}

// Tombol "Detail & Progres" di kanban dan roadmap: pindah ke tabel lalu menggulir ke baris tugas.
export function lihatDiTabel(id) {
  aturTampilan("tabel");
  requestAnimationFrame(() => {
    const row = document.getElementById("task-row-" + id);
    if (row && typeof row.scrollIntoView === "function") {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
}

// Membuka dialog detail. pemicu menerima fokus lagi saat dialog ditutup.
export function bukaDetail(id, kunci, pemicu) {
  pemicuDetail = pemicu || null;
  tugasUi.detail = { id, kunci };
}

// Mengganti tab di dalam dialog detail yang sudah terbuka tanpa menghilangkan pemicu fokus asal.
export function gantiTabDetail(kunci) {
  if (!tugasUi.detail) return;
  tugasUi.detail = { ...tugasUi.detail, kunci };
}

export function tutupDetail() {
  tugasUi.detail = null;
  const pemicu = pemicuDetail;
  pemicuDetail = null;
  if (pemicu && pemicu.isConnected && typeof pemicu.focus === "function") pemicu.focus();
}
