/* Komponen kecil bersama untuk halaman daftar */
window.K = (() => {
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
  };

  const badge = (label, kelas, namaIkon) =>
    el("span", { class: ("badge " + (kelas || "")).trim() }, namaIkon ? UI.ikon(namaIkon) : null, label);

  const tgl = (s) =>
    s
      ? new Date(s + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
      : "Tanpa deadline";

  function progres(persen, nama) {
    const p = Math.max(0, Math.min(100, Number(persen) || 0));
    const fill = el("span", { class: "progress-fill" + (p >= 100 ? " done" : "") });
    fill.style.width = p + "%";
    return el("div", { class: "progress" },
      el("div", {
        class: "progress-track", role: "progressbar", "aria-label": "Progres " + nama,
        "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(p),
      }, fill),
      el("span", { class: "progress-val" }, p + "%"));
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

  // Status proyek diturunkan dari data yang ada (bukan field baru di server).
  function statusProyek(p) {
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
    const tone = window.UI && typeof UI.avatarTone === "function" ? UI.avatarTone(nama) : "";
    const span = el("span", { class: ("avatar " + tone).trim(), "aria-hidden": "true" });
    if (typeof avatarUrl === "string" && avatarUrl.startsWith("/") && !avatarUrl.startsWith("//")) {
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

  return { LABEL_PERAN, STATUS_TUGAS, JENIS_NOTIF, badge, tgl, progres, skeleton, kosong, alertGalat, statusProyek, terlambatSaya, pill, avatar };
})();