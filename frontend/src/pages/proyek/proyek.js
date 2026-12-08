// @kq-page-start
export default async function jalankan() {
/* Halaman detail proyek: kerangka, header, tab Tugas, Anggota, dan Pengaturan.
   Tab Penilaian, Kontribusi, dan Aktivitas ada di proyek-laporan.js. */

// Komponen bersama (juga dipakai proyek-laporan.js). Dibuat sebelum await pertama.
window.Proyek = (() => {
  const { badge, progres, skeleton, kosong, alertGalat } = K;
  let tandaiTabsSiap;
  const tabsSiap = new Promise((resolve) => {
    tandaiTabsSiap = resolve;
  });

  function formatWaktu(s) {
    return new Date(s.replace(" ", "T") + "Z").toLocaleString("id-ID");
  }

  function unduh(id) {
    return el("div", { class: "aksi" },
      el("a", { class: "btn btn-secondary btn-sm", href: `/api/projects/${id}/report/pdf` }, UI.ikon("download"), "Unduh PDF"),
      el("a", { class: "btn btn-secondary btn-sm", href: `/api/projects/${id}/report/excel` }, UI.ikon("download"), "Unduh Excel"));
  }

  return {
    tabs: {},
    tabsSiap,
    tandaiTabsSiap: () => tandaiTabsSiap(),
    ctx: null,
    komponen: { badge, progres, skeleton, kosong, alertGalat, formatWaktu, unduh },
  };
})();

(async () => {
  const P = window.Proyek;
  const { badge, progres, skeleton, kosong, alertGalat, formatWaktu } = P.komponen;
  const $ = (i) => document.getElementById(i);
  const statusMuat = $("statusMuat");
  statusMuat.replaceChildren(
    el("p", { class: "panel-sub" }, "Memuat detail proyek..."),
    skeleton(4)
  );

  let user;
  try {
    user = await Topbar.pasang({ aktif: "proyek" });
  } catch (error) {
    statusMuat.replaceChildren(alertGalat("Gagal memuat sesi: " + error.message));
    return;
  }

  const rawId = new URLSearchParams(location.search).get("id");
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : null;
  const params = new URLSearchParams(location.search);
  const action = ["progress", "logs", "resources", "history", "invite", "add-task"].includes(params.get("action"))
    ? params.get("action")
    : "";
  let filterTugas = ["belum_dimulai", "sedang_dikerjakan", "selesai", "terlambat"].includes(params.get("filter"))
    ? params.get("filter")
    : "semua";
  let queryTugas = "";
  let cleanupFilterTugas = null;
  const projHead = $("projHead");
  const tabsWrap = $("tabsWrap");
  const tablist = $("tablist");
  const tabpanels = $("tabpanels");

  const URUTAN = ["tugas", "anggota", "penilaian", "kontribusi", "aktivitas", "pengaturan"];
  const LABEL_TAB = { tugas: "Tugas", anggota: "Anggota", penilaian: "Penilaian", kontribusi: "Kontribusi", aktivitas: "Aktivitas", pengaturan: "Pengaturan" };
  const LABEL_PERAN = { ketua: "Ketua", anggota: "Anggota" };
  const STATUS_TUGAS = {
    belum_dimulai: { label: "Belum dimulai", kelas: "", ikon: null },
    sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
    selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
  };
  const PETA_GALAT_PROYEK = {
    "Nama proyek wajib diisi.": "nama",
    "Nama proyek maksimal 100 karakter.": "nama",
    "Deskripsi proyek maksimal 2000 karakter.": "deskripsi",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
    "Mata kuliah tidak valid.": "course_id",
    "Mata kuliah tidak ditemukan atau tidak aktif.": "course_id",
  };
  const PETA_GALAT_TUGAS = {
    "Judul tugas wajib diisi.": "judul",
    "Judul maksimal 150 karakter.": "judul",
    "PIC harus anggota proyek ini.": "pic_id",
    "PIC harus akun mahasiswa aktif.": "pic_id",
    "PIC tidak dapat diubah karena tugas sudah memiliki catatan progres.": "pic_id",
    "PIC tidak dapat diubah karena tugas sudah selesai.": "pic_id",
    "Bobot harus bilangan bulat 1 sampai 10.": "bobot",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
    "Nama tahap maksimal 60 karakter.": "tahap",
    "Urutan tahap harus bilangan bulat 1 sampai 15.": "urutan_tahap",
    "Tanggal mulai harus berformat YYYY-MM-DD.": "tanggal_mulai",
    "Tanggal mulai tidak boleh melewati deadline.": "tanggal_mulai",
    "Format prasyarat tahap tidak valid.": "prasyarat_tahap",
    "Prasyarat tahap harus berupa nomor tahap 1 sampai 15.": "prasyarat_tahap",
    "Prasyarat tahap harus merujuk tahap sebelumnya.": "prasyarat_tahap",
    "Maksimal 5 prasyarat tahap per tugas.": "prasyarat_tahap",
  };
  const PETA_GALAT_ANGGOTA = {
    "Email anggota wajib diisi.": "email",
    "Tidak ada akun mahasiswa dengan email itu. Minta dia daftar dulu.": "email",
    "Tidak ada akun mahasiswa aktif dengan email itu. Minta dia daftar dulu.": "email",
    "Dia sudah jadi anggota proyek ini.": "email",
  };
  const PETA_GALAT_PROGRES = {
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
  const MAKS_FILE = 2 * 1024 * 1024;
  const MAKS_FILE_PDF = 5 * 1024 * 1024;
  const isArchived = () => Boolean(ctx.project && ctx.project.status === "arsip");

  function rapikanTautan(raw) {
    if (window.UI && typeof UI.normalisasiTautan === "function") {
      return UI.normalisasiTautan(raw);
    }
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^https?:\/\//i.test(s) || /^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]{2,})+(?:[/:?#]\S*)?$/i.test(s)) {
      return "https://" + s;
    }
    return s;
  }

  const openActionMenus = new Set();
  function tutupSemuaActionMenu(kecuali = null) {
    for (const entry of openActionMenus) {
      if (entry.wrap && entry.wrap.isConnected === false) {
        openActionMenus.delete(entry);
        continue;
      }
      if (entry === kecuali) continue;
      entry.pop.hidden = true;
      entry.btn.setAttribute("aria-expanded", "false");
    }
  }
  function pasangActionMenu(wrap, btn, pop) {
    if (!wrap || !btn || !pop) return null;
    const entry = { wrap, btn, pop };
    openActionMenus.add(entry);
    btn.addEventListener("click", (e) => {
      if (e && typeof e.stopPropagation === "function") e.stopPropagation();
      const akanBuka = Boolean(pop.hidden);
      tutupSemuaActionMenu(akanBuka ? entry : null);
      pop.hidden = !akanBuka;
      btn.setAttribute("aria-expanded", String(akanBuka));
      if (akanBuka && typeof btn.getBoundingClientRect === "function" && typeof window.innerHeight === "number") {
        const rect = btn.getBoundingClientRect();
        if (pop.classList) pop.classList.toggle("is-up", window.innerHeight - rect.bottom < 190);
      }
    });
    return entry;
  }
  if (typeof document.addEventListener === "function") {
    document.addEventListener("click", (e) => {
      for (const entry of openActionMenus) {
        if (entry.pop.hidden) continue;
        if (!entry.wrap.contains || !entry.wrap.contains(e.target)) {
          entry.pop.hidden = true;
          entry.btn.setAttribute("aria-expanded", "false");
        }
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      for (const entry of openActionMenus) {
        if (!entry.pop.hidden) {
          entry.pop.hidden = true;
          entry.btn.setAttribute("aria-expanded", "false");
          if (typeof entry.btn.focus === "function") entry.btn.focus();
        }
      }
    });
  }

  function analisisTautanBukti(rawUrl, serverMeta) {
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

  const ctx = {
    id, user,
    project: null, anggota: [], tugas: [],
    hariIni: new Date().toISOString().slice(0, 10),
    muatUtama, tandaiKotor,
  };
  P.ctx = ctx;

  let tabAktif = "tugas";
  let dibangun = false;
  const kotor = new Set(URUTAN);
  const terbuka = new Map(); // id tugas -> Set("progres" | "riwayat")
  const tabBadges = new Map();

  const alertDi = (wadah, teks) => wadah.replaceChildren(alertGalat(teks));
  const terlambat = (t) => t.persen < 100 && t.deadline && t.deadline < ctx.hariIni;

  function inisial(nama) {
    const b = nama.trim().split(/\s+/).filter(Boolean);
    return ((b[0] || "?").charAt(0) + (b[1] || "").charAt(0)).toUpperCase();
  }

  // ---------- Header ----------
  function progresProyek() {
    const total = ctx.tugas.reduce((s, t) => s + t.bobot, 0);
    if (total === 0) return null;
    return Math.round((ctx.tugas.reduce((s, t) => s + t.bobot * t.persen, 0) / total) * 10) / 10;
  }

  // Status proyek diturunkan dari data tugas (bukan field dari server).
  function statusProyek() {
    const n = ctx.tugas.length;
    if (n === 0) return { label: "Belum ada tugas", kelas: "", ikon: null };
    if (ctx.tugas.some(terlambat)) return { label: "Ada keterlambatan", kelas: "badge-warning", ikon: "alert-triangle" };
    if (ctx.tugas.every((t) => t.persen >= 100)) return { label: "Selesai", kelas: "badge-success", ikon: "check" };
    return { label: "Berjalan", kelas: "badge-info", ikon: null };
  }

  function tampilHeader() {
    const p = ctx.project;
    document.title = p.nama + " — KontribusiQ";
    $("crumbNama").textContent = p.nama;
        Topbar.setKonteks(p.nama, p.peran_proyek === "ketua" ? "Ketua pada proyek ini" : p.peran_proyek === "anggota" ? "Anggota" : "Pemantau");
    $("projNama").textContent = p.nama;

    const s = statusProyek();
    const arsip = isArchived();
    const lencana = [
      arsip ? badge("Diarsipkan", "badge-warning", "folder") : badge(s.label, s.kelas, s.ikon),
    ];
    if (p.peran_proyek) lencana.push(badge(LABEL_PERAN[p.peran_proyek], p.peran_proyek === "ketua" ? "badge-primary" : ""));
    $("projBadges").replaceChildren(...lencana);

    const bannerArsip = $("projArchiveBanner");
    if (bannerArsip) bannerArsip.hidden = !arsip;

    const btnEditProyek = $("btnEditProyek");
    if (btnEditProyek) {
      btnEditProyek.hidden = arsip || !(user.role === "mahasiswa" && p.peran_proyek === "ketua");
    }

    const btnArsipProyek = $("btnArsipProyek");
    const bolehArsip = (user.role === "mahasiswa" && p.peran_proyek === "ketua") || user.role === "admin";
    if (btnArsipProyek) {
      btnArsipProyek.hidden = !bolehArsip;
      const labelArsip = $("labelArsipProyek");
      const teksArsip = arsip ? "Buka kembali arsip" : "Arsipkan proyek";
      if (labelArsip) labelArsip.textContent = teksArsip;
      else btnArsipProyek.textContent = teksArsip;
    }

    const btnKeluarProyek = $("btnKeluarProyek");
    const bolehKeluar = !arsip && user.role === "mahasiswa" && p.peran_proyek === "anggota";
    if (btnKeluarProyek) {
      btnKeluarProyek.hidden = !bolehKeluar;
    }

    const btnEksporIcsProyek = $("btnEksporIcsProyek");
    const adaDeadline = Boolean(p.deadline) || ctx.tugas.some((t) => Boolean(t.deadline));
    if (btnEksporIcsProyek) {
      btnEksporIcsProyek.hidden = !adaDeadline;
    }

    const projOverflowWrap = $("projOverflowWrap");
    const projOverflowMenu = $("projOverflowMenu");
    const btnProjOverflow = $("btnProjOverflow");
    if (projOverflowWrap) {
      projOverflowWrap.hidden = !(bolehArsip || bolehKeluar || adaDeadline);
    }
    if (projOverflowMenu) projOverflowMenu.hidden = true;
    if (btnProjOverflow) btnProjOverflow.setAttribute("aria-expanded", "false");

    const desk = $("projDeskripsi");
    desk.textContent = p.deskripsi || "";
    desk.hidden = !p.deskripsi;

    const selesai = ctx.tugas.filter((t) => t.persen >= 100).length;
    const meta = (namaIkon, teks) => el("li", {}, UI.ikon(namaIkon), teks);
    const labelMatkul = [p.course_kode, p.course_nama].filter(Boolean).join(" · ");
    const metaItems = [];
    if (labelMatkul) metaItems.push(meta("book-open", labelMatkul));
    metaItems.push(
      meta("clock", "Deadline: " + formatTanggal(p.deadline)),
      meta("users", ctx.anggota.length + " anggota"),
      meta("file-text", `${ctx.tugas.length} tugas, ${selesai} selesai`)
    );
    $("projMeta").replaceChildren(...metaItems);

    const pp = progresProyek();
    $("projProgres").replaceChildren(
      el("p", { class: "proj-progress-label" }, "Progres proyek"),
      pp === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(pp, p.nama));

    perbaruiJumlahTab();
    projHead.hidden = false;
  }

  // ---------- Tab Tugas ----------
  function formatUkuran(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function formProgres(t) {
    const fid = "fp-" + t.id;
    const kolom = (nama, label, kontrol, ...tambahan) =>
      el("div", { class: "field" },
        el("label", { class: "field-label", for: fid + "-" + nama }, label),
        kontrol, ...tambahan.filter(Boolean));

    const persen = el("input", { class: "input", id: fid + "-persen", name: "persen", type: "number", inputmode: "numeric" });
    persen.value = String(Number(t.persen) || 0);
    const slider = el("input", {
      class: "progres-slider", type: "range", min: "0", max: "100", step: "5",
      value: persen.value, "aria-label": "Geser persentase selesai",
    });
    const presetBtns = [25, 50, 75, 100].map((val) => {
      const b = el("button", { type: "button", class: "progres-preset" }, `${val}%`);
      b.addEventListener("click", () => {
        persen.value = String(val);
        slider.value = String(val);
        sinkronPreset();
      });
      return [val, b];
    });
    function sinkronPreset() {
      const cur = Number(persen.value);
      presetBtns.forEach(([val, b]) => b.setAttribute("aria-pressed", String(cur === val)));
    }
    slider.addEventListener("input", () => {
      persen.value = slider.value;
      sinkronPreset();
    });
    persen.addEventListener("input", () => {
      const n = Number(persen.value);
      if (Number.isFinite(n)) slider.value = String(Math.max(0, Math.min(100, n)));
      sinkronPreset();
    });
    sinkronPreset();
    const quickPersen = el("div", { class: "progres-quick" },
      slider,
      el("div", { class: "progres-presets" }, ...presetBtns.map(([, b]) => b)));

    const catatan = el("textarea", { class: "input", id: fid + "-catatan", name: "catatan", rows: "3", maxlength: "1000" });
    const bukti = el("input", { class: "input", id: fid + "-bukti", name: "bukti_url", type: "url", placeholder: "https://... atau github.com/..." });
    bukti.addEventListener("blur", () => {
      const rapi = rapikanTautan(bukti.value);
      if (rapi !== bukti.value) bukti.value = rapi;
    });
    const gambar = el("input", {
      class: "input", id: fid + "-gambar", name: "screenshot", type: "file",
      accept: "image/png,image/jpeg,image/webp,application/pdf", "aria-describedby": fid + "-hint",
    });
    const dropzone = el("div", { class: "shot-dropzone" },
      gambar,
      el("span", { class: "shot-drop-hint" }, "Tarik gambar/PDF ke sini atau tekan Ctrl+V untuk tempel screenshot langsung."));
    const previewThumb = el("img", { class: "file-preview-thumb", alt: "Pratinjau screenshot" });
    const previewPdfBadge = el("span", { class: "file-preview-pdf", hidden: "" }, UI.ikon("file-text"), "PDF");
    const previewNama = el("strong", {});
    const previewUkuran = el("span", {});
    const hapusGambar = el("button", { class: "btn btn-quiet btn-sm", type: "button" }, "Hapus");
    const previewBox = el("div", { class: "file-preview", hidden: "" },
      previewThumb,
      previewPdfBadge,
      el("div", { class: "file-preview-meta" }, previewNama, previewUkuran),
      hapusGambar);
    const hint = el("p", { class: "field-hint", id: fid + "-hint" }, "PNG, JPG, WEBP (maks. 2 MB) atau dokumen PDF (maks. 5 MB).");
    const kirim = el("button", { class: "btn btn-primary btn-sm", type: "submit" }, "Kirim progres");
    const pesan = el("div", { role: "alert" });

    const form = el("form", { class: "form-progres", id: fid, novalidate: "" },
      pesan,
      kolom("persen", "Persentase selesai (0 sampai 100)", persen, quickPersen),
      kolom("catatan", "Catatan progres", catatan),
      kolom("bukti", "Tautan bukti (opsional)", bukti),
      kolom("gambar", "Screenshot atau Dokumen PDF (opsional)", dropzone, previewBox, hint),
      kirim);

    function pasangBerkasKeInput(file) {
      if (!file || typeof DataTransfer !== "function") return;
      const dt = new DataTransfer();
      dt.items.add(file);
      gambar.files = dt.files;
      gambar.dispatchEvent(new Event("change"));
    }

    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("is-dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("is-dragover");
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) pasangBerkasKeInput(file);
    });
    form.addEventListener("paste", (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.kind === "file" && item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            pasangBerkasKeInput(file);
            UI.toast("Screenshot dari clipboard berhasil ditempel.", "info");
            break;
          }
        }
      }
    });

    const isPdfFile = (f) => Boolean(f && (f.type === "application/pdf" || /\.pdf$/i.test(f.name || "")));
    const isImgFile = (f) => Boolean(f && ["image/png", "image/jpeg", "image/webp"].includes(f.type));

    gambar.addEventListener("change", () => {
      UI.bersihkanGalat(form, "screenshot");
      const berkas = gambar.files[0];
      if (!berkas) {
        previewBox.hidden = true;
        previewThumb.hidden = true;
        previewPdfBadge.hidden = true;
        previewThumb.removeAttribute("src");
        return;
      }
      previewNama.textContent = berkas.name;
      previewUkuran.textContent = formatUkuran(berkas.size);
      previewBox.hidden = false;
      const pdf = isPdfFile(berkas);
      const imgOk = isImgFile(berkas);
      if (!pdf && !imgOk) {
        previewThumb.hidden = true;
        previewPdfBadge.hidden = true;
        previewThumb.removeAttribute("src");
        UI.tampilGalat(form, { screenshot: "Lampiran bukti harus berupa gambar PNG/JPG/WEBP atau dokumen PDF." }, { fokus: false });
        return;
      }
      if (pdf && berkas.size > MAKS_FILE_PDF) {
        previewThumb.hidden = true;
        previewPdfBadge.hidden = true;
        previewThumb.removeAttribute("src");
        UI.tampilGalat(form, { screenshot: "Ukuran berkas bukti maksimal 5 MB (gambar maks. 2 MB, PDF maks. 5 MB)." }, { fokus: false });
        return;
      }
      if (!pdf && berkas.size > MAKS_FILE) {
        previewThumb.hidden = true;
        previewPdfBadge.hidden = true;
        previewThumb.removeAttribute("src");
        UI.tampilGalat(form, { screenshot: "Ukuran screenshot gambar maksimal 2 MB." }, { fokus: false });
        return;
      }
      if (pdf) {
        previewThumb.hidden = true;
        previewThumb.removeAttribute("src");
        previewPdfBadge.hidden = false;
        return;
      }
      previewPdfBadge.hidden = true;
      previewThumb.hidden = true;
      const reader = new FileReader();
      reader.onload = () => {
        if (gambar.files[0] !== berkas) return;
        previewThumb.src = String(reader.result || "");
        previewThumb.hidden = false;
      };
      reader.readAsDataURL(berkas);
    });

    hapusGambar.addEventListener("click", () => {
      gambar.value = "";
      previewBox.hidden = true;
      previewThumb.hidden = true;
      previewPdfBadge.hidden = true;
      previewThumb.removeAttribute("src");
      UI.bersihkanGalat(form, "screenshot");
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.bersihkanGalat(form);
      pesan.replaceChildren();

      const galat = {};
      const angka = Number(persen.value);
      if (persen.value.trim() === "" || !Number.isInteger(angka) || angka < 0 || angka > 100) {
        galat.persen = "Persentase harus bilangan bulat 0 sampai 100.";
      }
      if (!catatan.value.trim()) galat.catatan = "Catatan progres wajib diisi.";
      const tautan = rapikanTautan(bukti.value);
      bukti.value = tautan;
      if (tautan && !/^https?:\/\/\S+$/i.test(tautan)) {
        galat.bukti_url = "Tautan bukti harus diawali http:// atau https://.";
      }
      const berkas = gambar.files[0];
      if (berkas) {
        const pdf = isPdfFile(berkas);
        const imgOk = isImgFile(berkas);
        if (!pdf && !imgOk) {
          galat.screenshot = "Lampiran bukti harus berupa gambar PNG/JPG/WEBP atau dokumen PDF.";
        } else if (pdf && berkas.size > MAKS_FILE_PDF) {
          galat.screenshot = "Ukuran berkas bukti maksimal 5 MB (gambar maks. 2 MB, PDF maks. 5 MB).";
        } else if (!pdf && berkas.size > MAKS_FILE) {
          galat.screenshot = "Ukuran screenshot gambar maksimal 2 MB.";
        }
      }
      if (Object.keys(galat).length) {
        UI.tampilGalat(form, galat);
        return;
      }

      const fd = new FormData();
      fd.append("persen", persen.value);
      fd.append("catatan", catatan.value);
      fd.append("bukti_url", tautan);
      if (berkas) fd.append("screenshot", berkas);

      UI.sibuk(kirim, true);
      try {
        const res = await fetch(`/api/projects/${id}/tasks/${t.id}/progress`, {
          method: "POST",
          headers: { "X-Requested-With": "fetch" },
          body: fd,
        });
        if (res.status === 401) {
          location.href = "/masuk.html?lanjut=1";
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
        if (angka === 100 && t.persen < 100 && typeof UI.selebrasi === "function") {
          UI.selebrasi("Selamat! Tugas selesai 100%.");
        } else {
          UI.toast("Progres berhasil dikirim.", "success");
        }
        await muatUtama();
      } catch (err) {
        const k = PETA_GALAT_PROGRES[err.message];
        if (k) UI.tampilGalat(form, { [k]: err.message });
        else alertDi(pesan, err.message);
        UI.sibuk(kirim, false);
      }
    });
    return form;
  }

  let lightboxDlg = null;
  let lightboxImg = null;
  let lightboxCap = null;
  let lightboxOpenLink = null;

  function bukaLightbox(url, caption) {
    if (typeof document.createElement !== "function") return;
    if (!lightboxDlg) {
      lightboxImg = el("img", { class: "lightbox-img", alt: "Pratinjau bukti screenshot penuh" });
      lightboxCap = el("span", { class: "lightbox-cap" });
      lightboxOpenLink = el("a", { class: "btn btn-secondary btn-sm", target: "_blank", rel: "noopener noreferrer" }, "Buka tab baru");
      const btnTutup = el("button", { type: "button", class: "icon-btn", "aria-label": "Tutup pratinjau" }, UI.ikon("x"));
      lightboxDlg = el("dialog", { class: "lightbox-dialog", "aria-label": "Pratinjau screenshot bukti" },
        el("div", { class: "lightbox-head" }, lightboxCap, el("div", { class: "lightbox-acts" }, lightboxOpenLink, btnTutup)),
        el("div", { class: "lightbox-stage" }, lightboxImg));
      btnTutup.addEventListener("click", () => lightboxDlg.close());
      lightboxDlg.addEventListener("click", (e) => {
        if (e.target === lightboxDlg) lightboxDlg.close();
      });
      document.body.append(lightboxDlg);
    }
    lightboxImg.src = url;
    lightboxCap.textContent = caption || "Bukti screenshot";
    lightboxOpenLink.href = url;
    if (typeof lightboxDlg.showModal === "function" && !lightboxDlg.open) {
      lightboxDlg.showModal();
    }
  }

  function kartuTautanBukti(rawUrl, serverMeta) {
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return null;
    const meta = analisisTautanBukti(rawUrl, serverMeta);
    const label = (meta && meta.label) || "Tautan Bukti";
    const judul = (meta && meta.title) || rawUrl;
    const provider = (meta && meta.provider) || "web";
    const ikon = provider === "github" || provider === "gitlab"
      ? "git-branch"
      : provider === "figma" || provider === "canva"
        ? "layers"
        : "file-text";
    return el("a", {
      class: `proof-link-card is-${provider}`,
      href: rawUrl,
      target: "_blank",
      rel: "noopener noreferrer",
    },
      el("span", { class: "proof-link-icon", "aria-hidden": "true" }, UI.ikon(ikon)),
      el("span", { class: "proof-link-body" },
        el("span", { class: "proof-link-meta" },
          el("span", { class: "proof-link-provider" }, label),
          meta && meta.host ? el("span", { class: "proof-link-host" }, meta.host) : null),
        el("strong", { class: "proof-link-title" }, judul)),
      UI.ikon("arrow-right"));
  }

  function barisLog(l, taskId) {
    const urlGambar = `/api/projects/${id}/tasks/${taskId}/progress/${l.id}/file`;
    let blokShot = null;
    const isPdf = l.bukti_jenis === "pdf" || l.bukti_format === "pdf";
    if (Number(l.ada_screenshot) === 1 || l.ada_screenshot === true) {
      if (isPdf) {
        blokShot = el("a", {
          class: "proof-doc-card",
          href: urlGambar,
          target: "_blank",
          rel: "noopener noreferrer",
        },
          el("span", { class: "proof-doc-icon", "aria-hidden": "true" }, UI.ikon("file-text")),
          el("span", { class: "proof-doc-body" },
            el("strong", {}, l.bukti_nama || "Dokumen bukti.pdf"),
            el("small", {}, "Lampiran PDF · Klik untuk membuka atau mengunduh")),
          el("span", { class: "btn btn-secondary btn-sm" }, UI.ikon("download"), "Buka PDF"));
      } else {
        const img = el("img", { class: "shot shot-zoomable", src: urlGambar, alt: "Screenshot bukti progres", loading: "lazy", title: "Klik untuk perbesar" });
        const link = el("a", { href: urlGambar, target: "_blank", rel: "noopener noreferrer" }, img);
        link.addEventListener("click", (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          if (typeof HTMLDialogElement === "undefined") return;
          e.preventDefault();
          bukaLightbox(urlGambar, `${l.pengirim} · ${l.persen}%`);
        });
        img.addEventListener("error", () => {
          link.replaceWith(el("p", { class: "shot-err" }, "Gambar bukti tidak dapat dimuat."));
        });
        blokShot = link;
      }
    }
    return el("div", { class: "log-baris" },
      el("div", { class: "log-atas" }, el("strong", {}, l.pengirim), badge(l.persen + "%")),
      el("p", {}, l.catatan),
      kartuTautanBukti(l.bukti_url, l.bukti_meta),
      blokShot,
      el("small", {}, formatWaktu(l.created_at)));
  }

  function barisRiwayat(r) {
    const teks = r.field === "dibuat"
      ? `${r.diubah_oleh} membuat tugas: ${r.nilai_baru}`
      : `${r.diubah_oleh} mengubah ${r.field} dari "${r.nilai_lama || "(kosong)"}" menjadi "${r.nilai_baru || "(kosong)"}"`;
    return el("p", { class: "riwayat-baris" }, teks, el("small", {}, formatWaktu(r.waktu)));
  }

  function parsePanduanTugas(raw) {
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

  function ringkasDeskripsiTugas(raw) {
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

  function kartuPanduanTugas(raw) {
    const parsed = parsePanduanTugas(raw);
    if (!parsed.structured) return null;

    const head = el("div", { class: "task-guide-head" },
      el("span", { class: "task-guide-title" }, UI.ikon("clipboard-list"), el("strong", {}, "Panduan kerja")),
      parsed.langkah.length
        ? el("span", { class: "task-guide-count" }, `${parsed.langkah.length} langkah`)
        : null);

    const introEl = parsed.intro.length
      ? el("p", { class: "task-guide-intro" }, parsed.intro.join(" "))
      : null;

    const stepsEl = parsed.langkah.length
      ? el("ol", { class: "task-guide-steps" }, ...parsed.langkah.map((step) => el("li", {}, step)))
      : null;

    const metaItems = [];
    if (parsed.targetSelesai) {
      metaItems.push(el("div", { class: "task-guide-chip is-target" },
        UI.ikon("check-circle"),
        el("div", { class: "task-guide-chip-body" },
          el("strong", {}, "Target selesai"),
          el("span", {}, parsed.targetSelesai))));
    }
    if (parsed.saranBukti) {
      metaItems.push(el("div", { class: "task-guide-chip is-bukti" },
        UI.ikon("file-text"),
        el("div", { class: "task-guide-chip-body" },
          el("strong", {}, "Bukti disarankan"),
          el("span", {}, parsed.saranBukti))));
    }
    const metaEl = metaItems.length ? el("div", { class: "task-guide-meta" }, ...metaItems) : null;

    return el("div", { class: "task-guide-card", role: "region", "aria-label": "Panduan kerja tugas" },
      head, introEl, stepsEl, metaEl);
  }

  function blokSubtasksTugas(t) {
    const items = Array.isArray(t.subtasks) ? t.subtasks : [];
    if (!items.length) return null;
    const arsip = isArchived();
    const bolehCentang =
      !arsip &&
      user.role === "mahasiswa" &&
      (ctx.project.peran_proyek === "ketua" || user.id === t.pic_id);
    const countLabel = el("span", { class: "task-guide-count tnum" });
    const perbaruiHitungan = () => {
      const doneNow = items.filter((x) => x && x.selesai).length;
      countLabel.textContent = `${doneNow}/${items.length} selesai`;
      const pillEl = document.getElementById("subtask-pill-" + t.id);
      if (pillEl) pillEl.textContent = `Checklist ${doneNow}/${items.length}`;
    };
    perbaruiHitungan();
    const busySub = new Set();

    const list = el("ul", { class: "task-subtask-list" },
      ...items.map((st) => {
        const cb = el("input", {
          type: "checkbox",
          class: "task-subtask-cb",
          ...(st.selesai ? { checked: "" } : {}),
          ...(!bolehCentang ? { disabled: "" } : {}),
          "aria-label": `Subtask: ${st.teks}`,
        });
        const teksSpan = el("span", { class: "task-subtask-text" + (st.selesai ? " is-done" : "") }, st.teks);
        if (bolehCentang) {
          cb.addEventListener("change", async () => {
            if (busySub.has(st.id)) {
              cb.checked = Boolean(st.selesai);
              return;
            }
            const prevVal = Boolean(st.selesai);
            const nextVal = Boolean(cb.checked);
            busySub.add(st.id);
            st.selesai = nextVal;
            teksSpan.classList.toggle("is-done", nextVal);
            perbaruiHitungan();
            if (nextVal && typeof UI.picuAnimasi === "function") {
              UI.picuAnimasi(cb, "is-pop", 260);
            }
            try {
              const res = await api(`/api/projects/${id}/tasks/${t.id}/subtasks`, {
                method: "PATCH",
                body: { subtask_id: st.id, selesai: nextVal },
              });
              const srvItem = res.tugas && Array.isArray(res.tugas.subtasks)
                ? res.tugas.subtasks.find((x) => x && String(x.id) === String(st.id))
                : null;
              if (srvItem) {
                st.selesai = Boolean(srvItem.selesai);
                cb.checked = st.selesai;
                teksSpan.classList.toggle("is-done", st.selesai);
                perbaruiHitungan();
              }
            } catch (err) {
              cb.checked = prevVal;
              st.selesai = prevVal;
              teksSpan.classList.toggle("is-done", prevVal);
              perbaruiHitungan();
              UI.toast(err.message || "Gagal memperbarui subtask.", "error");
            } finally {
              busySub.delete(st.id);
            }
          });
        }
        return el("li", { class: "task-subtask-item" }, el("label", { class: "task-subtask-label" }, cb, teksSpan));
      }));

    return el("div", { class: "task-subtask-card", role: "region", "aria-label": "Checklist subtask tugas" },
      el("div", { class: "task-guide-head" },
        el("span", { class: "task-guide-title" }, UI.ikon("check-square"), el("strong", {}, "Checklist subtask")),
        countLabel),
      list);
  }

  function barisTugas(t) {
    const arsip = isArchived();
    const ketua = ctx.project.peran_proyek === "ketua" && !arsip;
    const s = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
    const late = terlambat(t);
    const set = terbuka.get(t.id) || new Set();

    const isiProgres = el("div", {});
    const isiRiwayat = el("div", {});
    const isiDiskusi = el("div", {});
    const panduanCard = kartuPanduanTugas(t.deskripsi);
    const subtaskCard = blokSubtasksTugas(t);
    const secProgres = el("section", { id: "dp-" + t.id, hidden: "" }, el("h3", {}, "Log progres"), isiProgres);
    const secDiskusi = el("section", { id: "dd-" + t.id, hidden: "" }, el("h3", {}, "Diskusi tugas"), isiDiskusi);
    const secRiwayat = el("section", { id: "dr-" + t.id, hidden: "" }, el("h3", {}, "Riwayat perubahan tugas"), isiRiwayat);

    async function muatProgres() {
      isiProgres.replaceChildren(skeleton(3));
      try {
        const { progres: logs } = await api(`/api/projects/${id}/tasks/${t.id}/progress`);
        const bagian = [];
        if (!arsip && action !== "resources" && user.role === "mahasiswa" && user.id === t.pic_id) {
          bagian.push(formProgres(t));
        }
        bagian.push(logs.length
          ? el("div", {}, ...logs.map((l) => barisLog(l, t.id)))
          : kosong("clock", "Belum ada log progres."));
        isiProgres.replaceChildren(...bagian);
      } catch (e) {
        isiProgres.replaceChildren(alertGalat(e.message));
      }
    }

    async function muatRiwayat() {
      isiRiwayat.replaceChildren(skeleton(3));
      try {
        const { riwayat } = await api(`/api/projects/${id}/tasks/${t.id}/history`);
        isiRiwayat.replaceChildren(
          ...(riwayat.length
            ? riwayat.map(barisRiwayat)
            : [kosong("history", "Belum ada riwayat perubahan tugas.")])
        );
      } catch (e) {
        isiRiwayat.replaceChildren(alertGalat(e.message));
      }
    }

    function buatAvatarKecil(nama, avatarUrl) {
      const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(nama) : "";
      const av = el("span", { class: ("avatar " + avTone).trim(), "aria-hidden": "true" });
      if (typeof avatarUrl === "string" && avatarUrl.startsWith("/") && !avatarUrl.startsWith("//")) {
        const img = el("img", { class: "avatar-img", src: avatarUrl, alt: "" });
        img.addEventListener("error", () => {
          av.replaceChildren(document.createTextNode(inisial(nama)));
        });
        av.append(img);
      } else {
        av.textContent = inisial(nama);
      }
      return av;
    }

    async function muatDiskusi() {
      isiDiskusi.replaceChildren(skeleton(2));
      try {
        const { komentar } = await api(`/api/projects/${id}/tasks/${t.id}/comments`);
        const bagian = [];
        if (komentar.length) {
          bagian.push(
            el("div", { class: "comment-list" },
              ...komentar.map((c) => {
                let btnHapus = null;
                if (!arsip && (c.author_id === user.id || user.role === "admin")) {
                  btnHapus = el("button", {
                    type: "button",
                    class: "btn btn-quiet btn-danger btn-sm",
                    "aria-label": "Hapus komentar",
                  }, "Hapus");
                  btnHapus.addEventListener("click", async () => {
                    const ok = await UI.konfirmasi({
                      judul: "Hapus komentar?",
                      pesan: "Komentar ini akan dihapus dari diskusi tugas.",
                      labelYa: "Hapus",
                      bahaya: true,
                    });
                    if (!ok) return;
                    UI.sibuk(btnHapus, true);
                    try {
                      await api(`/api/projects/${id}/tasks/${t.id}/comments/${c.id}`, { method: "DELETE" });
                      UI.toast("Komentar dihapus.", "success");
                      await muatDiskusi();
                    } catch (err) {
                      UI.toast(err.message, "error");
                      UI.sibuk(btnHapus, false);
                    }
                  });
                }
                return el("div", { class: "comment-item" },
                  buatAvatarKecil(c.author_nama, c.author_avatar_url),
                  el("div", { class: "comment-body" },
                    el("div", { class: "comment-head" },
                      el("strong", {}, c.author_nama),
                      c.author_role === "dosen" ? badge("Dosen", "badge-info") : null,
                      el("small", {}, formatWaktu(c.created_at)),
                      btnHapus),
                    el("p", { class: "comment-text" }, c.isi)));
              }))
          );
        } else {
          bagian.push(kosong("file-text", "Belum ada diskusi pada tugas ini."));
        }

        const bolehKirim = !arsip && ((user.role === "mahasiswa" && Boolean(ctx.project.peran_proyek)) || user.role === "dosen");
        if (bolehKirim) {
          const inputKomen = el("textarea", {
            class: "input",
            name: "isi",
            rows: "2",
            maxlength: "1000",
            placeholder: "Tulis komentar, pertanyaan, atau arahan untuk tugas ini...",
            "aria-label": "Tulis komentar tugas",
          });
          const btnKirim = el("button", { type: "submit", class: "btn btn-primary btn-sm" }, "Kirim komentar");
          const errKomen = el("div", { role: "alert" });
          const formKomen = el("form", { class: "comment-form", novalidate: "" },
            errKomen,
            inputKomen,
            el("div", { class: "comment-form-actions" }, btnKirim));
          formKomen.addEventListener("submit", async (e) => {
            e.preventDefault();
            errKomen.replaceChildren();
            const teks = inputKomen.value.trim();
            if (!teks) {
              errKomen.replaceChildren(alertGalat("Komentar wajib diisi."));
              inputKomen.focus();
              return;
            }
            UI.sibuk(btnKirim, true);
            try {
              await api(`/api/projects/${id}/tasks/${t.id}/comments`, { method: "POST", body: { isi: teks } });
              inputKomen.value = "";
              UI.toast("Komentar terkirim.", "success");
              await muatDiskusi();
            } catch (err) {
              errKomen.replaceChildren(alertGalat(err.message));
            } finally {
              UI.sibuk(btnKirim, false);
            }
          });
          bagian.push(formKomen);
        }

        isiDiskusi.replaceChildren(...bagian);
      } catch (e) {
        isiDiskusi.replaceChildren(alertGalat(e.message));
      }
    }

    function toggle(tombol, sec, kunci, muat) {
      tombol.addEventListener("click", () => {
        terbuka.set(t.id, new Set([kunci]));
        secProgres.hidden = sec !== secProgres;
        secDiskusi.hidden = sec !== secDiskusi;
        secRiwayat.hidden = sec !== secRiwayat;
        judulDlgDetailTugas.textContent = `${kunci[0].toUpperCase() + kunci.slice(1)} · ${t.judul}`;
        isiDetailTugas.replaceChildren(el("div", { class: "detail" }, subtaskCard, panduanCard, sec));
        tombolAksiPemicu = btnMenu;
        if (!dlgDetailTugas.open) dlgDetailTugas.showModal();
        muat();
      });
    }

    const bProgres = el("button", {
      type: "button", "aria-label": "Progres tugas " + t.judul,
    }, "Progres");
    const bDiskusi = el("button", {
      type: "button", "aria-label": "Diskusi tugas " + t.judul,
    }, "Diskusi");
    const bRiwayat = el("button", {
      type: "button", "aria-label": "Riwayat tugas " + t.judul,
    }, "Riwayat");
    toggle(bProgres, secProgres, "progres", muatProgres);
    toggle(bDiskusi, secDiskusi, "diskusi", muatDiskusi);
    toggle(bRiwayat, secRiwayat, "riwayat", muatRiwayat);

    let bUbah = null;
    let bHapus = null;
    if (ketua) {
      bUbah = el("button", { type: "button", class: "btn btn-quiet btn-sm", "aria-label": "Ubah tugas " + t.judul }, "Ubah");
      bUbah.addEventListener("click", () => bukaDialogTugas(t));
      if (t.status === "belum_dimulai" && (Number(t.persen) || 0) === 0) {
        bHapus = el("button", { type: "button", class: "btn btn-quiet btn-danger btn-sm", "aria-label": "Hapus tugas " + t.judul }, "Hapus");
        bHapus.addEventListener("click", async () => {
          const ok = await UI.konfirmasi({
            judul: "Hapus tugas ini?",
            pesan: `Tugas "${t.judul}" akan dihapus permanen beserta riwayat dan diskusinya.`,
            labelYa: "Ya, hapus tugas",
            bahaya: true,
          });
          if (!ok) return;
          UI.sibuk(bHapus, true);
          try {
            await api(`/api/projects/${id}/tasks/${t.id}`, { method: "DELETE" });
            UI.toast(`Tugas "${t.judul}" dihapus.`, "success");
            await muatUtama();
          } catch (err) {
            UI.toast(err.message || "Gagal menghapus tugas.", "error");
            UI.sibuk(bHapus, false);
          }
        });
      }
    }

    const aksiTugas = [
      [bProgres, "clock", "Progres"],
      [bDiskusi, "message-square", "Diskusi"],
      [bRiwayat, "history", "Riwayat"],
      [bUbah, "settings", "Ubah tugas"],
      [bHapus, "x", "Hapus tugas"],
    ].filter(([item]) => item);
    const btnMenu = el("button", {
      type: "button",
      id: "task-action-trigger-" + t.id,
      class: "task-action-trigger",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": "task-actions-" + t.id,
      "aria-label": "Aksi tugas " + t.judul,
    }, UI.ikon("more-vertical"));
    const menuItems = aksiTugas.map(([item, ikon, label]) => {
      const isDanger = item === bHapus;
      item.className = "action-menu-item" + (isDanger ? " is-danger" : "");
      item.setAttribute("type", "button");
      item.setAttribute("role", "menuitem");
      item.removeAttribute("aria-expanded");
      item.removeAttribute("aria-controls");
      item.replaceChildren(UI.ikon(ikon), el("span", { class: "action-menu-lbl" }, label));
      item.addEventListener("click", () => {
        tutupSemuaActionMenu();
      }, { capture: true });
      return item;
    });
    const menuPop = el("div", {
      class: "action-menu-pop",
      id: "task-actions-" + t.id,
      role: "menu",
      "aria-labelledby": btnMenu.id,
      hidden: "",
    }, ...menuItems);
    const blokAksi = el("div", { class: "action-menu proj-task-action-menu" }, btnMenu, menuPop);
    pasangActionMenu(blokAksi, btnMenu, menuPop);
    // Muat ulang konten detail yang sebelumnya dipilih.
    if (set.has("progres") || ["progress", "logs", "resources"].includes(action)) {
      set.add("progres");
      terbuka.set(t.id, set);
      muatProgres();
    }
    if (set.has("diskusi")) {
      muatDiskusi();
    }
    if (set.has("riwayat") || action === "history") {
      set.add("riwayat");
      terbuka.set(t.id, set);
      muatRiwayat();
    }

    const deskRingkas = ringkasDeskripsiTugas(t.deskripsi);
    const subtaskItems = Array.isArray(t.subtasks) ? t.subtasks : [];
    const subtaskDone = subtaskItems.filter((x) => x && x.selesai).length;
    const subtaskPill = subtaskItems.length
      ? el("span", { class: "task-subtask-pill tnum", id: "subtask-pill-" + t.id }, `Checklist ${subtaskDone}/${subtaskItems.length}`)
      : null;
    const labelTahap = t.urutan_tahap && t.tahap
      ? `T${t.urutan_tahap} · ${t.tahap}`
      : t.tahap
        ? t.tahap
        : t.urutan_tahap
          ? `Tahap ${t.urutan_tahap}`
          : "";
    const ringkas = el("tr", { id: "task-row-" + t.id },
      el("th", { scope: "row", class: "cell-nama" },
        labelTahap ? el("span", { class: "ai-tahap-badge task-stage-pill" }, labelTahap) : null,
        el("strong", {}, t.judul),
        subtaskPill,
        deskRingkas ? el("small", { class: "desk" }, deskRingkas) : null),
      el("td", { "data-label": "PIC" }, t.pic_nama),
      el("td", { "data-label": "Bobot" }, String(t.bobot)),
      el("td", { "data-label": "Deadline" },
        el("span", { class: "due" + (late ? " late" : "") },
          late ? UI.ikon("alert-triangle") : null,
          late ? "Terlambat · " + formatTanggal(t.deadline) : formatTanggal(t.deadline)),
        t.tanggal_mulai ? el("small", { class: "task-start-sub" }, "Mulai " + formatTanggalPendek(t.tanggal_mulai)) : null),
      el("td", { "data-label": "Progres" }, progres(t.persen, t.judul)),
      el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
      el("td", { class: "aksi-sel", "aria-label": `Aksi untuk ${t.judul}` }, blokAksi));

    return [ringkas];
  }

  function th(teks, kelas) {
    const a = { scope: "col" };
    if (kelas) a.class = kelas;
    return el("th", a, teks);
  }

  const BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const STATUS_TAHAP_META = {
    selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
    terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
    sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
    menunggu: { label: "Menunggu prasyarat", kelas: "badge-warning", ikon: "clock" },
    belum_dimulai: { label: "Belum dimulai", kelas: "", ikon: null },
  };

  function parseIsoMs(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  }

  function selisihHariInklusif(mulai, selesai) {
    const a = parseIsoMs(mulai);
    const b = parseIsoMs(selesai);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
    return Math.round((b - a) / 86400000) + 1;
  }

  function formatTanggalPendek(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
    const [y, m, d] = s.split("-").map(Number);
    return `${d} ${BULAN_SINGKAT[m - 1] || m} ${y}`;
  }

  function formatRentangTanggal(mulai, selesai, { denganDurasi = false } = {}) {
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

  function parsePrasyaratTeks(raw) {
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

  function rentangTumpangTindih(aStart, aEnd, bStart, bEnd) {
    const s1 = parseIsoMs(aStart || aEnd);
    const e1 = parseIsoMs(aEnd || aStart);
    const s2 = parseIsoMs(bStart || bEnd);
    const e2 = parseIsoMs(bEnd || bStart);
    if (!Number.isFinite(s1) || !Number.isFinite(e1) || !Number.isFinite(s2) || !Number.isFinite(e2)) return false;
    return s1 <= e2 && s2 <= e1;
  }

  function kelompokkanTahapRoadmap(items, { hariIni = ctx.hariIni, namaMap = null } = {}) {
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

    // Hitung status tahap, kesiapan prasyarat, & deteksi tahap paralel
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
          const overlapDates = rentangTumpangTindih(st.mulai, st.selesai, other.mulai, other.selesai);
          if (overlapDates) {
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

  function buatMiniLinimasa(model, { prefixId = "rm-stage", modeDraft = false } = {}) {
    const datedStages = model.stages.filter((s) => s.mulai && s.selesai);
    if (!datedStages.length || !model.totalSpanDays) return null;

    const minMs = parseIsoMs(model.minDate);
    const total = model.totalSpanDays;

    const rows = datedStages.map((st, idx) => {
      const sMs = parseIsoMs(st.mulai);
      const eMs = parseIsoMs(st.selesai);
      const startDay = Math.max(0, Math.round((sMs - minMs) / 86400000));
      const durDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
      const leftPct = (startDay / total) * 100;
      const widthPct = Math.max(6, Math.min(100 - leftPct, (durDays / total) * 100));

      const bar = el("span", {
        class: `rm-gantt-bar is-${modeDraft ? "draft" : st.status}`,
        title: `${st.urutan ? `Tahap ${st.urutan} — ` : ""}${st.nama}: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`,
      });
      bar.style.left = leftPct.toFixed(2) + "%";
      bar.style.width = widthPct.toFixed(2) + "%";
      if (!modeDraft && st.persen > 0 && st.persen < 100) {
        const fill = el("span", { class: "rm-gantt-fill" });
        fill.style.width = Math.max(0, Math.min(100, st.persen)) + "%";
        bar.append(fill);
      }

      const track = el("div", { class: "rm-gantt-track" }, bar);
      if (!modeDraft && model.todayRatio !== null) {
        const todayLine = el("span", { class: "rm-today-line", "aria-hidden": "true" });
        todayLine.style.left = model.todayRatio.toFixed(2) + "%";
        track.append(todayLine);
      }

      const labelBtn = el("button", { type: "button", class: "rm-gantt-label" },
        el("span", { class: "rm-gantt-code tnum" }, st.urutan ? `T${st.urutan}` : `#${idx + 1}`),
        el("span", { class: "rm-gantt-name" }, st.nama));
      labelBtn.addEventListener("click", () => {
        const targetEl = document.getElementById(`${prefixId}-${st.key}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });

      const rightText = modeDraft
        ? formatRentangTanggal(st.mulai, st.selesai)
        : `${st.persen}%`;

      return el("div", { class: "rm-gantt-row" },
        labelBtn,
        track,
        el("span", { class: "rm-gantt-val tnum" }, rightText));
    });

    const headRight = !modeDraft && model.todayRatio !== null
      ? el("span", { class: "rm-today-legend" }, el("span", { class: "rm-today-dot", "aria-hidden": "true" }), `Hari ini: ${formatTanggalPendek(ctx.hariIni)}`)
      : el("span", { class: "rm-overview-span tnum" }, `${datedStages.length} tahap`);

    const overview = el("section", { class: "panel rm-overview", "aria-label": "Ringkasan linimasa proyek" },
      el("div", { class: "rm-overview-head" },
        el("div", { class: "rm-overview-title" },
          UI.ikon("calendar"),
          el("strong", {}, "Linimasa Pengerjaan"),
          el("span", { class: "rm-overview-dates tnum" }, formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true }))),
        headRight),
      el("div", { class: "rm-gantt-grid" }, ...rows));

    // Navigasi pil cepat untuk mobile (<768px)
    const pills = model.stages.map((st, idx) => {
      const code = st.urutan ? `T${st.urutan}` : `#${idx + 1}`;
      const pillBtn = el("button", {
        type: "button",
        class: `rm-mob-pill is-${modeDraft ? "draft" : st.status}`,
      },
        el("span", { class: "rm-mob-dot", "aria-hidden": "true" }),
        el("span", {}, `${code} · ${st.nama}`),
        !modeDraft ? el("span", { class: "rm-mob-pct tnum" }, `${st.persen}%`) : null);
      pillBtn.addEventListener("click", () => {
        const targetEl = document.getElementById(`${prefixId}-${st.key}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      return pillBtn;
    });
    const mobNav = el("nav", { class: "rm-mobile-nav", "aria-label": "Lompat ke tahap roadmap" }, ...pills);

    return el("div", { class: "rm-top-wrap" }, overview, mobNav);
  }

  function buatChipPic(pics) {
    if (!pics || !pics.length) return null;
    return el("div", { class: "rm-pic-group" },
      ...pics.map((p) => {
        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(p.nama) : "";
        return el("span", { class: "rm-pic-chip" },
          el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisial(p.nama || "?")),
          p.nama);
      }));
  }

  function buatBadgeKeterkaitanTahap(st, { modeDraft = false } = {}) {
    const chips = [];
    if (!st.isUnstaged) {
      if (!modeDraft && st.prasyaratTerlambat.length) {
        chips.push(el("span", { class: "rm-dep-chip is-warn" },
          UI.ikon("alert-triangle"),
          `Terdampak keterlambatan Tahap ${st.prasyaratTerlambat.join(", ")}`));
      } else if (!modeDraft && st.prasyaratBelumSelesai.length) {
        const teks = st.prasyaratBelumSelesai.map((d) => `T${d.urutan} (${d.persen}%)`).join(", ");
        chips.push(el("span", { class: "rm-dep-chip is-wait" },
          UI.ikon("clock"),
          `Menunggu ${teks}`));
      } else if (st.prasyarat.length) {
        chips.push(el("span", { class: "rm-dep-chip" },
          UI.ikon("git-branch"),
          `Setelah Tahap ${st.prasyarat.join(" & ")}`));
      } else {
        chips.push(el("span", { class: "rm-dep-chip is-start" }, "Tahap awal"));
      }
      if (st.paralelDengan.length) {
        chips.push(el("span", { class: "rm-dep-chip is-parallel" },
          UI.ikon("layers"),
          `Paralel dgn Tahap ${st.paralelDengan.join(", ")}`));
      }
    }
    return chips.length ? el("div", { class: "rm-dep-row" }, ...chips) : null;
  }

  function tampilanRoadmap(tugasTampil, panel) {
    const ketua = ctx.project.peran_proyek === "ketua";
    const namaMap = new Map(ctx.anggota.map((a) => [a.id, a.nama]));
    const model = kelompokkanTahapRoadmap(tugasTampil, { hariIni: ctx.hariIni, namaMap });

    const bagian = [];
    const ringkasanAlur = String(ctx.project.roadmap_ringkasan || "").trim();
    const btnSalinWa = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Salin roadmap WA");
    btnSalinWa.addEventListener("click", () => {
      const teks = formatRingkasanWhatsapp(tugasTampil, { ringkasanAlur, modeLive: true });
      salinTeks(teks, "Roadmap proyek disalin untuk WhatsApp.");
    });

    bagian.push(
      el("div", { class: "rm-head-strip" },
        ringkasanAlur
          ? el("p", { class: "ai-strategy-note rm-strategy" }, ringkasanAlur)
          : el("p", { class: "rm-strategy-empty" },
              model.stages.some((s) => !s.isUnstaged)
                ? "Urutan pengerjaan kronologis yang tersinkron langsung dengan progres tiap tugas."
                : "Tugas belum dikelompokkan ke tahap. Gunakan \"Bantu bagi tugas\" atau Ubah tugas untuk mengatur tahap roadmap."),
        btnSalinWa)
    );

    const mini = buatMiniLinimasa(model, { prefixId: "rm-stage", modeDraft: false });
    if (mini) bagian.push(mini);

    const stageNodes = model.stages.map((st, idx) => {
      const meta = STATUS_TAHAP_META[st.status] || STATUS_TAHAP_META.belum_dimulai;
      const isLast = idx === model.stages.length - 1;

      const taskEls = st.tasks.map((t) => {
        const late = terlambat(t);
        const sTugas = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(t.pic_nama) : "";
        const deskRingkas = ringkasDeskripsiTugas(t.deskripsi);
        const rentangTugas = formatRentangTanggal(t.tanggal_mulai, t.deadline);

        const btnDetail = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Detail & Progres", UI.ikon("arrow-right"));
        btnDetail.addEventListener("click", () => {
          viewTugas = "tabel";
          simpanViewTugas("tabel");
          terbuka.set(t.id, new Set(["progres"]));
          tabTugas.render(panel);
          requestAnimationFrame(() => {
            const rowEl = document.getElementById("task-row-" + t.id);
            if (rowEl && typeof rowEl.scrollIntoView === "function") {
              rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
            }
          });
        });

        let btnUbah = null;
        if (ketua) {
          btnUbah = el("button", { type: "button", class: "btn btn-quiet btn-sm", "aria-label": "Ubah tugas " + t.judul }, "Ubah");
          btnUbah.addEventListener("click", () => bukaDialogTugas(t));
        }

        return el("article", { class: "rm-task-row" + (late ? " is-late" : "") + (t.persen >= 100 ? " is-done" : "") },
          el("div", { class: "rm-task-main" },
            el("div", { class: "rm-task-title-row" },
              el("strong", {}, t.judul),
              badge("Bobot " + t.bobot),
              late ? badge("Terlambat", "badge-error", "alert-triangle") : badge(sTugas.label, sTugas.kelas, sTugas.ikon)),
            deskRingkas ? el("p", { class: "rm-task-desc" }, deskRingkas) : null,
            el("div", { class: "rm-task-meta" },
              el("span", { class: "kanban-pic" },
                el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisial(t.pic_nama || "?")),
                t.pic_nama || "—"),
              el("span", { class: "due" + (late ? " late" : "") },
                late ? UI.ikon("alert-triangle") : UI.ikon("calendar"),
                rentangTugas))),
          el("div", { class: "rm-task-side" },
            progres(t.persen, t.judul),
            el("div", { class: "rm-task-actions" }, btnUbah, btnDetail)));
      });

      return el("li", { class: "rm-stage", id: `rm-stage-${st.key}` },
        el("div", { class: "rm-rail", "aria-hidden": "true" },
          el("span", { class: `rm-node-dot is-${st.status}` }, st.urutan ? String(st.urutan) : "•"),
          !isLast ? el("span", { class: "rm-node-line" }) : null),
        el("section", { class: `panel rm-stage-card is-${st.status}` },
          el("div", { class: "rm-stage-head" },
            el("div", { class: "rm-stage-title-wrap" },
              st.urutan ? el("span", { class: "rm-stage-num" }, `Tahap ${st.urutan}`) : null,
              el("h3", {}, st.nama),
              badge(meta.label, meta.kelas, meta.ikon)),
            el("div", { class: "rm-stage-prog" }, progres(st.persen, st.nama))),
          el("div", { class: "rm-stage-meta" },
            el("span", { class: "rm-stage-date tnum" },
              UI.ikon("calendar"),
              formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })),
            buatChipPic(st.pics),
            el("span", { class: "rm-stage-count tnum" }, `${st.tasks.length} tugas · bobot ${st.totalBobot}`)),
          buatBadgeKeterkaitanTahap(st, { modeDraft: false }),
          el("div", { class: "rm-task-list" }, ...taskEls)));
    });

    bagian.push(el("ol", { class: "rm-timeline" }, ...stageNodes));
    return el("div", { class: "rm-wrap" }, ...bagian);
  }

  const TUGAS_VIEW_KEY = "kontribusiq-tugas-view";
  function bacaViewTugas() {
    try {
      const saved = localStorage.getItem(TUGAS_VIEW_KEY);
      return ["tabel", "kanban", "roadmap"].includes(saved) ? saved : "tabel";
    } catch {
      return "tabel";
    }
  }
  function simpanViewTugas(v) {
    try {
      localStorage.setItem(TUGAS_VIEW_KEY, v);
    } catch {
      // Abaikan bila storage tidak tersedia.
    }
  }
  let viewTugas = bacaViewTugas();

  const kanbanBusyIds = new Set();
  let kanbanJustDroppedId = null;

  async function pindahStatusKanban(t, targetStatus, panel) {
    const curStatus = t.status || "belum_dimulai";
    if (curStatus === targetStatus || kanbanBusyIds.has(t.id)) return;

    const prevStatus = curStatus;
    const prevPersen = Number(t.persen) || 0;
    let nextPersen = prevPersen;
    let catatan = "";

    if (targetStatus === "belum_dimulai") {
      nextPersen = 0;
      catatan = "Memindahkan status tugas ke Belum dimulai melalui Kanban.";
    } else if (targetStatus === "sedang_dikerjakan") {
      if (prevPersen >= 100 || prevStatus === "selesai") {
        nextPersen = 50;
        catatan = "Membuka kembali tugas ke Sedang dikerjakan (50%) melalui Kanban.";
      } else {
        nextPersen = prevPersen;
        catatan = "Memulai pengerjaan tugas (Sedang dikerjakan) melalui Kanban.";
      }
    } else if (targetStatus === "selesai") {
      nextPersen = 100;
      catatan = "Menyelesaikan tugas (100%) melalui Kanban.";
    } else {
      return;
    }

    t.status = targetStatus;
    t.persen = nextPersen;
    kanbanBusyIds.add(t.id);
    kanbanJustDroppedId = t.id;
    tabTugas.render(panel);
    setTimeout(() => {
      if (kanbanJustDroppedId === t.id) kanbanJustDroppedId = null;
    }, 450);

    try {
      await api(`/api/projects/${id}/tasks/${t.id}/progress`, {
        method: "POST",
        body: { persen: nextPersen, status: targetStatus, catatan },
      });
      kanbanBusyIds.delete(t.id);
      if (targetStatus === "selesai" && prevPersen < 100 && typeof UI.selebrasi === "function") {
        UI.selebrasi("Selamat! Tugas selesai 100%.");
      } else {
        const labelTujuan = (STATUS_TUGAS[targetStatus] && STATUS_TUGAS[targetStatus].label) || targetStatus;
        UI.toast(`Status "${t.judul}" diubah ke ${labelTujuan} (${nextPersen}%).`, "success");
      }
      await muatUtama();
    } catch (err) {
      t.status = prevStatus;
      t.persen = prevPersen;
      kanbanBusyIds.delete(t.id);
      kanbanJustDroppedId = null;
      tabTugas.render(panel);
      UI.toast(err.message || "Gagal memperbarui status tugas.", "error");
    }
  }

  function pasangDragKanban(card, t, board, panel) {
    card.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (kanbanBusyIds.has(t.id)) return;
      if (e.target && e.target.closest("button, a, input, select, textarea")) return;
      // Di layar sentuh, drag dimulai lewat ikon grip agar scroll vertikal tetap nyaman
      if (e.pointerType === "touch" && (!e.target || !e.target.closest(".kanban-grip"))) return;

      const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const startX = e.clientX;
      const startY = e.clientY;
      let lastX = startX;
      let dragging = false;
      let ghost = null;
      let placeholder = null;
      let activeCol = null;
      let hiddenEmpty = null;
      let offsetX = 0;
      let offsetY = 0;
      let rafId = 0;
      let tiltDeg = 0;
      let latestGx = 0;
      let latestGy = 0;

      const curStatus = t.status || "belum_dimulai";

      function bersihkanPreviewKolom() {
        if (activeCol) activeCol.classList.remove("is-drop-target");
        activeCol = null;
        if (placeholder && placeholder.parentNode) placeholder.remove();
        if (hiddenEmpty) {
          hiddenEmpty.hidden = false;
          hiddenEmpty = null;
        }
      }

      function cariKolomDi(clientX, clientY) {
        const cols = board.querySelectorAll(".kanban-col[data-status]");
        for (const col of cols) {
          const r = col.getBoundingClientRect();
          if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 12 && clientY <= r.bottom + 24) {
            return col;
          }
        }
        return null;
      }

      function perbaruiPosisiGhost() {
        rafId = 0;
        if (!ghost) return;
        const rot = reducedMotion ? 0 : tiltDeg;
        const scale = reducedMotion ? 1 : 1.035;
        ghost.style.transform = `translate3d(${latestGx.toFixed(1)}px, ${latestGy.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale})`;
      }

      function onMove(ev) {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (!dragging) {
          if (Math.hypot(dx, dy) < 6) return;
          dragging = true;
          const cardRect = card.getBoundingClientRect();
          offsetX = startX - cardRect.left;
          offsetY = startY - cardRect.top;

          ghost = card.cloneNode(true);
          ghost.classList.add("kanban-drag-ghost");
          ghost.classList.remove("is-just-dropped");
          ghost.setAttribute("aria-hidden", "true");
          ghost.style.width = `${cardRect.width}px`;
          ghost.style.height = `${cardRect.height}px`;
          ghost.style.left = "0px";
          ghost.style.top = "0px";
          latestGx = cardRect.left;
          latestGy = cardRect.top;
          tiltDeg = reducedMotion ? 0 : 2.2;
          ghost.style.transform = `translate3d(${latestGx.toFixed(1)}px, ${latestGy.toFixed(1)}px, 0) rotate(0deg) scale(1)`;
          document.body.append(ghost);

          placeholder = el("div", { class: "kanban-drop-placeholder", "aria-hidden": "true" },
            el("span", {}, "Lepas di sini"));
          placeholder.style.minHeight = `${Math.max(84, Math.min(cardRect.height, 140))}px`;

          card.classList.add("is-drag-origin");
          document.body.classList.add("is-kanban-dragging");
          board.classList.add("is-dragging-active");

          // Picu animasi terangkat halus di frame berikutnya
          requestAnimationFrame(() => {
            if (ghost) ghost.classList.add("is-lifted");
          });
        }

        if (ev.cancelable) ev.preventDefault();

        const vx = ev.clientX - lastX;
        lastX = ev.clientX;
        // Efek menggantung dinamis mengikuti arah gerak kursor
        const targetTilt = reducedMotion ? 0 : Math.max(-5.5, Math.min(5.5, 2.0 + vx * 0.28));
        tiltDeg = tiltDeg * 0.72 + targetTilt * 0.28;
        latestGx = ev.clientX - offsetX;
        latestGy = ev.clientY - offsetY;
        if (!rafId) rafId = requestAnimationFrame(perbaruiPosisiGhost);

        const hovered = cariKolomDi(ev.clientX, ev.clientY);
        if (hovered !== activeCol) {
          bersihkanPreviewKolom();
          if (hovered) {
            activeCol = hovered;
            const targetSt = hovered.dataset.status;
            if (targetSt && targetSt !== curStatus) {
              hovered.classList.add("is-drop-target");
              const colBody = hovered.querySelector(".kanban-col-body");
              if (colBody) {
                const emptyNote = colBody.querySelector(".kanban-empty");
                if (emptyNote) {
                  emptyNote.hidden = true;
                  hiddenEmpty = emptyNote;
                }
                colBody.prepend(placeholder);
              }
            }
          }
        }
      }

      function selesaiDrag(ev) {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", selesaiDrag);
        window.removeEventListener("pointercancel", selesaiDrag);
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (!dragging) return;

        document.body.classList.remove("is-kanban-dragging");
        board.classList.remove("is-dragging-active");

        const targetStatus = ev.type === "pointerup" && activeCol ? activeCol.dataset.status : null;
        const pindahValid = Boolean(targetStatus && targetStatus !== curStatus);

        let destRect;
        if (pindahValid && placeholder && placeholder.parentNode) {
          destRect = placeholder.getBoundingClientRect();
        } else if (pindahValid && activeCol) {
          const colBody = activeCol.querySelector(".kanban-col-body") || activeCol;
          destRect = colBody.getBoundingClientRect();
        } else {
          destRect = card.getBoundingClientRect();
        }

        const settleMs = reducedMotion ? 0 : (pindahValid ? 230 : 190);
        if (ghost) {
          ghost.classList.remove("is-lifted");
          ghost.classList.add("is-settling");
          ghost.style.width = `${destRect.width}px`;
          ghost.style.transform = `translate3d(${destRect.left.toFixed(1)}px, ${destRect.top.toFixed(1)}px, 0) rotate(0deg) scale(1)`;
        }

        const cleanupAndApply = () => {
          if (ghost) {
            ghost.remove();
            ghost = null;
          }
          bersihkanPreviewKolom();
          card.classList.remove("is-drag-origin");
          if (pindahValid) {
            pindahStatusKanban(t, targetStatus, panel);
          }
        };

        if (settleMs === 0) cleanupAndApply();
        else setTimeout(cleanupAndApply, settleMs);
      }

      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", selesaiDrag);
      window.addEventListener("pointercancel", selesaiDrag);
    });
  }

  function papanKanban(tugasTampil, panel) {
    const kolomSpec = [
      { kunci: "belum_dimulai", label: "Belum dimulai", kelas: "", next: "sedang_dikerjakan", nextLabel: "Mulai →" },
      { kunci: "sedang_dikerjakan", label: "Sedang dikerjakan", kelas: "badge-info", next: "selesai", nextLabel: "Selesai ✓" },
      { kunci: "selesai", label: "Selesai", kelas: "badge-success", next: "sedang_dikerjakan", nextLabel: "Buka lagi" },
    ];
    const arsip = isArchived();
    const punyaTugasSendiri =
      !arsip &&
      action !== "resources" &&
      user.role === "mahasiswa" &&
      tugasTampil.some((t) => t.pic_id === user.id);

    const board = el("div", { class: "kanban-board" });

    const kolomEls = kolomSpec.map((kol) => {
      const items = tugasTampil.filter((t) => (t.status || "belum_dimulai") === kol.kunci);
      const cards = items.length
        ? items.map((t) => {
            const late = terlambat(t);
            const milikSendiri = !arsip && action !== "resources" && user.role === "mahasiswa" && user.id === t.pic_id;
            const sedangSimpan = kanbanBusyIds.has(t.id);

            const btnDetail = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Detail & Progres", UI.ikon("arrow-right"));
            btnDetail.addEventListener("click", () => {
              viewTugas = "tabel";
              simpanViewTugas("tabel");
              terbuka.set(t.id, new Set(["progres"]));
              tabTugas.render(panel);
              requestAnimationFrame(() => {
                const rowEl = document.getElementById("task-row-" + t.id);
                if (rowEl && typeof rowEl.scrollIntoView === "function") {
                  rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
                }
              });
            });

            let btnCepat = null;
            if (milikSendiri) {
              btnCepat = el("button", {
                type: "button",
                class: "btn btn-quiet btn-sm kanban-quick-btn",
                "aria-label": `${kol.nextLabel} untuk ${t.judul}`,
                ...(sedangSimpan ? { disabled: "" } : {}),
              }, kol.nextLabel);
              btnCepat.addEventListener("click", () => pindahStatusKanban(t, kol.next, panel));
            }

            const labelTahap = t.urutan_tahap && t.tahap
              ? `T${t.urutan_tahap} · ${t.tahap}`
              : t.tahap || (t.urutan_tahap ? `Tahap ${t.urutan_tahap}` : "");

            const gripEl = milikSendiri
              ? el("span", { class: "kanban-grip", title: "Seret untuk pindah status", "aria-hidden": "true" }, UI.ikon("grip-vertical"))
              : null;

            const cardCls = [
              "kanban-card",
              late ? "is-late" : "",
              milikSendiri ? "is-draggable" : "",
              sedangSimpan ? "is-saving" : "",
              kanbanJustDroppedId === t.id ? "is-just-dropped" : "",
            ].filter(Boolean).join(" ");

            const card = el("article", { class: cardCls, "data-task-id": String(t.id) },
              el("div", { class: "kanban-card-bar" },
                gripEl,
                labelTahap ? el("span", { class: "ai-tahap-badge task-stage-pill" }, labelTahap) : null,
                milikSendiri ? el("span", { class: "kanban-own-tag" }, "Tugasmu") : null),
              el("div", { class: "kanban-card-top" },
                el("strong", {}, t.judul),
                badge("Bobot " + t.bobot)),
              t.deskripsi ? el("p", { class: "kanban-desc" }, ringkasDeskripsiTugas(t.deskripsi)) : null,
              progres(t.persen, t.judul),
              el("div", { class: "kanban-meta" },
                el("span", { class: "kanban-pic" },
                  el("span", { class: ("avatar avatar-xs " + (typeof UI.avatarTone === "function" ? UI.avatarTone(t.pic_nama) : "")).trim(), "aria-hidden": "true" }, inisial(t.pic_nama || "?")),
                  t.pic_nama || "—"),
                el("span", { class: "due" + (late ? " late" : "") },
                  late ? UI.ikon("alert-triangle") : UI.ikon("clock"),
                  formatTanggal(t.deadline))),
              el("div", { class: "kanban-foot" }, btnCepat, btnDetail));

            if (milikSendiri && !sedangSimpan) {
              pasangDragKanban(card, t, board, panel);
            }
            return card;
          })
        : [el("p", { class: "kanban-empty" }, "Belum ada tugas di kolom ini.")];

      return el("section", { class: "kanban-col", "data-status": kol.kunci, "aria-label": kol.label },
        el("div", { class: "kanban-col-head" },
          badge(kol.label, kol.kelas),
          el("span", { class: "tab-count" }, String(items.length))),
        el("div", { class: "kanban-col-body" }, ...cards));
    });

    board.append(...kolomEls);
    if (!punyaTugasSendiri) return board;

    const hint = el("p", { class: "kanban-drag-hint" },
      UI.ikon("grip-vertical"),
      "Seret kartu bertanda \"Tugasmu\" ke kolom lain untuk memperbarui status secara instan (masuk Selesai otomatis 100%).");
    return el("div", { class: "kanban-wrap" }, hint, board);
  }

  const tabTugas = {
    boleh: () => true,
    render(panel) {
      if (cleanupFilterTugas) cleanupFilterTugas();
      let filterCloseTimer = null;
      let filterOpen = false;
      const ketua = ctx.project.peran_proyek === "ketua";
      const btnTabel = el("button", { type: "button", class: "view-seg-btn", "aria-pressed": String(viewTugas === "tabel") }, "Tabel");
      const btnKanban = el("button", { type: "button", class: "view-seg-btn", "aria-pressed": String(viewTugas === "kanban") }, "Kanban");
      const btnRoadmap = el("button", { type: "button", class: "view-seg-btn", "aria-pressed": String(viewTugas === "roadmap") }, "Roadmap");
      const tombolTampilan = [btnTabel, btnKanban, btnRoadmap];
      const aturTampilan = (tampilan) => {
        if (viewTugas === tampilan) return;
        viewTugas = tampilan;
        simpanViewTugas(tampilan);
        tombolTampilan.forEach((tombol, index) => {
          tombol.setAttribute("aria-pressed", String(["tabel", "kanban", "roadmap"][index] === tampilan));
        });
        gambarDaftar();
      };
      btnTabel.addEventListener("click", () => aturTampilan("tabel"));
      btnKanban.addEventListener("click", () => aturTampilan("kanban"));
      btnRoadmap.addEventListener("click", () => aturTampilan("roadmap"));
      const switcher = el("div", { class: "view-seg", role: "group", "aria-label": "Mode tampilan tugas" }, btnTabel, btnKanban, btnRoadmap);

      const filter = el("select", { class: "input", id: "filterTugasProyekStatus", "aria-label": "Filter status tugas" },
        el("option", { value: "semua" }, "Semua tugas"),
        el("option", { value: "belum_dimulai" }, "Belum dikerjakan"),
        el("option", { value: "sedang_dikerjakan" }, "Sedang dikerjakan"),
        el("option", { value: "selesai" }, "Selesai"),
        el("option", { value: "terlambat" }, "Terlambat"));
      filter.value = filterTugas;
      const tombolFilter = el("button", {
        type: "button",
        class: "icon-btn project-filter-trigger",
        "aria-label": "Buka filter tugas",
        "aria-expanded": "false",
        "aria-controls": "filterTugasProyek",
      }, UI.ikon("filter"));
      tombolFilter.classList.toggle("is-active", filterTugas !== "semua");
      const panelFilter = el("div", {
        class: "project-filter-panel proj-task-filter-panel",
        id: "filterTugasProyek",
        role: "group",
        "aria-label": "Filter tugas proyek",
        "aria-hidden": "true",
        "data-open": "false",
        hidden: "",
        inert: "",
      }, el("div", { class: "filter-field" }, el("label", { for: "filterTugasProyekStatus" }, "Status"), filter));
      const pembungkusFilter = el("div", { class: "project-filter" }, tombolFilter, panelFilter);
      const inputCari = el("input", {
        class: "input",
        type: "search",
        value: queryTugas,
        placeholder: "Cari tugas atau PIC...",
        autocomplete: "off",
        "aria-label": "Cari tugas atau PIC",
      });
      const kolomCari = el("div", { class: "search proj-task-search" },
        UI.ikon("search"),
        inputCari);
      const daftar = el("div", { class: "proj-task-results" });

      function cocokFilter(t) {
        const statusCocok = filterTugas === "semua" ||
          (filterTugas === "terlambat" ? terlambat(t) : t.status === filterTugas);
        if (!statusCocok) return false;
        if (!queryTugas) return true;
        return [t.judul, t.deskripsi, t.pic_nama]
          .some((nilai) => String(nilai || "").toLocaleLowerCase("id").includes(queryTugas));
      }

      function gambarDaftar() {
        const tugasTampil = ctx.tugas.filter(cocokFilter);
        const isi = tugasTampil.length
          ? viewTugas === "roadmap"
            ? tampilanRoadmap(tugasTampil, panel)
            : viewTugas === "kanban"
              ? papanKanban(tugasTampil, panel)
              : el("div", { class: "panel table-panel table-panel-tugas" },
                  el("table", { class: "table tugas-table" },
                    el("thead", {}, el("tr", {},
                      th("Tugas"), th("PIC"), th("Bobot"), th("Deadline"), th("Progres", "col-progres"), th("Status"), el("th", { scope: "col", "aria-label": "Aksi" }))),
                    el("tbody", {}, ...tugasTampil.flatMap(barisTugas))))
          : el("div", { class: "panel" },
              kosong(ctx.tugas.length
                ? "search" : "file-text",
                ctx.tugas.length
                  ? "Tidak ada tugas yang cocok dengan pencarian dan filter ini."
                  : ketua ? "Belum ada tugas. Tambahkan tugas pertama untuk membagi pekerjaan." : "Belum ada tugas."));
        daftar.replaceChildren(isi);
      }

      function tutupFilter(kembalikanFokus = false) {
        clearTimeout(filterCloseTimer);
        if (!panelFilter.hidden) {
          panelFilter.dataset.open = "false";
          panelFilter.setAttribute("aria-hidden", "true");
          panelFilter.inert = true;
          filterCloseTimer = setTimeout(() => {
            if (panelFilter.dataset.open !== "true") panelFilter.hidden = true;
          }, 180);
        }
        filterOpen = false;
        tombolFilter.setAttribute("aria-expanded", "false");
        if (kembalikanFokus) tombolFilter.focus();
      }

      tombolFilter.addEventListener("click", () => {
        if (filterOpen) {
          tutupFilter();
          return;
        }
        clearTimeout(filterCloseTimer);
        panelFilter.hidden = false;
        panelFilter.inert = false;
        panelFilter.setAttribute("aria-hidden", "false");
        panelFilter.dataset.open = "false";
        requestAnimationFrame(() => {
          if (!panelFilter.hidden) panelFilter.dataset.open = "true";
        });
        filterOpen = true;
        tombolFilter.setAttribute("aria-expanded", "true");
        requestAnimationFrame(() => filter.focus());
      });
      filter.addEventListener("change", () => {
        filterTugas = filter.value;
        tombolFilter.classList.toggle("is-active", filterTugas !== "semua");
        gambarDaftar();
      });
      inputCari.addEventListener("input", () => {
        queryTugas = inputCari.value.trim().toLocaleLowerCase("id");
        gambarDaftar();
      });
      panelFilter.addEventListener("keydown", (event) => {
        if (event.key === "Escape") tutupFilter(true);
      });
      const tutupDiLuar = (event) => {
        if (!pembungkusFilter.contains(event.target)) tutupFilter();
      };
      document.addEventListener("click", tutupDiLuar);
      cleanupFilterTugas = () => {
        clearTimeout(filterCloseTimer);
        document.removeEventListener("click", tutupDiLuar);
      };

      let tombolTambah = null;
      let tombolBantuAi = null;
      if (ketua && !isArchived()) {
        tombolBantuAi = el("button", { type: "button", class: "btn btn-secondary btn-sm", id: "btnBantuBagiTugas" }, "Bantu bagi tugas");
        tombolBantuAi.addEventListener("click", bukaDialogAiTugas);
        tombolTambah = el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("plus"), "Tambah tugas");
        tombolTambah.addEventListener("click", () => bukaDialogTugas(null));
      }
      gambarDaftar();
      panel.replaceChildren(
        el("div", { class: "panel-toolbar proj-task-toolbar" },
          el("div", { class: "proj-task-controls" },
            el("div", { class: "proj-task-search-tools" }, pembungkusFilter, kolomCari),
            switcher),
          el("div", { class: "proj-task-actions" }, tombolBantuAi, tombolTambah)),
        daftar);
    },
  };

  // ---------- Tab Anggota ----------
  async function salinTeks(teks, pesanSukses) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(teks);
      } else {
        const tmp = document.createElement("textarea");
        tmp.value = teks;
        tmp.setAttribute("readonly", "");
        tmp.className = "sr-only";
        document.body.append(tmp);
        tmp.select();
        document.execCommand("copy");
        tmp.remove();
      }
      UI.toast(pesanSukses, "success");
    } catch {
      UI.toast("Gagal menyalin ke clipboard.", "error");
    }
  }

  function kartuUndanganKetua(panel) {
    const kode = ctx.project.invite_code || null;
    const buatAtauReset = async (btn, ulang) => {
      UI.sibuk(btn, true);
      try {
        const res = await api(`/api/projects/${id}/invite-code`, { method: "POST" });
        ctx.project.invite_code = res.invite_code;
        ctx.project.invite_code_updated_at = res.invite_code_updated_at || null;
        UI.toast(ulang ? "Kode undangan berhasil diperbarui." : "Kode undangan aktif.", "success");
        tabAnggota.render(panel);
      } catch (err) {
        UI.toast(err.message, "error");
      } finally {
        UI.sibuk(btn, false);
      }
    };

    if (!kode) {
      const btnBuat = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Buat kode undangan");
      btnBuat.addEventListener("click", () => buatAtauReset(btnBuat, false));
      return el("section", { class: "panel invite-card", "aria-label": "Kode undangan proyek" },
        el("div", { class: "invite-card-copy" },
          el("strong", {}, "Kode undangan proyek"),
          el("p", {}, "Buat kode 6 karakter agar anggota kelompok bisa gabung sendiri tanpa perlu ditambah satu per satu.")),
        el("div", { class: "invite-card-actions" }, btnBuat));
    }

    const tautan = `${location.origin}/proyek-saya.html?kode=${encodeURIComponent(kode)}`;
    const btnSalinKode = el("button", { type: "button", class: "btn btn-primary btn-sm" }, "Salin kode");
    btnSalinKode.addEventListener("click", () => salinTeks(kode, `Kode ${kode} disalin.`));

    const btnSalinLink = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Salin tautan");
    btnSalinLink.addEventListener("click", () => salinTeks(tautan, "Tautan undangan disalin."));

    const btnReset = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Reset kode");
    btnReset.addEventListener("click", () => buatAtauReset(btnReset, true));

    const btnNonaktif = el("button", { type: "button", class: "btn btn-quiet btn-danger btn-sm" }, "Nonaktifkan");
    btnNonaktif.addEventListener("click", async () => {
      UI.sibuk(btnNonaktif, true);
      try {
        await api(`/api/projects/${id}/invite-code`, { method: "DELETE" });
        ctx.project.invite_code = null;
        ctx.project.invite_code_updated_at = null;
        UI.toast("Kode undangan dinonaktifkan.", "info");
        tabAnggota.render(panel);
      } catch (err) {
        UI.toast(err.message, "error");
      } finally {
        UI.sibuk(btnNonaktif, false);
      }
    });

    return el("section", { class: "panel invite-card", "aria-label": "Kode undangan proyek" },
      el("div", { class: "invite-card-copy" },
        el("strong", {}, "Kode undangan aktif"),
        el("p", {}, "Bagikan kode atau tautan ini ke teman kelompok. Hanya ketua yang bisa melihat dan mengatur kode.")),
      el("div", { class: "invite-card-body" },
        el("code", { class: "invite-code-pill", id: "kodeUndanganAktif" }, kode),
        el("div", { class: "invite-card-actions" }, btnSalinKode, btnSalinLink, btnReset, btnNonaktif)));
  }

  const tabAnggota = {
    boleh: () => true,
    render(panel) {
      const arsip = isArchived();
      const ketua = ctx.project.peran_proyek === "ketua" && !arsip;
      const kandidatKetuaLain = ctx.anggota.filter((a) => a.peran_proyek !== "ketua");
      let tombolTambah = null;
      let tombolAlihKetua = null;
      if (ketua) {
        tombolTambah = el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("plus"), "Tambah anggota");
        tombolTambah.addEventListener("click", bukaDialogAnggota);
        if (kandidatKetuaLain.length > 0) {
          tombolAlihKetua = el("button", { type: "button", class: "btn btn-secondary btn-sm", id: "btnBukaAlihKetua" }, "Serahkan ketua");
          tombolAlihKetua.addEventListener("click", () => bukaDialogAlihKetua(null));
        }
      }
      const baris = ctx.anggota.map((a) => {
        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(a.nama) : "";
        const av = el("span", { class: ("avatar " + avTone).trim(), "aria-hidden": "true" });
        if (typeof a.avatar_url === "string" && a.avatar_url.startsWith("/") && !a.avatar_url.startsWith("//")) {
          const img = el("img", { class: "avatar-img", src: a.avatar_url, alt: "" });
          img.addEventListener("error", () => {
            av.replaceChildren(document.createTextNode(inisial(a.nama)));
          });
          av.append(img);
        } else {
          av.textContent = inisial(a.nama);
        }
        const aksiAnggota = [];
        if (ketua && a.peran_proyek !== "ketua") {
          const btnJadikanKetua = el("button", {
            type: "button",
            class: "btn btn-quiet btn-sm",
            "aria-label": `Jadikan ${a.nama} ketua proyek`,
          }, "Jadikan ketua");
          btnJadikanKetua.addEventListener("click", () => bukaDialogAlihKetua(a.id));
          const btnKeluarkan = el("button", {
            type: "button",
            class: "btn btn-quiet btn-danger btn-sm",
            "aria-label": `Keluarkan ${a.nama} dari proyek`,
          }, "Keluarkan");
          btnKeluarkan.addEventListener("click", () => bukaDialogKeluarkanAnggota(a));
          aksiAnggota.push(btnJadikanKetua, btnKeluarkan);
        }
        return el("div", { class: "member-row" },
          av,
          el("div", { class: "member-info" }, el("strong", {}, a.nama), el("small", {}, a.email)),
          badge(LABEL_PERAN[a.peran_proyek] || a.peran_proyek, a.peran_proyek === "ketua" ? "badge-primary" : ""),
          aksiAnggota.length ? el("div", { class: "member-actions" }, ...aksiAnggota) : null);
      });
      const anak = [];
      if (tombolAlihKetua || tombolTambah) {
        anak.push(el("div", { class: "panel-toolbar proj-member-toolbar" },
          el("div", { class: "aksi" }, tombolAlihKetua, tombolTambah)));
      }
      if (ketua) anak.push(kartuUndanganKetua(panel));
      anak.push(el("div", { class: "member-list" }, ...baris));
      panel.replaceChildren(...anak);
    },
  };

  const tabPengaturan = {
    boleh: () => true,
    render(panel) {
      const kartu = [];
      const tombolEdit = $("btnEditProyek");
      const tombolLainnya = $("projOverflowWrap");
      if (tombolEdit && !tombolEdit.hidden) {
        kartu.push(el("article", { class: "proj-setting-card" },
          el("span", { class: "proj-setting-icon", "aria-hidden": "true" }, UI.ikon("file-text")),
          el("div", { class: "proj-setting-copy" },
            el("strong", {}, "Detail proyek"),
            el("p", {}, "Ubah nama, deskripsi, tenggat, dan mata kuliah proyek.")),
          tombolEdit));
      }
      if (tombolLainnya && !tombolLainnya.hidden) {
        kartu.push(el("article", { class: "proj-setting-card" },
          el("span", { class: "proj-setting-icon", "aria-hidden": "true" }, UI.ikon("more-horizontal")),
          el("div", { class: "proj-setting-copy" },
            el("strong", {}, "Tindakan lainnya"),
            el("p", {}, "Ekspor kalender, arsipkan proyek, atau keluar dari proyek.")),
          tombolLainnya));
      }
      if (!kartu.length) {
        kartu.push(el("div", { class: "proj-settings-empty" },
          UI.ikon("check-circle"), el("p", {}, "Tidak ada tindakan tambahan untuk peran akun ini.")));
      }
      panel.replaceChildren(el("div", { class: "proj-settings-grid" }, ...kartu));
    },
  };

  await P.tabsSiap;
  const TAB = Object.assign({ tugas: tabTugas, anggota: tabAnggota, pengaturan: tabPengaturan }, P.tabs);

  // ---------- Tab: kerangka ----------
  function tandaiKotor(kunci) {
    kunci.forEach((k) => kotor.add(k));
    if (dibangun && kunci.includes(tabAktif)) aktifkan(tabAktif);
  }

  function dariHash() {
    const k = location.hash.replace("#", "");
    return URUTAN.includes(k) && document.getElementById("tab-" + k) ? k : "tugas";
  }

  function simpanHashTab(kunci) {
    const url = new URL(location.href);
    if (url.hash !== "#" + kunci) {
      url.hash = kunci;
      history.replaceState(history.state, "", url);
    }
  }

  async function aktifkan(kunci) {
    tabAktif = kunci;
    tablist.querySelectorAll("[role=tab]").forEach((tab) => {
      const aktif = tab.id === "tab-" + kunci;
      tab.setAttribute("aria-selected", String(aktif));
      tab.tabIndex = aktif ? 0 : -1;
    });
    tabpanels.querySelectorAll("[role=tabpanel]").forEach((p) => {
      p.hidden = p.id !== "panel-" + kunci;
    });
    if (kotor.has(kunci)) {
      kotor.delete(kunci);
      await TAB[kunci].render($("panel-" + kunci), ctx);
    }
  }

  function pilihTab(kunci) {
    simpanHashTab(kunci);
    aktifkan(kunci);
  }

  function daftarTabTersedia() {
    return URUTAN.filter((k) => TAB[k] && TAB[k].boleh(ctx));
  }

  function perbaruiJumlahTab() {
    if (tabBadges.has("tugas")) tabBadges.get("tugas").textContent = String(ctx.tugas.length);
    if (tabBadges.has("anggota")) tabBadges.get("anggota").textContent = String(ctx.anggota.length);
  }

  function bangunTabs() {
    const tersedia = daftarTabTersedia();
    tabBadges.clear();
    tablist.replaceChildren(...tersedia.map((k) => {
      const jumlah = (k === "tugas" || k === "anggota")
        ? el("span", { class: "tab-count" }, String(k === "tugas" ? ctx.tugas.length : ctx.anggota.length))
        : null;
      if (jumlah) tabBadges.set(k, jumlah);
      const tab = el("button", {
        role: "tab", type: "button", class: "tab", id: "tab-" + k,
        "aria-controls": "panel-" + k, "aria-selected": "false", tabindex: "-1",
      }, LABEL_TAB[k], jumlah);
      tab.addEventListener("click", () => {
        pilihTab(k);
      });
      return tab;
    }));
    tabpanels.replaceChildren(...tersedia.map((k) =>
      el("div", { role: "tabpanel", id: "panel-" + k, class: "tabpanel", "aria-labelledby": "tab-" + k, tabindex: "0", hidden: "" })));

    if (!dibangun) {
      tablist.addEventListener("keydown", (e) => {
        const tabs = [...tablist.querySelectorAll("[role=tab]")];
        const i = tabs.indexOf(document.activeElement);
        if (i < 0) return;
        let j = null;
        if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
        else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") j = 0;
        else if (e.key === "End") j = tabs.length - 1;
        if (j === null) return;
        e.preventDefault();
        tabs[j].focus();
        pilihTab(tabs[j].id.replace("tab-", ""));
      });
      window.addEventListener("hashchange", () => {
        const kunci = dariHash();
        simpanHashTab(kunci);
        aktifkan(kunci);
      });
    }

    tabsWrap.hidden = false;
    dibangun = true;
  }

  // ---------- Muat data ----------
  async function muatUtama() {
    const [{ project, anggota }, { tugas }] = await Promise.all([
      api("/api/projects/" + id),
      api("/api/projects/" + id + "/tasks"),
    ]);
    ctx.project = project;
    ctx.anggota = anggota;
    ctx.tugas = tugas;
    if (project.hari_ini) ctx.hariIni = project.hari_ini;
    statusMuat.replaceChildren();
    tampilHeader();
    if (dibangun) {
      const tersedia = daftarTabTersedia();
      const terpasang = [...tablist.querySelectorAll("[role=tab]")].map((tab) => tab.id.replace("tab-", ""));
      if (tersedia.length !== terpasang.length || tersedia.some((k, i) => k !== terpasang[i])) {
        bangunTabs();
        tersedia.forEach((k) => kotor.add(k));
        tabAktif = dariHash();
        simpanHashTab(tabAktif);
      }
    }
    tandaiKotor(["tugas", "anggota", "penilaian", "kontribusi", "aktivitas", "pengaturan"]);
  }

  // ---------- Dialog tugas ----------
  const dlgTugas = $("dlgTugas");
  const dlgDetailTugas = $("dlgDetailTugas");
  const judulDlgDetailTugas = $("judulDlgDetailTugas");
  const isiDetailTugas = $("isiDetailTugas");
  let tombolAksiPemicu = null;
  UI.pasangDialog(dlgDetailTugas);
  $("tutupDetailTugas").addEventListener("click", () => dlgDetailTugas.close());
  dlgDetailTugas.addEventListener("close", () => {
    isiDetailTugas.replaceChildren();
    if (tombolAksiPemicu && tombolAksiPemicu.isConnected) tombolAksiPemicu.focus();
    tombolAksiPemicu = null;
  });
  const formTugas = $("formTugas");
  const pesanTugas = $("pesanTugas");
  const simpanTugas = $("simpanTugas");
  const tugasRoadmapDetails = $("tugasRoadmapDetails");
  const daftarTahapProyek = $("daftarTahapProyek");
  const tugasSubtaskInput = $("tugasSubtaskInput");
  const tugasSubtaskList = $("tugasSubtaskList");
  const btnTambahSubtaskTugas = $("btnTambahSubtaskTugas");
  let editId = null;
  let draftSubtasks = [];

  function renderDraftSubtasks() {
    if (!tugasSubtaskList) return;
    if (!draftSubtasks.length) {
      tugasSubtaskList.replaceChildren();
      return;
    }
    tugasSubtaskList.replaceChildren(
      ...draftSubtasks.map((st, idx) => {
        const cb = el("input", {
          type: "checkbox",
          ...(st.selesai ? { checked: "" } : {}),
          "aria-label": `Tandai selesai: ${st.teks}`,
        });
        cb.addEventListener("change", () => {
          st.selesai = cb.checked;
        });
        const btnDel = el("button", {
          type: "button",
          class: "icon-btn",
          "aria-label": `Hapus subtask ${st.teks}`,
        }, UI.ikon("x"));
        btnDel.addEventListener("click", () => {
          draftSubtasks.splice(idx, 1);
          renderDraftSubtasks();
        });
        return el("li", { class: "subtask-editor-item" },
          el("label", { class: "subtask-editor-label" }, cb, el("span", {}, st.teks)),
          btnDel);
      })
    );
  }

  function tambahDraftSubtask() {
    if (!tugasSubtaskInput) return;
    const teks = tugasSubtaskInput.value.replace(/\s+/g, " ").trim();
    if (!teks) return;
    if (draftSubtasks.length >= 20) {
      UI.toast("Maksimal 20 subtask per tugas.", "warning");
      return;
    }
    draftSubtasks.push({ id: `st-${Date.now()}-${draftSubtasks.length + 1}`, teks: teks.slice(0, 160), selesai: false });
    tugasSubtaskInput.value = "";
    renderDraftSubtasks();
    tugasSubtaskInput.focus();
  }

  if (btnTambahSubtaskTugas) {
    btnTambahSubtaskTugas.addEventListener("click", tambahDraftSubtask);
  }
  if (tugasSubtaskInput) {
    tugasSubtaskInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        tambahDraftSubtask();
      }
    });
  }

  function bukaDialogTugas(t) {
    editId = t ? t.id : null;
    draftSubtasks = t && Array.isArray(t.subtasks)
      ? t.subtasks.map((s, idx) => ({ id: s.id || `st-${idx + 1}`, teks: String(s.teks || ""), selesai: Boolean(s.selesai) }))
      : [];
    formTugas.reset();
    if (tugasSubtaskInput) tugasSubtaskInput.value = "";
    renderDraftSubtasks();
    UI.bersihkanGalat(formTugas);
    pesanTugas.replaceChildren();
    formTugas.elements.pic_id.replaceChildren(
      el("option", { value: "" }, "Pilih PIC..."),
      ...ctx.anggota.map((a) => el("option", { value: String(a.id) }, a.nama)));
    if (daftarTahapProyek) {
      const tahapUnik = [...new Set(ctx.tugas.map((item) => String(item.tahap || "").trim()).filter(Boolean))];
      daftarTahapProyek.replaceChildren(...tahapUnik.map((nama) => el("option", { value: nama })));
    }
    const adaMetaRoadmap = Boolean(
      t && (t.tahap || t.urutan_tahap || t.tanggal_mulai || (Array.isArray(t.prasyarat_tahap) && t.prasyarat_tahap.length))
    );
    if (tugasRoadmapDetails) {
      tugasRoadmapDetails.open = adaMetaRoadmap || viewTugas === "roadmap";
    }
    if (t) {
      formTugas.elements.judul.value = t.judul;
      formTugas.elements.deskripsi.value = t.deskripsi;
      formTugas.elements.pic_id.value = String(t.pic_id);
      formTugas.elements.bobot.value = t.bobot;
      formTugas.elements.deadline.value = t.deadline || "";
      if (formTugas.elements.tahap) formTugas.elements.tahap.value = t.tahap || "";
      if (formTugas.elements.urutan_tahap) formTugas.elements.urutan_tahap.value = t.urutan_tahap ? String(t.urutan_tahap) : "";
      if (formTugas.elements.tanggal_mulai) formTugas.elements.tanggal_mulai.value = t.tanggal_mulai || "";
      if (formTugas.elements.prasyarat_tahap) {
        formTugas.elements.prasyarat_tahap.value = Array.isArray(t.prasyarat_tahap) && t.prasyarat_tahap.length
          ? t.prasyarat_tahap.join(", ")
          : "";
      }
    }
    $("judulDlgTugas").textContent = t ? "Ubah tugas" : "Tambah tugas";
    simpanTugas.textContent = t ? "Simpan perubahan" : "Tambah tugas";
    dlgTugas.showModal();
    formTugas.elements.judul.focus();
  }

  UI.pasangDialog(dlgTugas);
  $("batalTugas").addEventListener("click", () => dlgTugas.close());
  $("tutupTugas").addEventListener("click", () => dlgTugas.close());

  formTugas.addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.bersihkanGalat(formTugas);
    pesanTugas.replaceChildren();

    const data = Object.fromEntries(new FormData(formTugas));
    const galat = {};
    if (!data.judul.trim()) galat.judul = "Judul tugas wajib diisi.";
    if (!data.pic_id) galat.pic_id = "Pilih penanggung jawab tugas.";
    const bobot = Number(data.bobot);
    if (data.bobot === "" || !Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
      galat.bobot = "Bobot harus bilangan bulat 1 sampai 10.";
    }
    const urutanRaw = String(data.urutan_tahap || "").trim();
    const urutanNum = urutanRaw ? Number(urutanRaw) : null;
    if (urutanRaw && (!Number.isInteger(urutanNum) || urutanNum < 1 || urutanNum > 15)) {
      galat.urutan_tahap = "Urutan tahap harus bilangan bulat 1 sampai 15.";
    }
    const mulaiStr = String(data.tanggal_mulai || "").trim();
    const dlStr = String(data.deadline || "").trim();
    if (mulaiStr && dlStr && mulaiStr > dlStr) {
      galat.tanggal_mulai = "Tanggal mulai tidak boleh melewati deadline.";
    }
    const parsedDeps = parsePrasyaratTeks(data.prasyarat_tahap);
    if (parsedDeps === null) {
      galat.prasyarat_tahap = "Prasyarat tahap harus berupa nomor tahap 1 sampai 15.";
    } else if (urutanNum && parsedDeps.some((p) => p >= urutanNum)) {
      galat.prasyarat_tahap = "Prasyarat tahap harus merujuk tahap sebelumnya.";
    }
    if (Object.keys(galat).length) {
      if (tugasRoadmapDetails && (galat.tahap || galat.urutan_tahap || galat.tanggal_mulai || galat.prasyarat_tahap)) {
        tugasRoadmapDetails.open = true;
      }
      UI.tampilGalat(formTugas, galat);
      return;
    }

    if (tugasSubtaskInput && tugasSubtaskInput.value.trim()) {
      tambahDraftSubtask();
    }

    const payload = {
      judul: data.judul,
      deskripsi: data.deskripsi,
      pic_id: data.pic_id,
      bobot: data.bobot,
      deadline: dlStr,
      tahap: String(data.tahap || "").trim(),
      urutan_tahap: urutanNum,
      tanggal_mulai: mulaiStr,
      prasyarat_tahap: parsedDeps || [],
      subtasks: draftSubtasks.map((s) => ({ id: s.id, teks: s.teks, selesai: Boolean(s.selesai) })),
    };

    UI.sibuk(simpanTugas, true);
    try {
      const url = `/api/projects/${id}/tasks` + (editId ? "/" + editId : "");
      await api(url, { method: editId ? "PATCH" : "POST", body: payload });
      dlgTugas.close();
      UI.toast(editId ? "Perubahan tugas disimpan." : `Tugas "${data.judul.trim()}" ditambahkan.`, "success");
      await muatUtama();
    } catch (err) {
      const kolom = PETA_GALAT_TUGAS[err.message];
      if (kolom) {
        if (tugasRoadmapDetails && ["tahap", "urutan_tahap", "tanggal_mulai", "prasyarat_tahap"].includes(kolom)) {
          tugasRoadmapDetails.open = true;
        }
        UI.tampilGalat(formTugas, { [kolom]: err.message });
      } else {
        alertDi(pesanTugas, err.message);
      }
    } finally {
      UI.sibuk(simpanTugas, false);
    }
  });

  // ---------- Dialog Bantu Bagi Tugas (AI & Template Lokal) ----------
  const dlgAiTugas = $("dlgAiTugas");
  const pesanAiTugas = $("pesanAiTugas");
  const aiPromptInput = $("aiPromptInput");
  const aiPromptCount = $("aiPromptCount");
  const aiDepthChips = $("aiDepthChips");
  const aiStyleChips = $("aiStyleChips");
  const aiStartDate = $("aiStartDate");
  const aiDateSpanNote = $("aiDateSpanNote");
  const btnGenerateAi = $("btnGenerateAi");
  const aiStatusNote = $("aiStatusNote");
  const aiTemplateBtns = $("aiTemplateBtns");
  const aiDraftSection = $("aiDraftSection");
  const aiDraftTitle = $("aiDraftTitle");
  const aiStrategyNote = $("aiStrategyNote");
  const aiLoadSummary = $("aiLoadSummary");
  const aiDraftList = $("aiDraftList");
  const btnAiViewRoadmap = $("btnAiViewRoadmap");
  const btnAiViewPeta = $("btnAiViewPeta");
  const btnAiViewEdit = $("btnAiViewEdit");
  const btnSalinWaAi = $("btnSalinWaAi");
  const simpanAiTugas = $("simpanAiTugas");

  let aiDrafts = [];
  let aiDepthAktif = "standar";
  let aiStyleAktif = "tahap";
  let aiViewAktif = "roadmap";
  let aiSumberAktif = "";
  let aiStrategyAktif = "";
  let aiConfigured = false;

  function perbaruiInfoRentangAi() {
    if (!aiDateSpanNote) return;
    const mulai = aiStartDate && aiStartDate.value ? aiStartDate.value : ctx.hariIni;
    const dl = ctx.project && ctx.project.deadline ? ctx.project.deadline : null;
    if (dl) {
      const durasi = selisihHariInklusif(mulai, dl);
      aiDateSpanNote.textContent = durasi
        ? `s.d. ${formatTanggalPendek(dl)} (${durasi} hari)`
        : `Deadline proyek: ${formatTanggalPendek(dl)}`;
    } else {
      aiDateSpanNote.textContent = "Rentang otomatis 14 hari (deadline proyek belum diatur)";
    }
  }

  function renderRingkasanBebanAi() {
    if (!aiLoadSummary) return;
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const mapBeban = new Map(anggotaList.map((a) => [a.id, { nama: a.nama, tugas: 0, bobot: 0 }]));
    for (const d of aiDrafts) {
      if (!d.checked) continue;
      const hit = mapBeban.get(d.pic_id);
      if (hit) {
        hit.tugas += 1;
        hit.bobot += Number.isFinite(Number(d.bobot)) ? Math.max(0, Number(d.bobot)) : 0;
      }
    }
    aiLoadSummary.replaceChildren(
      ...[...mapBeban.values()].map((b) =>
        el("span", { class: "ai-load-chip" }, el("strong", {}, b.nama), `${b.tugas} tugas · bobot ${b.bobot}`)
      )
    );
  }

  function sinkronTombolSimpanAi() {
    if (!simpanAiTugas) return;
    const terpilih = aiDrafts.filter((d) => d.checked).length;
    simpanAiTugas.disabled = terpilih === 0;
    simpanAiTugas.textContent = terpilih > 0 ? `Simpan ${terpilih} tugas & tampilkan roadmap` : "Simpan tugas terpilih";
    if (btnSalinWaAi) btnSalinWaAi.disabled = terpilih === 0;
    renderRingkasanBebanAi();
  }

  function formatRingkasanWhatsapp(sumberItems = null, { ringkasanAlur = null, modeLive = false } = {}) {
    const terpilih = Array.isArray(sumberItems) ? sumberItems : aiDrafts.filter((d) => d.checked);
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const namaMap = new Map(anggotaList.map((a) => [a.id, a.nama]));
    const model = kelompokkanTahapRoadmap(terpilih, { hariIni: ctx.hariIni, namaMap });
    const alur = ringkasanAlur !== null ? String(ringkasanAlur || "").trim() : aiStrategyAktif;

    const lines = [
      "*ROADMAP & PEMBAGIAN TUGAS*",
      `Proyek: ${ctx.project.nama}`,
    ];
    if (model.minDate && model.maxDate) {
      lines.push(`Periode: ${formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true })}`);
    } else if (ctx.project.deadline) {
      lines.push(`Deadline proyek: ${formatTanggalPendek(ctx.project.deadline)}`);
    }
    if (alur) {
      lines.push("");
      lines.push("*Alur Kerja:*");
      lines.push(alur);
    }

    for (const st of model.stages) {
      lines.push("");
      lines.push("────────────────────");
      const judulTahap = st.urutan
        ? `*TAHAP ${st.urutan} — ${st.nama}*`
        : `*${st.nama.toUpperCase()}*`;
      const ketAlur = [];
      if (st.prasyarat.length) ketAlur.push(`Setelah Tahap ${st.prasyarat.join(" & ")}`);
      if (st.paralelDengan.length) ketAlur.push(`Paralel dgn Tahap ${st.paralelDengan.join(", ")}`);
      lines.push(ketAlur.length ? `${judulTahap}\n_(${ketAlur.join(" · ")})_` : judulTahap);

      if (st.mulai || st.selesai) {
        lines.push(`Jadwal: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`);
      }
      if (st.pics.length) {
        lines.push(`PIC: ${st.pics.map((p) => p.nama).join(", ")}`);
      }
      if (modeLive) {
        const meta = STATUS_TAHAP_META[st.status] || STATUS_TAHAP_META.belum_dimulai;
        lines.push(`Progres tahap: ${st.persen}% (${meta.label})`);
      }
      lines.push("");

      st.tasks.forEach((item, idx) => {
        const picNama = item.pic_nama || namaMap.get(Number(item.pic_id)) || "Anggota";
        const parsedGuide = (!item.target_selesai && !item.saran_bukti && item.deskripsi)
          ? parsePanduanTugas(item.deskripsi)
          : null;
        const targetTeks = item.target_selesai || (parsedGuide && parsedGuide.targetSelesai) || "";
        const buktiTeks = item.saran_bukti || (parsedGuide && parsedGuide.saranBukti) || "";
        const statusLive = modeLive ? ` · Progres ${Number(item.persen) || 0}%` : "";

        lines.push(`${idx + 1}. ${item.judul}`);
        lines.push(`   • PIC: ${picNama} · Bobot ${item.bobot}${statusLive}`);
        const rentangItem = formatRentangTanggal(item.tanggal_mulai, item.deadline);
        const rentangStage = formatRentangTanggal(st.mulai, st.selesai);
        if ((item.tanggal_mulai || item.deadline) && (st.tasks.length > 1 || rentangItem !== rentangStage)) {
          lines.push(`   • Jadwal: ${rentangItem}`);
        }
        if (targetTeks) lines.push(`   • Target: ${targetTeks}`);
        if (buktiTeks) lines.push(`   • Bukti: ${buktiTeks}`);
      });
    }

    // Ringkasan beban per anggota di akhir pesan agar mudah dipindai
    const bebanOrang = new Map();
    for (const item of terpilih) {
      const picNama = item.pic_nama || namaMap.get(Number(item.pic_id)) || "Anggota";
      const cur = bebanOrang.get(picNama) || { tugas: 0, bobot: 0 };
      cur.tugas += 1;
      cur.bobot += Number(item.bobot) || 0;
      bebanOrang.set(picNama, cur);
    }
    if (bebanOrang.size) {
      lines.push("");
      lines.push("────────────────────");
      lines.push("*RINGKASAN BEBAN TIM*");
      for (const [nama, stat] of bebanOrang) {
        lines.push(`• ${nama}: ${stat.tugas} tugas (Bobot ${stat.bobot})`);
      }
    }

    return lines.join("\n").trim();
  }

  async function pecahSatuTugasAi(index, tombolBtn) {
    const target = aiDrafts[index];
    if (!target) return;
    if (aiDrafts.length >= 15) {
      pesanAiTugas.replaceChildren(alertGalat("Jumlah pratinjau sudah mencapai batas maksimal 15 tugas."));
      return;
    }
    pesanAiTugas.replaceChildren();
    UI.sibuk(tombolBtn, true);
    try {
      const res = await api(`/api/projects/${id}/tasks/ai-split`, {
        method: "POST",
        body: {
          judul: target.judul,
          deskripsi: target.deskripsi,
          tahap: target.tahap,
          urutan_tahap: target.urutan_tahap,
          prasyarat_tahap: target.prasyarat_tahap,
          bobot: target.bobot,
          tanggal_mulai: target.tanggal_mulai,
          deadline: target.deadline,
          existing_titles: aiDrafts.filter((_, i) => i !== index).map((d) => d.judul),
        },
      });
      const subItems = Array.isArray(res.tasks) ? res.tasks : [];
      if (!subItems.length) return;
      const sisaSlot = Math.max(1, 15 - (aiDrafts.length - 1));
      const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
      const pengganti = subItems.slice(0, sisaSlot).map((t, sIdx) => ({
        checked: true,
        urutan_tahap: t.urutan_tahap || target.urutan_tahap || 1,
        tahap: t.tahap || target.tahap || "",
        prasyarat_tahap: Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : (target.prasyarat_tahap || []),
        judul: t.judul || "",
        langkah: Array.isArray(t.langkah) ? t.langkah : [],
        target_selesai: t.target_selesai || "",
        saran_bukti: t.saran_bukti || "",
        deskripsi: t.deskripsi || "",
        bobot: Math.min(10, Math.max(1, Math.round(Number(t.bobot) || 4))),
        tanggal_mulai: t.tanggal_mulai || target.tanggal_mulai || "",
        deadline: t.deadline || target.deadline || "",
        pic_id: sIdx === 0 ? target.pic_id : anggotaList[(index + sIdx) % anggotaList.length].id,
      }));
      aiDrafts.splice(index, 1, ...pengganti);
      UI.toast(`Tugas dipecah menjadi ${pengganti.length} subtugas spesifik.`, "success");
      renderDraftAi();
    } catch (err) {
      pesanAiTugas.replaceChildren(alertGalat(err.message));
    } finally {
      UI.sibuk(tombolBtn, false);
    }
  }

  function renderModeRoadmapDraft() {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const namaMap = new Map(anggotaList.map((a) => [a.id, a.nama]));
    const terpilih = aiDrafts
      .map((d, idx) => ({ ...d, _draftIdx: idx, pic_nama: namaMap.get(d.pic_id) || "Anggota" }))
      .filter((d) => d.checked);

    if (!terpilih.length) {
      aiDraftList.replaceChildren(el("p", { class: "ai-status-note" }, "Belum ada tugas yang dipilih. Beralih ke Edit detail untuk mencentang tugas."));
      return;
    }

    const model = kelompokkanTahapRoadmap(terpilih, { hariIni: ctx.hariIni, namaMap });
    const parts = [];
    const mini = buatMiniLinimasa(model, { prefixId: "rm-draft-stage", modeDraft: true });
    if (mini) parts.push(mini);

    const nodes = model.stages.map((st, idx) => {
      const isLast = idx === model.stages.length - 1;
      const taskCards = st.tasks.map((d) => {
        const stepsEl =
          Array.isArray(d.langkah) && d.langkah.length
            ? el("ol", { class: "ai-map-steps" }, ...d.langkah.map((s) => el("li", {}, s)))
            : d.deskripsi
              ? el("p", { class: "ai-status-note" }, d.deskripsi)
              : null;

        let btnPecah = null;
        if (aiConfigured && aiDrafts.length < 15) {
          btnPecah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Pecah lagi (AI)");
          btnPecah.addEventListener("click", () => pecahSatuTugasAi(d._draftIdx, btnPecah));
        }

        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(d.pic_nama) : "";
        const infoFoot = el(
          "div",
          { class: "ai-map-foot-info" },
          d.target_selesai ? el("span", {}, el("strong", {}, "Target selesai: "), d.target_selesai) : null,
          d.saran_bukti ? el("span", {}, el("strong", {}, "Bukti: "), d.saran_bukti) : null
        );

        return el(
          "div",
          { class: "ai-map-task" },
          el(
            "div",
            { class: "ai-map-task-head" },
            el("div", { class: "ai-map-task-title" }, d.judul),
            el(
              "div",
              { class: "ai-map-task-meta" },
              el("span", { class: "kanban-pic" },
                el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisial(d.pic_nama || "?")),
                d.pic_nama),
              el("span", {}, `· Bobot ${d.bobot}`),
              d.tanggal_mulai || d.deadline ? el("span", {}, `· ${formatRentangTanggal(d.tanggal_mulai, d.deadline)}`) : null
            )
          ),
          stepsEl,
          d.target_selesai || d.saran_bukti || btnPecah ? el("div", { class: "ai-map-foot" }, infoFoot, btnPecah) : null
        );
      });

      return el("li", { class: "rm-stage", id: `rm-draft-stage-${st.key}` },
        el("div", { class: "rm-rail", "aria-hidden": "true" },
          el("span", { class: "rm-node-dot is-draft" }, st.urutan ? String(st.urutan) : "•"),
          !isLast ? el("span", { class: "rm-node-line" }) : null),
        el("section", { class: "rm-stage-card is-draft" },
          el("div", { class: "rm-stage-head" },
            el("div", { class: "rm-stage-title-wrap" },
              st.urutan ? el("span", { class: "rm-stage-num" }, `Tahap ${st.urutan}`) : null,
              el("h3", {}, st.nama)),
            el("span", { class: "rm-stage-count tnum" }, `${st.tasks.length} tugas · bobot ${st.totalBobot}`)),
          el("div", { class: "rm-stage-meta" },
            el("span", { class: "rm-stage-date tnum" },
              UI.ikon("calendar"),
              formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })),
            buatChipPic(st.pics)),
          buatBadgeKeterkaitanTahap(st, { modeDraft: true }),
          el("div", { class: "ai-member-tasks" }, ...taskCards)));
    });

    parts.push(el("ol", { class: "rm-timeline is-compact" }, ...nodes));
    aiDraftList.replaceChildren(el("div", { class: "rm-wrap" }, ...parts));
  }

  function renderModePetaKerja() {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const perAnggota = new Map(anggotaList.map((a) => [a.id, { nama: a.nama, items: [] }]));
    aiDrafts.forEach((d, idx) => {
      if (!d.checked) return;
      const bucket = perAnggota.get(d.pic_id) || { nama: "Anggota", items: [] };
      bucket.items.push({ d, idx });
      perAnggota.set(d.pic_id, bucket);
    });

    const cards = [];
    for (const [, grup] of perAnggota) {
      if (!grup.items.length) continue;
      const sorted = [...grup.items].sort((a, b) =>
        (Number(a.d.urutan_tahap) || 999) - (Number(b.d.urutan_tahap) || 999) ||
        String(a.d.deadline || "9999").localeCompare(String(b.d.deadline || "9999"))
      );
      const totalBobot = sorted.reduce((acc, x) => acc + (Number(x.d.bobot) || 0), 0);
      const taskCards = sorted.map(({ d, idx }) => {
        const stepsEl =
          Array.isArray(d.langkah) && d.langkah.length
            ? el("ol", { class: "ai-map-steps" }, ...d.langkah.map((s) => el("li", {}, s)))
            : d.deskripsi
              ? el("p", { class: "ai-status-note" }, d.deskripsi)
              : null;

        let btnPecah = null;
        if (aiConfigured && aiDrafts.length < 15) {
          btnPecah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Pecah lagi (AI)");
          btnPecah.addEventListener("click", () => pecahSatuTugasAi(idx, btnPecah));
        }

        const infoFoot = el(
          "div",
          { class: "ai-map-foot-info" },
          d.target_selesai ? el("span", {}, el("strong", {}, "Target selesai: "), d.target_selesai) : null,
          d.saran_bukti ? el("span", {}, el("strong", {}, "Bukti: "), d.saran_bukti) : null
        );
        const tagTahap = d.urutan_tahap && d.tahap
          ? `T${d.urutan_tahap} · ${d.tahap}`
          : d.tahap || (d.urutan_tahap ? `Tahap ${d.urutan_tahap}` : "");

        return el(
          "div",
          { class: "ai-map-task" },
          el(
            "div",
            { class: "ai-map-task-head" },
            el("div", { class: "ai-map-task-title" }, tagTahap ? el("span", { class: "ai-tahap-badge" }, tagTahap) : null, d.judul),
            el(
              "div",
              { class: "ai-map-task-meta" },
              el("span", {}, `Bobot ${d.bobot}`),
              d.tanggal_mulai || d.deadline ? el("span", {}, `· ${formatRentangTanggal(d.tanggal_mulai, d.deadline)}`) : null
            )
          ),
          stepsEl,
          d.target_selesai || d.saran_bukti || btnPecah ? el("div", { class: "ai-map-foot" }, infoFoot, btnPecah) : null
        );
      });

      cards.push(
        el(
          "section",
          { class: "ai-member-card" },
          el("div", { class: "ai-member-card-head" }, el("strong", {}, grup.nama), el("span", {}, `${sorted.length} tugas · bobot ${totalBobot}`)),
          el("div", { class: "ai-member-tasks" }, ...taskCards)
        )
      );
    }

    if (!cards.length) {
      aiDraftList.replaceChildren(el("p", { class: "ai-status-note" }, "Belum ada tugas yang dipilih. Beralih ke Edit detail untuk mencentang tugas."));
      return;
    }
    aiDraftList.replaceChildren(el("div", { class: "ai-map-grid" }, ...cards));
  }

  function renderModeEditDetail() {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];

    aiDraftList.replaceChildren(
      ...aiDrafts.map((d, idx) => {
        const cb = el("input", {
          type: "checkbox",
          class: "ai-draft-check",
          "aria-label": `Pilih tugas ${idx + 1}`,
        });
        cb.checked = d.checked;

        const inpJudul = el("input", {
          type: "text",
          class: "input ai-draft-title",
          maxlength: "150",
          "aria-label": `Judul tugas ${idx + 1}`,
        });
        inpJudul.value = d.judul;
        inpJudul.addEventListener("input", () => {
          d.judul = inpJudul.value;
        });

        const inpUrutan = el("input", {
          type: "number",
          class: "input",
          min: "1",
          max: "15",
          inputmode: "numeric",
          placeholder: "Tahap #",
          title: "Urutan tahap (1–15)",
          "aria-label": `Urutan tahap tugas ${idx + 1}`,
        });
        inpUrutan.value = d.urutan_tahap ? String(d.urutan_tahap) : "";
        inpUrutan.addEventListener("input", () => {
          const n = Number(inpUrutan.value);
          d.urutan_tahap = inpUrutan.value.trim() === "" ? null : (Number.isInteger(n) ? n : d.urutan_tahap);
        });

        const inpTahap = el("input", {
          type: "text",
          class: "input",
          maxlength: "60",
          placeholder: "Nama tahap (mis. Riset)",
          title: "Nama tahap roadmap",
          "aria-label": `Nama tahap tugas ${idx + 1}`,
        });
        inpTahap.value = d.tahap || "";
        inpTahap.addEventListener("input", () => {
          d.tahap = inpTahap.value;
        });

        const inpPrasyarat = el("input", {
          type: "text",
          class: "input",
          maxlength: "30",
          placeholder: "Prasyarat (mis. 1)",
          title: "Nomor tahap prasyarat, pisahkan koma",
          "aria-label": `Prasyarat tahap tugas ${idx + 1}`,
        });
        inpPrasyarat.value = Array.isArray(d.prasyarat_tahap) && d.prasyarat_tahap.length ? d.prasyarat_tahap.join(", ") : "";
        inpPrasyarat.addEventListener("input", () => {
          const parsed = parsePrasyaratTeks(inpPrasyarat.value);
          d.prasyarat_raw = inpPrasyarat.value;
          if (parsed !== null) d.prasyarat_tahap = parsed;
        });

        const selPic = el(
          "select",
          { class: "input", "aria-label": `PIC tugas ${idx + 1}` },
          ...anggotaList.map((a) => el("option", { value: String(a.id) }, a.nama))
        );
        selPic.value = String(d.pic_id);
        selPic.addEventListener("change", () => {
          d.pic_id = Number(selPic.value);
          renderRingkasanBebanAi();
        });

        const inpBobot = el("input", {
          type: "number",
          class: "input",
          min: "1",
          max: "10",
          inputmode: "numeric",
          "aria-label": `Bobot tugas ${idx + 1}`,
          title: "Bobot 1–10",
        });
        inpBobot.value = String(d.bobot);
        inpBobot.addEventListener("input", () => {
          d.bobot = Number(inpBobot.value);
          renderRingkasanBebanAi();
        });

        const inpMulai = el("input", {
          type: "date",
          class: "input",
          title: "Tanggal mulai",
          "aria-label": `Tanggal mulai tugas ${idx + 1}`,
        });
        inpMulai.value = d.tanggal_mulai || "";
        inpMulai.addEventListener("change", () => {
          d.tanggal_mulai = inpMulai.value || "";
        });

        const inpDeadline = el("input", {
          type: "date",
          class: "input",
          title: "Deadline",
          "aria-label": `Deadline tugas ${idx + 1}`,
        });
        inpDeadline.value = d.deadline || "";
        inpDeadline.addEventListener("change", () => {
          d.deadline = inpDeadline.value || "";
        });

        const inpDesk = el("textarea", {
          class: "input ai-draft-desc",
          rows: "3",
          maxlength: "1800",
          placeholder: "Langkah kerja, target selesai, dan saran bukti...",
          "aria-label": `Deskripsi tugas ${idx + 1}`,
        });
        inpDesk.value = d.deskripsi || "";
        inpDesk.addEventListener("input", () => {
          d.deskripsi = inpDesk.value;
        });

        let footRow = null;
        if (aiConfigured && aiDrafts.length < 15) {
          const btnPecah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Pecah lagi (AI)");
          btnPecah.addEventListener("click", () => pecahSatuTugasAi(idx, btnPecah));
          footRow = el("div", { class: "ai-draft-foot-row" }, btnPecah);
        }

        const labeled = (lbl, ctrl) => el("label", { class: "ai-mini-field" }, el("span", {}, lbl), ctrl);
        const row = el(
          "div",
          { class: "ai-draft-item" + (d.checked ? "" : " is-unchecked") },
          el("div", { class: "ai-draft-top" }, cb, inpJudul),
          el("div", { class: "ai-draft-stage-row" },
            labeled("Urutan", inpUrutan),
            labeled("Tahap", inpTahap),
            labeled("Prasyarat", inpPrasyarat)),
          inpDesk,
          el("div", { class: "ai-draft-meta-4" },
            labeled("PIC", selPic),
            labeled("Bobot", inpBobot),
            labeled("Mulai", inpMulai),
            labeled("Deadline", inpDeadline)),
          footRow
        );
        cb.addEventListener("change", () => {
          d.checked = cb.checked;
          row.classList.toggle("is-unchecked", !d.checked);
          sinkronTombolSimpanAi();
        });
        return row;
      })
    );
  }

  function renderDraftAi() {
    if (!aiDraftList || !aiDraftSection) return;
    aiDraftSection.hidden = aiDrafts.length === 0;
    if (aiDraftTitle) aiDraftTitle.textContent = `Pratinjau roadmap & tugas — ${aiSumberAktif} (${aiDrafts.length})`;
    if (aiStrategyNote) {
      aiStrategyNote.textContent = aiStrategyAktif;
      aiStrategyNote.hidden = !aiStrategyAktif;
    }
    if (btnAiViewRoadmap) btnAiViewRoadmap.setAttribute("aria-pressed", String(aiViewAktif === "roadmap"));
    if (btnAiViewPeta) btnAiViewPeta.setAttribute("aria-pressed", String(aiViewAktif === "peta"));
    if (btnAiViewEdit) btnAiViewEdit.setAttribute("aria-pressed", String(aiViewAktif === "edit"));

    if (aiViewAktif === "roadmap") renderModeRoadmapDraft();
    else if (aiViewAktif === "peta") renderModePetaKerja();
    else renderModeEditDetail();
    sinkronTombolSimpanAi();
  }

  function isiDraftDariDaftar(listTugas, labelSumber, ringkasanAlur = "") {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const beban = anggotaList.map((a) => ({ id: a.id, bobot: 0, tugas: 0, intervals: [], stages: new Set() }));

    // Time-Aware Load Balancing: seimbangkan bobot sekaligus hindari penumpukan jadwal di tahap/rentang waktu yang sama
    const normalized = (listTugas || []).map((t, idx) => ({
      idx,
      checked: true,
      urutan_tahap: Number.isInteger(Number(t.urutan_tahap)) && Number(t.urutan_tahap) >= 1 ? Number(t.urutan_tahap) : null,
      tahap: t.tahap || "",
      prasyarat_tahap: Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : [],
      judul: t.judul || "",
      langkah: Array.isArray(t.langkah) ? t.langkah : [],
      target_selesai: t.target_selesai || "",
      saran_bukti: t.saran_bukti || "",
      deskripsi: t.deskripsi || "",
      bobot: Math.min(10, Math.max(1, Math.round(Number(t.bobot) || 5))),
      tanggal_mulai: t.tanggal_mulai || "",
      deadline: t.deadline || "",
      pic_id: anggotaList[0].id,
    }));
    const orderByWeight = [...normalized].sort((a, b) => b.bobot - a.bobot || a.idx - b.idx);
    for (const item of orderByWeight) {
      let best = beban[0];
      let bestScore = Infinity;
      let bestOverlap = Infinity;
      for (const candidate of beban) {
        let overlap = 0;
        for (const iv of candidate.intervals) {
          if (rentangTumpangTindih(item.tanggal_mulai, item.deadline, iv.start, iv.end)) overlap += 1;
        }
        if (item.urutan_tahap && candidate.stages.has(item.urutan_tahap)) overlap += 1;
        const score = candidate.bobot + overlap * 3;
        if (
          score < bestScore ||
          (score === bestScore && overlap < bestOverlap) ||
          (score === bestScore && overlap === bestOverlap && candidate.tugas < best.tugas)
        ) {
          best = candidate;
          bestScore = score;
          bestOverlap = overlap;
        }
      }
      item.pic_id = best.id;
      best.bobot += item.bobot;
      best.tugas += 1;
      if (item.tanggal_mulai || item.deadline) {
        best.intervals.push({ start: item.tanggal_mulai || item.deadline, end: item.deadline || item.tanggal_mulai });
      }
      if (item.urutan_tahap) best.stages.add(item.urutan_tahap);
    }

    aiDrafts = normalized;
    aiSumberAktif = labelSumber;
    aiStrategyAktif = String(ringkasanAlur || "").trim();
    aiViewAktif = "roadmap";
    renderDraftAi();
  }

  async function muatTemplateAi() {
    if (!aiTemplateBtns) return;
    const mulaiVal = aiStartDate && aiStartDate.value ? aiStartDate.value : "";
    const qs = mulaiVal ? `?tanggal_mulai=${encodeURIComponent(mulaiVal)}` : "";
    const res = await api(`/api/projects/${id}/tasks/ai-templates${qs}`);
    aiConfigured = Boolean(res.ai_configured);
    if (aiStatusNote) {
      aiStatusNote.textContent = aiConfigured
        ? "Asisten AI aktif (batas 12×/jam per akun)."
        : "Asisten AI belum dikonfigurasi di server — gunakan template lokal di bawah.";
    }
    if (btnGenerateAi) btnGenerateAi.disabled = !aiConfigured;
    if (Array.isArray(res.templates)) {
      aiTemplateBtns.replaceChildren(
        ...res.templates.map((tpl) => {
          const btn = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, tpl.nama);
          btn.title = tpl.ringkas || "";
          btn.addEventListener("click", () => {
            pesanAiTugas.replaceChildren();
            if (!tpl.tasks || !tpl.tasks.length) {
              pesanAiTugas.replaceChildren(alertGalat("Semua tugas dari template ini sudah ada di proyek."));
              return;
            }
            isiDraftDariDaftar(tpl.tasks, `Template ${tpl.nama}`, tpl.ringkasan_alur || "");
          });
          return btn;
        })
      );
    }
  }

  async function bukaDialogAiTugas() {
    if (!dlgAiTugas) return;
    pesanAiTugas.replaceChildren();
    aiDrafts = [];
    aiStrategyAktif = "";
    if (aiDraftSection) aiDraftSection.hidden = true;
    sinkronTombolSimpanAi();

    const defaultPrompt = String(ctx.project.deskripsi || ctx.project.nama || "").trim().slice(0, 600);
    if (aiPromptInput) {
      aiPromptInput.value = defaultPrompt;
      if (aiPromptCount) aiPromptCount.textContent = `${defaultPrompt.length}/600`;
    }
    if (aiStartDate) {
      aiStartDate.value = ctx.hariIni || new Date().toISOString().slice(0, 10);
    }
    perbaruiInfoRentangAi();
    if (aiStatusNote) aiStatusNote.textContent = "Memuat opsi...";
    if (aiTemplateBtns) aiTemplateBtns.replaceChildren();
    dlgAiTugas.showModal();

    try {
      await muatTemplateAi();
    } catch (err) {
      if (aiStatusNote) aiStatusNote.textContent = "";
      pesanAiTugas.replaceChildren(alertGalat(err.message));
    }
  }

  if (dlgAiTugas) {
    UI.pasangDialog(dlgAiTugas);
    $("batalAiTugas").addEventListener("click", () => dlgAiTugas.close());
    $("tutupAiTugas").addEventListener("click", () => dlgAiTugas.close());
    if (aiPromptInput && aiPromptCount) {
      aiPromptInput.addEventListener("input", () => {
        aiPromptCount.textContent = `${aiPromptInput.value.length}/600`;
      });
    }
    if (aiStartDate) {
      aiStartDate.addEventListener("change", () => {
        perbaruiInfoRentangAi();
        muatTemplateAi().catch(() => {});
      });
    }
    if (aiDepthChips) {
      aiDepthChips.querySelectorAll("[data-depth]").forEach((btn) => {
        btn.addEventListener("click", () => {
          aiDepthAktif = btn.dataset.depth;
          aiDepthChips.querySelectorAll("[data-depth]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        });
      });
    }
    if (aiStyleChips) {
      aiStyleChips.querySelectorAll("[data-gaya]").forEach((btn) => {
        btn.addEventListener("click", () => {
          aiStyleAktif = btn.dataset.gaya;
          aiStyleChips.querySelectorAll("[data-gaya]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        });
      });
    }
    if (btnAiViewRoadmap) {
      btnAiViewRoadmap.addEventListener("click", () => {
        if (aiViewAktif === "roadmap") return;
        aiViewAktif = "roadmap";
        renderDraftAi();
      });
    }
    if (btnAiViewPeta) {
      btnAiViewPeta.addEventListener("click", () => {
        if (aiViewAktif === "peta") return;
        aiViewAktif = "peta";
        renderDraftAi();
      });
    }
    if (btnAiViewEdit) {
      btnAiViewEdit.addEventListener("click", () => {
        if (aiViewAktif === "edit") return;
        aiViewAktif = "edit";
        renderDraftAi();
      });
    }
    if (btnSalinWaAi) {
      btnSalinWaAi.addEventListener("click", () => {
        const teks = formatRingkasanWhatsapp();
        salinTeks(teks, "Roadmap & pembagian tugas disalin untuk WhatsApp.");
      });
    }
    if (btnGenerateAi) {
      btnGenerateAi.addEventListener("click", async () => {
        pesanAiTugas.replaceChildren();
        const deskripsi = (aiPromptInput ? aiPromptInput.value : "").trim();
        const tanggal_mulai = aiStartDate && aiStartDate.value ? aiStartDate.value : "";
        UI.sibuk(btnGenerateAi, true);
        try {
          const res = await api(`/api/projects/${id}/tasks/ai-plan`, {
            method: "POST",
            body: { deskripsi, kedalaman: aiDepthAktif, gaya: aiStyleAktif, tanggal_mulai },
          });
          isiDraftDariDaftar(res.tasks || [], "Saran AI", res.ringkasan_alur || "");
        } catch (err) {
          pesanAiTugas.replaceChildren(alertGalat(err.message));
        } finally {
          UI.sibuk(btnGenerateAi, false);
        }
      });
    }
    if (simpanAiTugas) {
      simpanAiTugas.addEventListener("click", async () => {
        pesanAiTugas.replaceChildren();
        const terpilih = aiDrafts.filter((d) => d.checked);
        if (!terpilih.length) return;
        const payload = [];
        for (let i = 0; i < terpilih.length; i++) {
          const item = terpilih[i];
          const judul = String(item.judul || "").trim();
          const bobot = Number(item.bobot);
          if (!judul) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Judul wajib diisi.`));
            return;
          }
          if (!Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Bobot harus bilangan bulat 1–10.`));
            return;
          }
          const mulaiStr = String(item.tanggal_mulai || "").trim();
          const dlStr = String(item.deadline || "").trim();
          if (mulaiStr && dlStr && mulaiStr > dlStr) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Tanggal mulai tidak boleh melewati deadline.`));
            return;
          }
          const urutanNum = item.urutan_tahap ? Number(item.urutan_tahap) : null;
          if (urutanNum !== null && (!Number.isInteger(urutanNum) || urutanNum < 1 || urutanNum > 15)) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Urutan tahap harus 1–15.`));
            return;
          }
          const parsedDeps = item.prasyarat_raw !== undefined
            ? parsePrasyaratTeks(item.prasyarat_raw)
            : parsePrasyaratTeks(item.prasyarat_tahap);
          if (parsedDeps === null) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Format prasyarat tahap tidak valid.`));
            return;
          }
          if (urutanNum && parsedDeps.some((p) => p >= urutanNum)) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Prasyarat tahap harus merujuk tahap sebelumnya.`));
            return;
          }
          const langkahSubtasks = Array.isArray(item.langkah)
            ? item.langkah
                .map((s, idx) => ({ id: `st-${idx + 1}`, teks: String(s || "").trim().slice(0, 160), selesai: false }))
                .filter((s) => s.teks)
                .slice(0, 20)
            : [];
          payload.push({
            judul,
            deskripsi: String(item.deskripsi || "").trim(),
            pic_id: Number(item.pic_id),
            bobot,
            deadline: dlStr,
            tahap: String(item.tahap || "").trim(),
            urutan_tahap: urutanNum,
            tanggal_mulai: mulaiStr,
            prasyarat_tahap: parsedDeps,
            subtasks: langkahSubtasks,
          });
        }

        UI.sibuk(simpanAiTugas, true);
        try {
          const res = await api(`/api/projects/${id}/tasks/batch`, {
            method: "POST",
            body: { tasks: payload, roadmap_ringkasan: aiStrategyAktif || "" },
          });
          dlgAiTugas.close();
          viewTugas = "roadmap";
          simpanViewTugas("roadmap");
          UI.toast(`${res.count || payload.length} tugas berhasil ditambahkan ke Roadmap.`, "success");
          await muatUtama();
        } catch (err) {
          pesanAiTugas.replaceChildren(alertGalat(err.message));
        } finally {
          UI.sibuk(simpanAiTugas, false);
        }
      });
    }
  }

  // ---------- Dialog edit proyek ----------
  const dlgEditProyek = $("dlgEditProyek");
  const formEditProyek = $("formEditProyek");
  const pesanEditProyek = $("pesanEditProyek");
  const simpanEditProyek = $("simpanEditProyek");
  const btnEditProyekEl = $("btnEditProyek");

  async function muatOpsiMatkulEdit(currentCourseId, currentKode, currentNama) {
    const sel = formEditProyek && formEditProyek.elements.course_id;
    if (!sel) return;
    let courses = [];
    try {
      const res = await api("/api/projects/courses");
      courses = Array.isArray(res && res.courses) ? res.courses : [];
    } catch {
      courses = [];
    }
    const opts = [el("option", { value: "" }, "Belum dipilih")];
    const hasActiveMatch = currentCourseId && courses.some((c) => Number(c.id) === Number(currentCourseId));
    for (const c of courses) {
      const label = [c.kode, c.nama].filter(Boolean).join(" — ") || `Mata kuliah #${c.id}`;
      opts.push(el("option", { value: String(c.id) }, label));
    }
    if (currentCourseId && !hasActiveMatch) {
      const fallbackLabel = [currentKode, currentNama].filter(Boolean).join(" — ") || "Mata kuliah tersimpan";
      opts.push(el("option", { value: String(currentCourseId) }, `${fallbackLabel} (nonaktif)`));
    }
    sel.replaceChildren(...opts);
    sel.value = currentCourseId ? String(currentCourseId) : "";
  }

  async function bukaDialogEditProyek() {
    if (!dlgEditProyek || !formEditProyek || !ctx.project) return;
    formEditProyek.reset();
    UI.bersihkanGalat(formEditProyek);
    pesanEditProyek.replaceChildren();
    formEditProyek.elements.nama.value = ctx.project.nama || "";
    formEditProyek.elements.deskripsi.value = ctx.project.deskripsi || "";
    formEditProyek.elements.deadline.value = ctx.project.deadline || "";
    dlgEditProyek.showModal();
    formEditProyek.elements.nama.focus();
    await muatOpsiMatkulEdit(ctx.project.course_id, ctx.project.course_kode, ctx.project.course_nama);
  }

  if (dlgEditProyek && formEditProyek) {
    UI.pasangDialog(dlgEditProyek);
    $("batalEditProyek").addEventListener("click", () => dlgEditProyek.close());
    $("tutupEditProyek").addEventListener("click", () => dlgEditProyek.close());
    if (btnEditProyekEl) {
      btnEditProyekEl.addEventListener("click", () => {
        bukaDialogEditProyek();
      });
    }

    formEditProyek.addEventListener("submit", async (e) => {
      e.preventDefault();
      UI.bersihkanGalat(formEditProyek);
      pesanEditProyek.replaceChildren();

      const nama = formEditProyek.elements.nama.value.trim();
      const deskripsi = formEditProyek.elements.deskripsi.value.trim();
      const deadline = formEditProyek.elements.deadline.value.trim();
      const courseRaw = formEditProyek.elements.course_id.value;

      const galat = {};
      if (!nama) galat.nama = "Nama proyek wajib diisi.";
      else if (nama.length > 100) galat.nama = "Nama proyek maksimal 100 karakter.";
      if (deskripsi.length > 2000) galat.deskripsi = "Deskripsi proyek maksimal 2000 karakter.";
      if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
        galat.deadline = "Deadline harus berformat YYYY-MM-DD.";
      }
      if (Object.keys(galat).length) {
        UI.tampilGalat(formEditProyek, galat);
        return;
      }

      UI.sibuk(simpanEditProyek, true);
      try {
        await api(`/api/projects/${id}`, {
          method: "PATCH",
          body: {
            nama,
            deskripsi,
            deadline,
            course_id: courseRaw ? Number(courseRaw) : null,
          },
        });
        dlgEditProyek.close();
        UI.toast("Perubahan proyek disimpan.", "success");
        await muatUtama();
        if (typeof Topbar.dashboard === "function") {
          Topbar.dashboard(true).catch(() => {});
        }
      } catch (err) {
        const kolom = PETA_GALAT_PROYEK[err.message];
        if (kolom) UI.tampilGalat(formEditProyek, { [kolom]: err.message });
        else alertDi(pesanEditProyek, err.message);
      } finally {
        UI.sibuk(simpanEditProyek, false);
      }
    });
  }

  // ---------- Dialog hapus proyek ----------
  const dlgHapusProyek = $("dlgHapusProyek");
  const formHapusProyek = $("formHapusProyek");
  const pesanHapusProyek = $("pesanHapusProyek");
  const infoHapusProyek = $("infoHapusProyek");
  const grupKonfirmasiNama = $("grupKonfirmasiNamaProyek");
  const labelNamaKonfirmasi = $("labelNamaKonfirmasiProyek");
  const inputKonfirmasiNama = $("inputKonfirmasiNamaProyek");
  const btnKonfirmasiHapus = $("konfirmasiHapusProyek");
  const btnBukaHapusProyek = $("btnBukaHapusProyek");

  let perluKetikNamaHapus = false;

  function sinkronTombolHapusProyek() {
    if (!btnKonfirmasiHapus) return;
    if (!perluKetikNamaHapus) {
      btnKonfirmasiHapus.disabled = false;
      return;
    }
    const target = String((ctx.project && ctx.project.nama) || "").trim();
    const typed = String((inputKonfirmasiNama && inputKonfirmasiNama.value) || "").trim();
    btnKonfirmasiHapus.disabled = !target || typed !== target;
  }

  function bukaDialogHapusProyek() {
    if (!dlgHapusProyek || !formHapusProyek || !ctx.project) return;
    if (dlgEditProyek && dlgEditProyek.open) dlgEditProyek.close();
    formHapusProyek.reset();
    pesanHapusProyek.replaceChildren();

    const p = ctx.project;
    const jmlAnggota = ctx.anggota.length;
    const jmlTugas = ctx.tugas.length;
    perluKetikNamaHapus = jmlAnggota > 1 || jmlTugas > 0;

    if (perluKetikNamaHapus) {
      infoHapusProyek.textContent =
        `Proyek "${p.nama}" saat ini memiliki ${jmlAnggota} anggota dan ${jmlTugas} tugas. ` +
        `Seluruh tugas, log progres, diskusi, penilaian, dan kode undangan akan dihapus permanen dan tidak bisa dikembalikan.`;
      labelNamaKonfirmasi.textContent = `"${p.nama}"`;
      inputKonfirmasiNama.placeholder = p.nama;
      grupKonfirmasiNama.hidden = false;
    } else {
      infoHapusProyek.textContent =
        `Proyek "${p.nama}" belum memiliki tugas atau anggota lain. Proyek ini akan dihapus permanen dan tidak bisa dikembalikan.`;
      grupKonfirmasiNama.hidden = true;
    }

    sinkronTombolHapusProyek();
    dlgHapusProyek.showModal();
    if (perluKetikNamaHapus) inputKonfirmasiNama.focus();
    else $("batalHapusProyek").focus();
  }

  if (dlgHapusProyek && formHapusProyek) {
    UI.pasangDialog(dlgHapusProyek);
    $("batalHapusProyek").addEventListener("click", () => dlgHapusProyek.close());
    $("tutupHapusProyek").addEventListener("click", () => dlgHapusProyek.close());
    if (btnBukaHapusProyek) {
      btnBukaHapusProyek.addEventListener("click", bukaDialogHapusProyek);
    }
    if (inputKonfirmasiNama) {
      inputKonfirmasiNama.addEventListener("input", sinkronTombolHapusProyek);
    }

    formHapusProyek.addEventListener("submit", async (e) => {
      e.preventDefault();
      pesanHapusProyek.replaceChildren();
      if (perluKetikNamaHapus) {
        const target = String((ctx.project && ctx.project.nama) || "").trim();
        const typed = String(inputKonfirmasiNama.value || "").trim();
        if (typed !== target) {
          alertDi(pesanHapusProyek, "Nama proyek belum sesuai. Ketik persis seperti judul proyek untuk menghapus.");
          inputKonfirmasiNama.focus();
          return;
        }
      }

      UI.sibuk(btnKonfirmasiHapus, true);
      try {
        await api(`/api/projects/${id}`, { method: "DELETE" });
        formHapusProyek.reset();
        dlgHapusProyek.close();
        try {
          sessionStorage.removeItem("kontribusiq-dashboard-cache");
        } catch {
          // Abaikan jika sessionStorage tidak tersedia.
        }
        UI.toast("Proyek berhasil dihapus.", "success");
        location.replace("/proyek-saya.html");
      } catch (err) {
        alertDi(pesanHapusProyek, err.message);
        UI.sibuk(btnKonfirmasiHapus, false);
        sinkronTombolHapusProyek();
      }
    });
  }

  // ---------- Dialog anggota ----------
  const dlgAnggota = $("dlgAnggota");
  const formAnggota = $("formAnggota");
  const pesanAnggota = $("pesanAnggota");
  const simpanAnggota = $("simpanAnggota");

  function bukaDialogAnggota() {
    formAnggota.reset();
    UI.bersihkanGalat(formAnggota);
    pesanAnggota.replaceChildren();
    dlgAnggota.showModal();
    formAnggota.elements.email.focus();
  }

  UI.pasangDialog(dlgAnggota);
  $("batalAnggota").addEventListener("click", () => dlgAnggota.close());
  $("tutupAnggota").addEventListener("click", () => dlgAnggota.close());

  formAnggota.addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.bersihkanGalat(formAnggota);
    pesanAnggota.replaceChildren();

    const data = Object.fromEntries(new FormData(formAnggota));
    if (!data.email.trim()) {
      UI.tampilGalat(formAnggota, { email: "Email anggota wajib diisi." });
      return;
    }

    UI.sibuk(simpanAnggota, true);
    try {
      const hasil = await api(`/api/projects/${id}/members`, { method: "POST", body: data });
      dlgAnggota.close();
      UI.toast(`${hasil.anggota.nama} berhasil ditambahkan.`, "success");
      await muatUtama();
    } catch (err) {
      const kolom = PETA_GALAT_ANGGOTA[err.message];
      if (kolom) UI.tampilGalat(formAnggota, { [kolom]: err.message });
      else alertDi(pesanAnggota, err.message);
    } finally {
      UI.sibuk(simpanAnggota, false);
    }
  });

  // ---------- Arsip, Keluar Proyek, Ekspor .ics, Keluarkan Anggota, Alih Ketua ----------
  pasangActionMenu($("projOverflowWrap"), $("btnProjOverflow"), $("projOverflowMenu"));

  const btnArsipProyekEl = $("btnArsipProyek");
  if (btnArsipProyekEl) {
    btnArsipProyekEl.addEventListener("click", async () => {
      tutupSemuaActionMenu();
      const arsip = isArchived();
      const ok = await UI.konfirmasi({
        judul: arsip ? "Buka kembali arsip proyek?" : "Arsipkan proyek ini?",
        pesan: arsip
          ? "Proyek akan kembali aktif dan tugas, progres, anggota, serta penilaian bisa diubah lagi."
          : "Proyek akan dikunci menjadi hanya-baca (portofolio & riwayat nilai tetap tersimpan). Kode undangan aktif akan dinonaktifkan.",
        labelYa: arsip ? "Ya, buka kembali" : "Ya, arsipkan proyek",
        bahaya: false,
      });
      if (!ok) return;
      UI.sibuk(btnArsipProyekEl, true);
      try {
        const res = await api(`/api/projects/${id}/archive`, {
          method: "PATCH",
          body: { archived: !arsip },
        });
        try { sessionStorage.removeItem("kontribusiq-dashboard-cache"); } catch {}
        UI.toast(res.message || (arsip ? "Proyek dibuka kembali." : "Proyek diarsipkan."), "success");
        await muatUtama();
      } catch (err) {
        UI.toast(err.message || "Gagal memperbarui status arsip proyek.", "error");
      } finally {
        UI.sibuk(btnArsipProyekEl, false);
      }
    });
  }

  const btnKeluarProyekEl = $("btnKeluarProyek");
  if (btnKeluarProyekEl) {
    btnKeluarProyekEl.addEventListener("click", async () => {
      tutupSemuaActionMenu();
      const tugasAktifSaya = ctx.tugas.filter((t) => t.pic_id === user.id && t.status !== "selesai");
      if (tugasAktifSaya.length > 0) {
        UI.toast(
          `Kamu masih menjadi PIC pada ${tugasAktifSaya.length} tugas aktif. Minta ketua mengalihkan PIC terlebih dahulu sebelum keluar.`,
          "warning"
        );
        return;
      }
      const ok = await UI.konfirmasi({
        judul: "Keluar dari proyek ini?",
        pesan: `Kamu akan keluar dari proyek "${ctx.project ? ctx.project.nama : ""}" dan tidak lagi memiliki akses ke proyek ini.`,
        labelYa: "Ya, keluar proyek",
        bahaya: true,
      });
      if (!ok) return;
      UI.sibuk(btnKeluarProyekEl, true);
      try {
        await api(`/api/projects/${id}/members/me`, { method: "DELETE" });
        try { sessionStorage.removeItem("kontribusiq-dashboard-cache"); } catch {}
        UI.toast("Berhasil keluar dari proyek.", "success");
        location.replace("/proyek-saya.html");
      } catch (err) {
        UI.toast(err.message || "Gagal keluar dari proyek.", "error");
        UI.sibuk(btnKeluarProyekEl, false);
      }
    });
  }

  const btnEksporIcsProyekEl = $("btnEksporIcsProyek");
  if (btnEksporIcsProyekEl) {
    btnEksporIcsProyekEl.addEventListener("click", () => {
      tutupSemuaActionMenu();
      if (!window.K || typeof K.eksporIcs !== "function") {
        UI.toast("Fitur ekspor kalender tidak tersedia.", "error");
        return;
      }
      const events = [];
      if (ctx.project && ctx.project.deadline) {
        events.push({
          uid: `proj-${ctx.project.id}-deadline`,
          tanggal: ctx.project.deadline,
          judul: `[Proyek] ${ctx.project.nama}`,
          deskripsi: ctx.project.deskripsi || `Deadline proyek ${ctx.project.nama}`,
        });
      }
      for (const t of ctx.tugas) {
        if (!t.deadline) continue;
        events.push({
          uid: `proj-${ctx.project.id}-task-${t.id}`,
          tanggal: t.deadline,
          judul: `[${ctx.project.nama}] ${t.judul}`,
          deskripsi: `PIC: ${t.pic_nama} · Bobot: ${t.bobot} · Status: ${(STATUS_TUGAS[t.status] && STATUS_TUGAS[t.status].label) || t.status}`,
        });
      }
      if (!events.length) {
        UI.toast("Belum ada tanggal deadline untuk diekspor.", "info");
        return;
      }
      const slug = String(ctx.project.nama || "proyek").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "proyek";
      K.eksporIcs(`jadwal-${slug}.ics`, events);
      UI.toast(`${events.length} jadwal deadline diekspor ke file .ics.`, "success");
    });
  }

  const dlgKeluarkan = $("dlgKeluarkanAnggota");
  const formKeluarkan = $("formKeluarkanAnggota");
  const pesanKeluarkan = $("pesanKeluarkan");
  const simpanKeluarkan = $("simpanKeluarkan");
  const blokAlihPic = $("blokAlihPicKeluarkan");
  const daftarTugasKeluarkan = $("daftarTugasKeluarkan");
  const selectPenggantiPic = $("selectPenggantiPic");
  let targetAnggotaKeluar = null;

  function bukaDialogKeluarkanAnggota(anggota) {
    if (!dlgKeluarkan || !formKeluarkan) return;
    targetAnggotaKeluar = anggota;
    pesanKeluarkan.replaceChildren();
    const tugasAktif = ctx.tugas.filter((t) => t.pic_id === anggota.id && t.status !== "selesai");
    $("infoKeluarkan").textContent = `Yakin ingin mengeluarkan ${anggota.nama} (${anggota.email}) dari proyek ini?`;
    if (tugasAktif.length > 0) {
      blokAlihPic.hidden = false;
      $("ringkasanTugasKeluarkan").textContent = `${anggota.nama} masih menjadi PIC untuk ${tugasAktif.length} tugas aktif. Pilih pengganti PIC sebelum mengeluarkan.`;
      daftarTugasKeluarkan.replaceChildren(
        ...tugasAktif.map((t) => el("li", {}, `${t.judul} (${t.persen}%)`))
      );
      const kandidat = ctx.anggota.filter((a) => a.id !== anggota.id);
      selectPenggantiPic.replaceChildren(
        ...kandidat.map((k) => el("option", { value: String(k.id) }, `${k.nama}${k.peran_proyek === "ketua" ? " (Ketua)" : ""}`))
      );
      selectPenggantiPic.required = true;
    } else {
      blokAlihPic.hidden = true;
      daftarTugasKeluarkan.replaceChildren();
      selectPenggantiPic.replaceChildren();
      selectPenggantiPic.required = false;
    }
    dlgKeluarkan.showModal();
  }

  if (dlgKeluarkan && formKeluarkan) {
    UI.pasangDialog(dlgKeluarkan);
    $("batalKeluarkan").addEventListener("click", () => dlgKeluarkan.close());
    $("tutupKeluarkan").addEventListener("click", () => dlgKeluarkan.close());
    formKeluarkan.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!targetAnggotaKeluar) return;
      pesanKeluarkan.replaceChildren();
      const body = {};
      if (!blokAlihPic.hidden) {
        if (!selectPenggantiPic.value) {
          alertDi(pesanKeluarkan, "Pilih PIC pengganti terlebih dahulu.");
          return;
        }
        body.reassign_to = Number(selectPenggantiPic.value);
      }
      UI.sibuk(simpanKeluarkan, true);
      try {
        const res = await api(`/api/projects/${id}/members/${targetAnggotaKeluar.id}`, {
          method: "DELETE",
          body,
        });
        dlgKeluarkan.close();
        const extra = res.reassigned_tasks ? ` (${res.reassigned_tasks} tugas dialihkan)` : "";
        UI.toast(`${targetAnggotaKeluar.nama} dikeluarkan dari proyek${extra}.`, "success");
        await muatUtama();
      } catch (err) {
        alertDi(pesanKeluarkan, err.message);
      } finally {
        UI.sibuk(simpanKeluarkan, false);
      }
    });
  }

  const dlgAlihKetua = $("dlgAlihKetua");
  const formAlihKetua = $("formAlihKetua");
  const pesanAlihKetua = $("pesanAlihKetua");
  const simpanAlihKetua = $("simpanAlihKetua");
  const selectKetuaBaru = $("selectKetuaBaru");

  function bukaDialogAlihKetua(preselectId) {
    if (!dlgAlihKetua || !formAlihKetua || !selectKetuaBaru) return;
    pesanAlihKetua.replaceChildren();
    const kandidat = ctx.anggota.filter((a) => a.peran_proyek !== "ketua");
    if (!kandidat.length) {
      UI.toast("Tambahkan anggota lain terlebih dahulu sebelum mengalihkan ketua.", "info");
      return;
    }
    selectKetuaBaru.replaceChildren(
      el("option", { value: "" }, "Pilih ketua pengganti..."),
      ...kandidat.map((k) => el("option", { value: String(k.id) }, `${k.nama} (${k.email})`))
    );
    if (preselectId) selectKetuaBaru.value = String(preselectId);
    dlgAlihKetua.showModal();
    selectKetuaBaru.focus();
  }

  if (dlgAlihKetua && formAlihKetua) {
    UI.pasangDialog(dlgAlihKetua);
    $("batalAlihKetua").addEventListener("click", () => dlgAlihKetua.close());
    $("tutupAlihKetua").addEventListener("click", () => dlgAlihKetua.close());
    formAlihKetua.addEventListener("submit", async (e) => {
      e.preventDefault();
      pesanAlihKetua.replaceChildren();
      const newLeaderId = Number(selectKetuaBaru.value);
      if (!newLeaderId) {
        alertDi(pesanAlihKetua, "Pilih anggota yang akan menjadi ketua baru.");
        selectKetuaBaru.focus();
        return;
      }
      UI.sibuk(simpanAlihKetua, true);
      try {
        const res = await api(`/api/projects/${id}/leader`, {
          method: "PATCH",
          body: { new_leader_id: newLeaderId },
        });
        dlgAlihKetua.close();
        try { sessionStorage.removeItem("kontribusiq-dashboard-cache"); } catch {}
        UI.toast(`Jabatan ketua dialihkan ke ${res.leader.nama}.`, "success");
        await muatUtama();
      } catch (err) {
        alertDi(pesanAlihKetua, err.message);
      } finally {
        UI.sibuk(simpanAlihKetua, false);
      }
    });
  }

  // ---------- Mulai ----------
  async function mulai() {
    if (!id) {
      statusMuat.replaceChildren(alertGalat("Proyek tidak ditemukan."));
      return;
    }
    try {
      await muatUtama();
    } catch (e) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => {
        statusMuat.replaceChildren();
        mulai();
      });
      statusMuat.replaceChildren(alertGalat(e.message, ulang));
      return;
    }
    bangunTabs();
    const tabAwal = dariHash();
    simpanHashTab(tabAwal);
    aktifkan(tabAwal);
    if (ctx.project.peran_proyek === "ketua" && action === "add-task") bukaDialogTugas(null);
    if (ctx.project.peran_proyek === "ketua" && action === "invite") bukaDialogAnggota();
  }

  mulai();
})();
}
// @kq-page-end
