/* Komponen UI kecil bersama halaman aplikasi */
import { el } from "./app.js";
import { getRuntimeApi, registerRuntimeApi } from "./runtime-api.js";

const komponen = (() => {
  const UI = getRuntimeApi("UI");
  const LABEL_PERAN = { ketua: "Ketua", anggota: "Anggota" };
  const STATUS_TUGAS = {
    belum_dimulai: { label: "Belum dimulai", kelas: "", ikon: null },
    sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
    selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
  };
  const JENIS_NOTIF = {
    terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
    segera: { label: "Segera", kelas: "badge-warning", ikon: "clock" },
    tanpa_pembaruan: { label: "Perlu update", kelas: "", ikon: "info" },
    tugas_baru: { label: "Tugas baru", kelas: "badge-primary", ikon: "clipboard-list" },
    komentar: { label: "Komentar", kelas: "badge-info", ikon: "message-square" },
    anggota_baru: { label: "Anggota baru", kelas: "badge-success", ikon: "users" },
    proyek_arsip: { label: "Arsip proyek", kelas: "badge-warning", ikon: "folder" },
    tinjauan_dosen: { label: "Tinjauan dosen", kelas: "badge-primary", ikon: "check-circle" },
  };
  const STATUS_TINJAUAN = {
    belum_ditinjau: { label: "Belum ditinjau", kelas: "", ikon: "clock" },
    perlu_revisi: { label: "Perlu revisi", kelas: "badge-warning", ikon: "alert-triangle" },
    disetujui: { label: "Disetujui dosen", kelas: "badge-success", ikon: "check-circle" },
  };

  const badge = (label, kelas, namaIkon) =>
    el("span", { class: ("badge " + (kelas || "")).trim() }, namaIkon ? UI.ikon(namaIkon) : null, label);

  const tgl = (s) =>
    s
      ? new Date(s + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
      : "Tanpa deadline";

  function progres(persen, nama, satuan = "%") {
    const p = Math.max(0, Math.min(100, Number(persen) || 0));
    const fill = el("span", { class: "progress-fill" + (p >= 100 ? " done" : "") });
    fill.style.width = p + "%";
    return el("div", { class: "progress" },
      el("div", {
        class: "progress-track", role: "progressbar", "aria-label": "Progres " + nama,
        "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(p),
      }, fill),
      el("span", { class: "progress-val" }, p + satuan));
  }

  function skeleton(jumlah) {
    return el("div", { class: "skeleton-list", "aria-hidden": "true" },
      ...Array.from({ length: jumlah }, () => el("span", { class: "skeleton" })));
  }

  function kosong(namaIkon, teks, aksi) {
    return el("div", { class: "empty" }, UI.ikon(namaIkon), el("p", {}, teks), aksi || null);
  }

  function alertGalat(teks, aksi) {
    const k = el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, teks));
    if (aksi) k.append(aksi);
    return k;
  }

  // Status proyek diturunkan dari data yang ada (arsip diutamakan bila proyek dikunci).
  function statusProyek(p) {
    if (p && p.status === "arsip") return { kunci: "arsip", label: "Diarsipkan", kelas: "badge-warning", ikon: "folder" };
    if (p.jumlah_tugas === 0) return { kunci: "kosong", label: "Belum ada tugas", kelas: "", ikon: null };
    if (p.tugas_terlambat > 0) return { kunci: "telat", label: "Ada keterlambatan", kelas: "badge-warning", ikon: "alert-triangle" };
    if (p.tugas_selesai === p.jumlah_tugas) return { kunci: "selesai", label: "Selesai", kelas: "badge-success", ikon: "check" };
    return { kunci: "berjalan", label: "Berjalan", kelas: "badge-info", ikon: null };
  }

  const terlambatSaya = (t) => t.persen < 100 && t.sisa_hari !== null && t.sisa_hari < 0;

  // Tombol pil untuk filter (aria-pressed menandai yang sedang dipilih).
  function pill(label, aktif) {
    return el("button", { type: "button", class: "pill", "aria-pressed": String(aktif) }, label);
  }

  function avatar(nama, avatarUrl) {
    const bagian = String(nama || "").trim().split(/\s+/).filter(Boolean);
    const inisial = ((bagian[0] || "?").charAt(0) + (bagian[1] || "").charAt(0)).toUpperCase();
    const tone = typeof UI.avatarTone === "function" ? UI.avatarTone(nama) : "";
    const span = el("span", { class: ("avatar " + tone).trim(), "aria-hidden": "true" });
    if (typeof avatarUrl === "string" && avatarUrl.startsWith("/") && !/^\/[\/\\]/.test(avatarUrl)) {
      const img = el("img", { class: "avatar-img", src: avatarUrl, alt: "" });
      img.addEventListener("error", () => {
        span.replaceChildren(document.createTextNode(inisial));
      });
      span.append(img);
    } else {
      span.textContent = inisial;
    }
    return span;
  }

  function escapeIcs(raw) {
    return String(raw || "")
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  function eksporIcs(namaFile, events) {
    if (!Array.isArray(events) || !events.length) return false;
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//KontribusiQ//Deadline Kalender//ID",
      "CALSCALE:GREGORIAN",
    ];
    events.forEach((ev, idx) => {
      if (!ev || !ev.tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(ev.tanggal)) return;
      const ymd = ev.tanggal.replace(/-/g, "");
      const uid = `${ev.uid || `kq-${idx}-${ymd}`}@kontribusiq.local`;
      lines.push("BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${stamp}`);
      if (ev.waktu && /^([01]\d|2[0-3]):[0-5]\d$/.test(ev.waktu)) {
        const [hh, mm] = ev.waktu.split(":").map(Number);
        const startStr = `${ymd}T${String(hh).padStart(2, "0")}${String(mm).padStart(2, "0")}00`;
        const endTotal = Math.min(23 * 60 + 59, hh * 60 + mm + 30);
        const endStr = `${ymd}T${String(Math.floor(endTotal / 60)).padStart(2, "0")}${String(endTotal % 60).padStart(2, "0")}00`;
        lines.push(`DTSTART:${startStr}`, `DTEND:${endStr}`);
      } else {
        const [y, m, d] = ev.tanggal.split("-").map(Number);
        const nextDay = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, "");
        lines.push(`DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${nextDay}`);
      }
      lines.push(`SUMMARY:${escapeIcs(ev.judul)}`);
      if (ev.deskripsi) lines.push(`DESCRIPTION:${escapeIcs(ev.deskripsi)}`);
      lines.push(
        "BEGIN:VALARM",
        "TRIGGER:-PT12H",
        "ACTION:DISPLAY",
        `DESCRIPTION:Pengingat deadline: ${escapeIcs(ev.judul)}`,
        "END:VALARM",
        "END:VEVENT"
      );
    });
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = namaFile || "deadline-kontribusiq.ics";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  }

  return { LABEL_PERAN, STATUS_TUGAS, JENIS_NOTIF, STATUS_TINJAUAN, badge, tgl, progres, skeleton, kosong, alertGalat, statusProyek, terlambatSaya, pill, avatar, eksporIcs };
})();

registerRuntimeApi("K", komponen);
