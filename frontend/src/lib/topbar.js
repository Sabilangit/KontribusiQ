/* Shell aplikasi: sidebar + header.
   Dipakai: const user = await Topbar.pasang({ aktif: "dashboard", konteks: ["Semua proyek", "Mahasiswa"] }); */
import { api, bersihkanCacheSesi, el, emitUtEvent, formatTanggal, invalidasiCacheData } from "./app.js";
import { getOptionalRuntimeApi, getRuntimeApi, registerRuntimeApi } from "./runtime-api.js";

(() => {
  const UI = getRuntimeApi("UI");
  const norm = (p) => String(p || "").replace(/\.html$/, "");
  const LABEL_PERAN = { mahasiswa: "Mahasiswa", dosen: "Dosen", ketua: "Ketua", admin: "Admin" };
  const LABEL_RUANG = {
    mahasiswa: "Ruang mahasiswa",
    ketua: "Ruang mahasiswa",
    dosen: "Dosen pengampu",
    admin: "Administrasi sistem",
  };
  const KONTEKS_AWAL = {
    mahasiswa: ["Semua proyek", "Mahasiswa"],
    ketua: ["Proyek yang dikelola", "Mahasiswa"],
    dosen: ["Semua proyek", "Akses pemantauan"],
    admin: ["Administrasi sistem", "Data pengguna"],
  };
  const DASH = { kunci: "dashboard", href: "/dashboard", ikon: "layout-dashboard" };
  const PROFIL = {
    kunci: "profil",
    teks: "Profil Saya",
    href: "/profil",
    ikon: "user",
  };
  const PROFIL_ADMIN = {
    ...PROFIL,
    teks: "Profil Admin",
  };
  const MENU = {
    mahasiswa: [
      { ...DASH, teks: "Dashboard" },
      { kunci: "proyek", teks: "Proyek Saya", href: "/proyek", ikon: "folder-kanban" },
      { kunci: "tugas", teks: "Tugas Kelompok", href: "/tugas-saya", ikon: "clipboard-check" },
      { kunci: "tugas-individu", teks: "Tugas Individu", href: "/tugas-individu", ikon: "check-square" },
    ],
    ketua: [
      { ...DASH, teks: "Dashboard" },
      { kunci: "proyek", teks: "Proyek Saya", href: "/proyek", ikon: "folder-kanban" },
      { kunci: "tugas", teks: "Tugas Kelompok", href: "/tugas-saya", ikon: "clipboard-check" },
      { kunci: "tugas-individu", teks: "Tugas Individu", href: "/tugas-individu", ikon: "check-square" },
    ],
    dosen: [
      { ...DASH, teks: "Dashboard" },
      { kunci: "proyek", teks: "Daftar Proyek", href: "/daftar-proyek", ikon: "folder-kanban" },
      { kunci: "mahasiswa", teks: "Daftar Mahasiswa", href: "/daftar-proyek?view=mahasiswa", ikon: "users" },
      { kunci: "laporan", teks: "Laporan Kontribusi", href: "/laporan", ikon: "file-chart" },
    ],
    admin: [
      { ...DASH, teks: "Dashboard Admin" },
      { kunci: "admin", teks: "Kelola Pengguna", href: "/admin", ikon: "users" },
      { kunci: "mata-kuliah", teks: "Kelola Mata Kuliah", href: "/mata-kuliah", ikon: "book-open" },
      { kunci: "proyek", teks: "Daftar Proyek", href: "/daftar-proyek", ikon: "folder-kanban" },
      { kunci: "laporan", teks: "Laporan Kontribusi", href: "/laporan", ikon: "file-chart" },
      { kunci: "hak-akses", teks: "Kelola Hak Akses", href: "/hak-akses", ikon: "shield" },
    ],
  };
  const NOTIF = { kunci: "notifikasi", teks: "Notifikasi", href: "/notifikasi", ikon: "bell" };
  const JENIS_PENGINGAT = {
    terlambat: ["Terlambat", "badge-error"],
    segera: ["Segera", "badge-warning"],
    tanpa_pembaruan: ["Perlu update", ""],
  };

  let judulEl = null;
  let subEl = null;
  let hitungEl = null;
  let belEl = null;
  let cacheDash = null;
  let cacheNotif = null;
  let activeUserId = null;
  let activeUserObj = null;
  let feedbackDlgCtrl = null;

  const SHELL_KEY = "kontribusiq-shell-v1";
  const DASH_KEY = "kontribusiq-dash-v1";
  const WIPE_KEY = "kontribusiq-wipe-v1";
  const NOTIF_READ_PREFIX = "kontribusiq-notif-read-v1-";
  const SHELL_TTL_MS = 5 * 60 * 1000;

  // Semua peran punya lonceng pengingat, termasuk admin.
  function punyaPengingat(peranNavigasi, user) {
    return peranNavigasi === "mahasiswa" || peranNavigasi === "ketua" ||
      peranNavigasi === "admin" || user.role === "dosen" || user.role === "admin";
  }

  function notifKey(n) {
    if (!n || typeof n !== "object") return "";
    if (n.event_id) return `ev:${n.event_id}`;
    if (n.sumber === "tugas_individu") {
      return `ind:${n.individual_task_id || ""}:${n.jenis || ""}`;
    }
    return `proj:${n.project_id || ""}:task:${n.task_id || ""}:${n.jenis || ""}`;
  }

  function sinkronNotifDibacaServer(userId, serverKeys) {
    if (!userId || !Array.isArray(serverKeys)) return;
    try {
      const merged = new Set(serverKeys.filter((x) => typeof x === "string"));
      localStorage.setItem(NOTIF_READ_PREFIX + userId, JSON.stringify([...merged]));
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
  }

  function bacaNotifDibaca(userId) {
    if (!userId) return new Set();
    try {
      const raw = localStorage.getItem(NOTIF_READ_PREFIX + userId);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  }

  function tandaiNotifDibaca(userId, daftar) {
    if (!userId) return;
    const set = bacaNotifDibaca(userId);
    daftar.forEach((n) => set.add(notifKey(n)));
    try {
      localStorage.setItem(NOTIF_READ_PREFIX + userId, JSON.stringify([...set]));
    } catch {
      // Abaikan bila localStorage penuh/diblokir.
    }
  }

  // Panel melayang (menu akun, panel pengingat): animasi buka dan tutup lewat atribut data-state.
  // Saat menutup, elemen baru disembunyikan setelah animasi keluar selesai.
  function aturMelayang(elemen, tampil) {
    if (tampil) {
      elemen.hidden = false;
      elemen.setAttribute("data-state", "open");
      return;
    }
    if (elemen.hidden || elemen.getAttribute("data-state") === "closing") return;
    elemen.setAttribute("data-state", "closing");
    const selesai = () => {
      if (elemen.getAttribute("data-state") !== "closing") return;
      elemen.hidden = true;
      elemen.removeAttribute("data-state");
    };
    elemen.addEventListener("animationend", selesai, { once: true });
    const kurangiGerak = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(selesai, kurangiGerak ? 0 : 280);
  }

  function hitungBelumDibaca(notifikasi, userId = activeUserId) {
    if (!Array.isArray(notifikasi) || !notifikasi.length) return 0;
    const dibaca = bacaNotifDibaca(userId);
    if (!dibaca.size) return notifikasi.length;
    return notifikasi.filter((n) => !dibaca.has(notifKey(n))).length;
  }
  const DASH_TTL_MS = 60 * 1000;
  const WIPE_TTL_MS = 4000;
  let wipeEl = null;
  let wipeLabelEl = null;
  let wipeListenersReady = false;
  let shellNodes = [];
  let wadahAsli = null;
  let wipeNavigating = false;

  function bacaStore(kunci) {
    try {
      const raw = sessionStorage.getItem(kunci);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function tulisStore(kunci, nilai) {
    try {
      sessionStorage.setItem(kunci, JSON.stringify(nilai));
    } catch {
      // Abaikan bila quota penuh atau storage diblokir.
    }
  }

  function hapusCacheSesi() {
    try {
      sessionStorage.removeItem(SHELL_KEY);
      sessionStorage.removeItem(DASH_KEY);
    } catch {
      // Abaikan bila storage tidak tersedia.
    }
  }

  function bacaShellCache() {
    const item = bacaStore(SHELL_KEY);
    if (!item || !item.user || !item.user.id) return null;
    if (Date.now() - (item.ts || 0) > SHELL_TTL_MS) return null;
    return item;
  }

  function simpanShellCache(user, peranNavigasi, notifCount) {
    const lama = bacaStore(SHELL_KEY);
    const count =
      typeof notifCount === "number"
        ? notifCount
        : lama && lama.user && lama.user.id === user.id && typeof lama.notifCount === "number"
          ? lama.notifCount
          : 0;
    tulisStore(SHELL_KEY, { user, peranNavigasi, notifCount: count, ts: Date.now() });
  }

  function dashboardCache() {
    const item = bacaStore(DASH_KEY);
    if (!item || !item.data) return null;
    if (activeUserId && item.userId !== activeUserId) return null;
    if (Date.now() - (item.ts || 0) > DASH_TTL_MS) return null;
    return item.data;
  }

  function hapusCacheDashboard() {
    cacheDash = null;
    cacheNotif = null;
    try {
      sessionStorage.removeItem(DASH_KEY);
    } catch {
      // Abaikan bila storage tidak tersedia.
    }
  }

  function h(tag, attrs = {}, ...anak) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else e.setAttribute(k, v);
    }
    for (const a of anak) if (a) e.append(a);
    return e;
  }

  function isSafeInternalPath(raw) {
    if (typeof raw !== "string" || !raw.startsWith("/") || /^\/[\/\\]/.test(raw)) return false;
    try {
      return new URL(raw, location.origin).origin === location.origin;
    } catch {
      return false;
    }
  }

  function inisial(nama) {
    const b = String(nama || "").trim().split(/\s+/).filter(Boolean);
    return ((b[0] || "?").charAt(0) + (b[1] || "").charAt(0)).toUpperCase();
  }

  function isiAvatar(elemen, nama, avatarUrl) {
    if (!elemen) return;
    elemen.replaceChildren();
    if (isSafeInternalPath(avatarUrl)) {
      const img = h("img", { class: "avatar-img", src: avatarUrl, alt: "" });
      img.addEventListener("error", () => {
        elemen.replaceChildren(document.createTextNode(inisial(nama)));
      });
      elemen.append(img);
    } else {
      elemen.textContent = inisial(nama);
    }
  }

  function setAvatar(avatarUrl, nama) {
    const namaAktif = nama || (document.querySelector(".side-user strong") && document.querySelector(".side-user strong").textContent) || "?";
    document.querySelectorAll(".side-user .avatar, .appbar-user .avatar, .side-menu .avatar").forEach((node) => {
      isiAvatar(node, namaAktif, avatarUrl);
    });
  }

  // Data dashboard dipakai bersama (lencana lonceng dan halaman dashboard), jadi cukup satu permintaan.
  function dashboard(paksa = false) {
    if (!cacheDash || paksa) {
      cacheDash = fetch("/api/dashboard").then(async (res) => {
        if (res.status === 401) {
          hapusCacheSesi();
          location.href = "/masuk?lanjut=1";
          return new Promise(() => {});
        }
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
          hapusCacheSesi();
          location.href = "/masuk?nonaktif=1";
          return new Promise(() => {});
        }
        if (!res.ok) throw new Error(data.error || "Dashboard gagal dimuat.");
        if (activeUserId) {
          if (Array.isArray(data.notifikasi_dibaca)) {
            sinkronNotifDibacaServer(activeUserId, data.notifikasi_dibaca);
          }
          tulisStore(DASH_KEY, { userId: activeUserId, data, ts: Date.now() });
        }
        const shell = bacaStore(SHELL_KEY);
        if (shell && shell.user && shell.user.id === activeUserId && Array.isArray(data.notifikasi)) {
          simpanShellCache(shell.user, shell.peranNavigasi, hitungBelumDibaca(data.notifikasi, activeUserId));
        }
        return data;
      }).catch((err) => {
        cacheDash = null;
        throw err;
      });
    }
    return cacheDash;
  }

  // Lonceng + panel pengingat memakai endpoint ringan, bukan dashboard penuh.
  // Bentuk data sama (notifikasi + notifikasi_dibaca) dan sinkronisasi status
  // dibaca dari server sama seperti jalur dashboard sebelumnya.
  function notifikasi(paksa = false) {
    if (!cacheNotif || paksa) {
      cacheNotif = fetch("/api/notifications/ringkasan").then(async (res) => {
        if (res.status === 401) {
          hapusCacheSesi();
          location.href = "/masuk?lanjut=1";
          return new Promise(() => {});
        }
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
          hapusCacheSesi();
          location.href = "/masuk?nonaktif=1";
          return new Promise(() => {});
        }
        if (!res.ok) throw new Error(data.error || "Pengingat gagal dimuat.");
        if (activeUserId && Array.isArray(data.notifikasi_dibaca)) {
          sinkronNotifDibacaServer(activeUserId, data.notifikasi_dibaca);
        }
        const shell = bacaStore(SHELL_KEY);
        if (shell && shell.user && shell.user.id === activeUserId && Array.isArray(data.notifikasi)) {
          simpanShellCache(shell.user, shell.peranNavigasi, hitungBelumDibaca(data.notifikasi, activeUserId));
        }
        return data;
      }).catch((err) => {
        cacheNotif = null;
        throw err;
      });
    }
    return cacheNotif;
  }

  function setPengingat(n) {
    if (!belEl || !hitungEl) return;
    hitungEl.textContent = n > 99 ? "99+" : String(n);
    hitungEl.hidden = n <= 0;
    belEl.setAttribute("aria-label", n > 0 ? `Pengingat, ${n} perlu perhatian` : "Pengingat");
  }

  function setKonteks(a, b) {
    if (judulEl) judulEl.textContent = a;
    if (subEl) subEl.textContent = b;
  }

  function buatAlertFeedback(pesan) {
    return h("div", { class: "alert alert-error" },
      UI.ikon("alert-circle", "icon-status"),
      h("p", {}, pesan));
  }

  function siapkanDialogFeedback() {
    if (feedbackDlgCtrl && feedbackDlgCtrl.dlg.isConnected) return feedbackDlgCtrl;

    const KATEGORI = [
      {
        kunci: "bug",
        label: "Bug / Error",
        placeholder: "Jelaskan masalah yang terjadi, di halaman mana, dan langkah untuk mengulangnya...",
      },
      {
        kunci: "saran",
        label: "Saran Fitur",
        placeholder: "Fitur apa yang ingin kamu tambahkan dan bagaimana fitur itu membantumu?",
      },
      {
        kunci: "kritik",
        label: "Kritik & UX",
        placeholder: "Bagian tampilan atau alur mana yang terasa kurang nyaman atau membingungkan?",
      },
      {
        kunci: "lainnya",
        label: "Lainnya",
        placeholder: "Tulis masukan atau catatan lain untuk pengembang KontribusiQ...",
      },
    ];
    const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
    const MAX_FILE_BYTES = 2 * 1024 * 1024;

    let kategoriAktif = "bug";
    let selectedFile = null;

    const judulDlg = h("h2", { id: "judulDlgFeedback" }, "Lapor Bug & Masukan");
    const btnTutup = h("button", { class: "icon-btn", type: "button", "aria-label": "Tutup" }, UI.ikon("x"));
    const leadEl = h("p", { class: "fb-lead" });
    const alertBox = h("div", { class: "fb-alert", role: "alert" });

    const inputSubjek = h("input", {
      class: "input",
      id: "fbSubjek",
      name: "subjek",
      type: "text",
      maxlength: "120",
      autocomplete: "off",
      placeholder: "Contoh: Kalender terpotong saat layar HP",
      required: "",
    });
    const countEl = h("span", { class: "fb-count", "aria-live": "polite" }, "0 / 2000");
    const inputPesan = h("textarea", {
      class: "input",
      id: "fbPesan",
      name: "pesan",
      rows: "4",
      maxlength: "2000",
      placeholder: KATEGORI[0].placeholder,
      required: "",
    });

    const catBtns = KATEGORI.map((item) => {
      const btn = h("button", {
        type: "button",
        class: "fb-cat",
        "aria-pressed": String(item.kunci === kategoriAktif),
      }, item.label);
      btn.addEventListener("click", () => {
        kategoriAktif = item.kunci;
        catBtns.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === kategoriAktif)));
        inputPesan.placeholder = item.placeholder;
      });
      return [item.kunci, btn];
    });

    const inputFile = h("input", {
      class: "fb-file-input",
      id: "fbScreenshot",
      type: "file",
      accept: "image/png,image/jpeg,image/webp",
    });
    const btnPilihFile = h("label", { class: "btn btn-secondary btn-sm fb-file-btn", for: "fbScreenshot" },
      UI.ikon("camera"), "Pilih screenshot");
    const previewImg = h("img", { class: "fb-preview-img", alt: "Pratinjau screenshot laporan" });
    const previewNama = h("strong", {});
    const previewUkuran = h("small", {});
    const btnHapusFile = h("button", { type: "button", class: "icon-btn", "aria-label": "Hapus screenshot" }, UI.ikon("x"));
    const previewBox = h("div", { class: "fb-preview", hidden: "" },
      previewImg,
      h("div", { class: "fb-preview-meta" }, previewNama, previewUkuran),
      btnHapusFile);

    const cbKonteks = h("input", { type: "checkbox", checked: "" });
    const konteksMeta = h("p", { class: "fb-context-meta" });

    const btnBatal = h("button", { class: "btn btn-secondary", type: "button" }, "Batal");
    const btnKirim = h("button", { class: "btn btn-primary", type: "submit" }, "Kirim laporan");

    const form = h("form", { novalidate: "" },
      h("div", { class: "dialog-body" },
        leadEl,
        alertBox,
        h("div", { class: "field" },
          h("span", { class: "field-label" }, "Kategori"),
          h("div", { class: "fb-cats", role: "group", "aria-label": "Pilih kategori laporan" }, ...catBtns.map(([, b]) => b))),
        h("div", { class: "field" },
          h("label", { class: "field-label", for: "fbSubjek" }, "Ringkasan"),
          inputSubjek),
        h("div", { class: "field" },
          h("div", { class: "fb-pesan-head" },
            h("label", { class: "field-label", for: "fbPesan" }, "Detail pesan"),
            countEl),
          inputPesan),
        h("div", { class: "field" },
          h("span", { class: "field-label" }, "Screenshot ", h("span", { class: "opsional" }, "(opsional, maks. 2 MB)")),
          h("div", { class: "fb-file-row" },
            inputFile,
            btnPilihFile,
            h("span", { class: "field-hint" }, "PNG, JPG, atau WEBP — bisa juga langsung tempel (Ctrl+V).")),
          previewBox),
        h("div", { class: "fb-context-box" },
          h("label", { class: "fb-context-label" },
            cbKonteks,
            h("span", {}, "Sertakan info halaman & ukuran layar otomatis")),
          konteksMeta)),
      h("div", { class: "dialog-foot" }, btnBatal, btnKirim));

    const dlg = h("dialog", {
      class: "dialog feedback-dialog",
      "aria-labelledby": "judulDlgFeedback",
      "aria-modal": "true",
    },
      h("div", { class: "dialog-head" }, judulDlg, btnTutup),
      form);

    function hapusLampiran() {
      selectedFile = null;
      inputFile.value = "";
      previewImg.removeAttribute("src");
      previewBox.hidden = true;
    }

    function pilihLampiran(file) {
      alertBox.replaceChildren();
      if (!file) {
        hapusLampiran();
        return;
      }
      if (!ALLOWED_MIME.has(file.type)) {
        hapusLampiran();
        alertBox.replaceChildren(buatAlertFeedback("Format screenshot harus PNG, JPG, atau WEBP."));
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        hapusLampiran();
        alertBox.replaceChildren(buatAlertFeedback("Ukuran screenshot maksimal 2 MB."));
        return;
      }
      selectedFile = file;
      previewNama.textContent = file.name || "screenshot.png";
      previewUkuran.textContent = `${Math.max(1, Math.round(file.size / 1024))} KB`;
      const reader = new FileReader();
      reader.onload = () => {
        if (selectedFile !== file) return;
        if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
          previewImg.src = reader.result;
          previewBox.hidden = false;
        }
      };
      reader.readAsDataURL(file);
    }

    function resetForm() {
      form.reset();
      kategoriAktif = "bug";
      catBtns.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === kategoriAktif)));
      inputPesan.placeholder = KATEGORI[0].placeholder;
      countEl.textContent = "0 / 2000";
      cbKonteks.checked = true;
      alertBox.replaceChildren();
      hapusLampiran();
    }

    function perbaruiKonteks() {
      const emailInfo = activeUserObj && activeUserObj.email ? ` (${activeUserObj.email})` : "";
      leadEl.textContent = `Pesanmu akan langsung dikirim ke pengembang KontribusiQ. Jika perlu tindak lanjut, balasan akan dikirim ke email akunmu${emailInfo}.`;
      const pathStr = `${location.pathname}${location.search || ""}`;
      const layarStr = `${window.innerWidth}×${window.innerHeight}`;
      konteksMeta.textContent = `Halaman: ${pathStr} · Layar: ${layarStr}`;
    }

    inputPesan.addEventListener("input", () => {
      countEl.textContent = `${inputPesan.value.length} / 2000`;
    });
    inputFile.addEventListener("change", () => {
      pilihLampiran(inputFile.files && inputFile.files[0] ? inputFile.files[0] : null);
    });
    btnHapusFile.addEventListener("click", hapusLampiran);
    dlg.addEventListener("paste", (event) => {
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.kind === "file" && ALLOWED_MIME.has(item.type)) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            pilihLampiran(file);
            break;
          }
        }
      }
    });

    function tutupDanReset() {
      resetForm();
      if (dlg.open) dlg.close();
    }
    btnTutup.addEventListener("click", tutupDanReset);
    btnBatal.addEventListener("click", tutupDanReset);
    dlg.addEventListener("cancel", () => resetForm());
    dlg.addEventListener("click", (event) => {
      if (event.target === dlg) tutupDanReset();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      alertBox.replaceChildren();

      const subjek = inputSubjek.value.trim();
      const pesan = inputPesan.value.trim();
      if (subjek.length < 3) {
        alertBox.replaceChildren(buatAlertFeedback("Ringkasan laporan minimal 3 karakter."));
        inputSubjek.focus();
        return;
      }
      if (pesan.length < 10) {
        alertBox.replaceChildren(buatAlertFeedback("Detail pesan minimal 10 karakter agar mudah ditindaklanjuti."));
        inputPesan.focus();
        return;
      }

      const fd = new FormData();
      fd.append("kategori", kategoriAktif);
      fd.append("subjek", subjek);
      fd.append("pesan", pesan);
      if (cbKonteks.checked) {
        fd.append("halaman", `${location.pathname}${location.search || ""}`.slice(0, 200));
        fd.append("viewport", `${window.innerWidth}x${window.innerHeight}`);
        fd.append("perangkat", String(navigator.userAgent || "").slice(0, 250));
      }
      if (selectedFile) {
        fd.append("screenshot", selectedFile, selectedFile.name || "screenshot.png");
      }

      const labelAsli = btnKirim.textContent;
      UI.sibuk(btnKirim, true);
      btnKirim.textContent = "Mengirim...";
      try {
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "X-Requested-With": "fetch" },
          body: fd,
        });
        if (res.status === 401) {
          hapusCacheSesi();
          location.href = "/masuk?lanjut=1";
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
          hapusCacheSesi();
          location.href = "/masuk?nonaktif=1";
          return;
        }
        if (!res.ok) {
          throw new Error(data.error || "Gagal mengirim laporan.");
        }
        resetForm();
        if (dlg.open) dlg.close();
        UI.toast(data.message || "Terima kasih! Laporanmu sudah terkirim.", "success");
      } catch (error) {
        alertBox.replaceChildren(buatAlertFeedback(error.message || "Gagal mengirim laporan."));
      } finally {
        UI.sibuk(btnKirim, false);
        btnKirim.textContent = labelAsli;
      }
    });

    document.body.append(dlg);
    feedbackDlgCtrl = {
      dlg,
      buka() {
        alertBox.replaceChildren();
        perbaruiKonteks();
        if (typeof dlg.showModal === "function" && !dlg.open) {
          dlg.showModal();
        }
        inputSubjek.focus();
      },
    };
    return feedbackDlgCtrl;
  }

  function bukaDialogFeedback() {
    siapkanDialogFeedback().buka();
  }

  function buat(user, aktif, konteks, peranNavigasi) {
    const brand = h("a", { class: "brand", href: "/dashboard", "aria-label": "KontribusiQ, ke dashboard" },
      h("span", { class: "brand-mark", "aria-hidden": "true" },
        h("img", { class: "brand-logo", src: "/logo.svg", alt: "", width: "32", height: "32" })),
      h("span", { class: "brand-text" }, "Kontribusi", h("span", { class: "brand-q" }, "Q")));

    const navigasi = MENU[peranNavigasi] || MENU[user.role] || MENU.mahasiswa;
    const route = new URL(location.href);
    // Item menu hanya aktif bila path dan parameternya sama persis (bukan sekadar satu halaman).
    const cocokMenu = (item) => {
      if (!item.href) return false;
      const target = new URL(item.href, location.origin);
      if (norm(target.pathname) !== norm(route.pathname)) return false;
      if (target.hash && route.hash !== target.hash) return false;
      return ["status", "peran", "focus", "action", "filter", "view", "role"]
        .every((key) => route.searchParams.get(key) === target.searchParams.get(key));
    };
    const tombolCollapse = h("button", {
      class: "icon-btn sidebar-collapse",
      type: "button",
      "aria-label": "Perkecil sidebar",
      "aria-expanded": "true",
      title: "Perkecil sidebar",
    }, UI.ikon("chevron-left"));
    function aturCollapse(ringkas) {
      document.body.classList.toggle("sidebar-collapsed", ringkas);
      tombolCollapse.setAttribute("aria-expanded", String(!ringkas));
      tombolCollapse.setAttribute("aria-label", ringkas ? "Perlebar sidebar" : "Perkecil sidebar");
      tombolCollapse.title = ringkas ? "Perlebar sidebar" : "Perkecil sidebar";
      try {
        localStorage.setItem("kontribusiq-sidebar-collapsed", String(ringkas));
      } catch {}
    }
    let initialCollapsed = false;
    try {
      initialCollapsed = localStorage.getItem("kontribusiq-sidebar-collapsed") === "true";
    } catch {}
    aturCollapse(initialCollapsed);
    tombolCollapse.addEventListener("click", () => {
      aturCollapse(!document.body.classList.contains("sidebar-collapsed"));
    });

    const navItems = navigasi.map((item) => {
      const selected = item.kunci === aktif || cocokMenu(item);
      const entry = h("div", { class: "side-entry" });
      const link = h("a", { class: "side-link", href: item.href, title: item.teks },
        UI.ikon(item.ikon), h("span", { class: "side-link-text" }, item.teks));
      if (selected) link.setAttribute("aria-current", "page");
      entry.append(link);
      return entry;
    });
    // Profil dan Pengingat tidak ada di sidebar (ada di menu akun dan ikon lonceng), tapi tetap halaman yang sah.
    const adaPengingat = punyaPengingat(peranNavigasi, user);
    const halamanLain = [peranNavigasi === "admin" ? PROFIL_ADMIN : PROFIL, ...(adaPengingat ? [NOTIF] : [])];
    const tautanAktif = navigasi.find((item) => item.kunci === aktif) ||
      halamanLain.find((item) => item.kunci === aktif) ||
      navigasi.find((item) => item.href && norm(new URL(item.href, location.origin).pathname) === norm(route.pathname));
    const namaKonteks = tautanAktif ? tautanAktif.teks : "";
    const tutup = h("button", { class: "icon-btn side-close", type: "button", "aria-label": "Tutup menu" }, UI.ikon("x"));
    // Tombol akun (avatar + nama) ada di dasar sidebar; menunya muncul di sebelah kanan (lihat "Menu akun").
    const sideAvatar = h("span", { class: "avatar", "aria-hidden": "true" });
    isiAvatar(sideAvatar, user.nama, user.avatar_url);
    const sidebarBottom = h("div", { class: "sidebar-bottom" });

    const sidebar = h("aside", { class: "sidebar", id: "sidebar", "aria-label": "Menu utama" },
      h("div", { class: "sidebar-top" }, brand, h("div", { class: "sidebar-top-actions" }, tombolCollapse, tutup)),
      peranNavigasi === "ketua" ? null : h("p", { class: "sidebar-label" }, LABEL_RUANG[peranNavigasi] || LABEL_RUANG[user.role] || ""),
      h("nav", { class: "side-nav", "aria-label": "Navigasi utama" }, ...navItems),
      sidebarBottom);

    // Header
    const [kj, ks] = konteks || [LABEL_RUANG[peranNavigasi] || LABEL_RUANG[user.role], namaKonteks || (KONTEKS_AWAL[peranNavigasi] || KONTEKS_AWAL[user.role] || ["", ""])[1]];
    judulEl = h("strong", {}, kj);
    subEl = h("span", {}, ks);
    const menuBtn = h("button", {
      class: "icon-link menu-btn", type: "button", "aria-label": "Buka menu",
      "aria-controls": "sidebar", "aria-expanded": "false",
    }, UI.ikon("menu"));
    const kiri = h("div", { class: "appbar-kiri" },
      menuBtn,
      h("div", { class: "appbar-konteks" }, judulEl, h("span", { "aria-hidden": "true" }, "/"), subEl));

    const aksi = h("div", { class: "appbar-aksi" });
    const tutupCariBtn = h("button", {
      class: "icon-btn app-search-close", type: "button", "aria-label": "Tutup pencarian",
    }, UI.ikon("x"));
    const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
    const tombolCmd = h("button", {
      class: "cmd-trigger app-search-kbd",
      type: "button",
      "aria-label": "Buka Command Palette (Ctrl+K)",
      title: isMac ? "Pencarian cepat (⌘K)" : "Pencarian cepat (Ctrl+K)",
    },
      h("kbd", {}, isMac ? "⌘K" : "Ctrl K"));
    const pencarian = h("div", { class: "app-search" },
      h("div", { class: "app-search-box" },
        h("label", { class: "sr-only", for: "pencarianGlobal" }, "Cari dalam aplikasi"),
        UI.ikon("search"),
        h("input", { class: "app-search-input", id: "pencarianGlobal", type: "search", placeholder: "Cari proyek, tugas, atau menu...", autocomplete: "off" }),
        tombolCmd),
      tutupCariBtn,
      h("div", { class: "app-search-results", id: "hasilPencarian", "aria-live": "polite", hidden: "" }));
    const searchScrim = h("div", { class: "app-search-scrim", hidden: "" });
    const mqSearch = window.matchMedia("(max-width: 639px)");
    const inputCari = pencarian.querySelector("input");
    const hasilCari = pencarian.querySelector(".app-search-results");
    let timerCari = null;
    let reqCari = 0;

    function bukaCari() {
      if (mqSearch.matches) {
        appbar.classList.add("search-open");
        pencarian.classList.add("is-open");
        searchScrim.hidden = false;
      }
      if (inputCari.value.trim().length >= 2 && hasilCari.children.length > 0) {
        hasilCari.hidden = false;
      }
    }
    function tutupCari({ bersihkan = false } = {}) {
      appbar.classList.remove("search-open");
      pencarian.classList.remove("is-open");
      searchScrim.hidden = true;
      hasilCari.hidden = true;
      if (bersihkan) {
        reqCari++;
        inputCari.value = "";
        hasilCari.replaceChildren();
      }
    }

    async function cariGlobal() {
      const q = inputCari.value.trim();
      const idReq = ++reqCari;
      if (q.length < 2) {
        hasilCari.hidden = true;
        hasilCari.replaceChildren();
        return;
      }
      hasilCari.hidden = false;
      hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, "Mencari..."));
      try {
        const data = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then(async (res) => {
          if (res.status === 401) {
            hapusCacheSesi();
            location.href = "/masuk?lanjut=1";
            return null;
          }
          const body = await res.json().catch(() => ({}));
          if (res.status === 403 && body.error === "Akun ini tidak aktif.") {
            hapusCacheSesi();
            location.href = "/masuk?nonaktif=1";
            return null;
          }
          if (!res.ok) throw new Error(body.error || "Pencarian gagal.");
          return body;
        });
        if (!data || idReq !== reqCari || inputCari.value.trim().length < 2) return;
        const results = Array.isArray(data.results) ? data.results : [];
        hasilCari.hidden = false;
        if (!results.length) {
          hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, data.notice || "Tidak ada hasil."));
          return;
        }
        const nodes = results.map((item) => {
          const safeHref = isSafeInternalPath(item.href) ? item.href : "#";
          return h("a", { class: "app-search-result", href: safeHref },
            h("span", { class: "app-search-type" }, item.type),
            h("strong", {}, item.label),
            h("small", {}, item.detail));
        });
        if (data.truncated && data.notice) {
          nodes.push(h("p", { class: "app-search-empty" }, data.notice));
        }
        hasilCari.replaceChildren(...nodes);
      } catch (error) {
        if (idReq !== reqCari) return;
        hasilCari.hidden = false;
        hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, error.message));
      }
    }
    inputCari.addEventListener("focus", bukaCari);
    inputCari.addEventListener("input", () => {
      clearTimeout(timerCari);
      if (inputCari.value.trim().length < 2) {
        reqCari++;
        hasilCari.hidden = true;
        hasilCari.replaceChildren();
        return;
      }
      timerCari = setTimeout(cariGlobal, 350);
    });
    inputCari.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        tutupCari({ bersihkan: true });
        inputCari.blur();
      }
    });
    tutupCariBtn.addEventListener("click", () => {
      tutupCari();
      inputCari.blur();
    });
    searchScrim.addEventListener("click", () => {
      tutupCari();
      inputCari.blur();
    });
    mqSearch.addEventListener("change", () => {
      if (!mqSearch.matches) {
        appbar.classList.remove("search-open");
        pencarian.classList.remove("is-open");
        searchScrim.hidden = true;
      }
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".app-search")) tutupCari();
    });
    aksi.append(pencarian);

    hitungEl = null;
    belEl = null;
    if (punyaPengingat(peranNavigasi, user)) {
      hitungEl = h("span", { class: "count", hidden: "" }, "0");
      belEl = h("button", {
        class: "icon-link", type: "button", "aria-label": "Pengingat",
        "aria-haspopup": "dialog", "aria-expanded": "false", "aria-controls": "panelNotif",
      }, UI.ikon("bell"), hitungEl);
      aksi.append(belEl);
    }

    // ---------- Panel pengingat: geser dari kanan, menimpa konten tanpa menggesernya ----------
    let panelNotif = null;
    let tutupPengingat = () => {};
    if (belEl) {
      const npTutup = h("button", { class: "icon-btn", type: "button", "aria-label": "Tutup pengingat" }, UI.ikon("x"));
      const npSemua = h("button", { class: "btn btn-quiet btn-sm", type: "button" }, "Tandai semua dibaca");
      const npDaftar = h("div", { class: "np-list", "aria-live": "polite" });
      panelNotif = h("aside", { class: "notif-panel", id: "panelNotif", role: "dialog", "aria-label": "Pengingat", hidden: "" },
        h("div", { class: "np-head" }, h("strong", {}, "Pengingat"), h("div", { class: "np-head-aksi" }, npSemua, npTutup)),
        npDaftar,
        h("div", { class: "np-foot" }, h("a", { class: "btn btn-secondary btn-sm", href: "/notifikasi" }, "Lihat semua pengingat")));
      let dataNotif = [];
      const npTerbuka = () => belEl.getAttribute("aria-expanded") === "true";
      const npPesan = (teks) => npDaftar.replaceChildren(h("p", { class: "np-kosong" }, teks));
      function npSinkron() {
        setPengingat(hitungBelumDibaca(dataNotif, user.id));
      }
      function npGambar() {
        const dibaca = bacaNotifDibaca(user.id);
        npSemua.hidden = !dataNotif.some((n) => !dibaca.has(notifKey(n)));
        if (!dataNotif.length) {
          npPesan("Tidak ada pengingat. Semua tugas aman.");
          return;
        }
        npDaftar.replaceChildren(...dataNotif.map((n) => {
          const sudah = dibaca.has(notifKey(n));
          const [label, kelas] = JENIS_PENGINGAT[n.jenis] || JENIS_PENGINGAT.tanpa_pembaruan;
          const href = typeof n.href === "string" && n.href.startsWith("/") && !n.href.startsWith("//")
            ? n.href
            : "/proyek/" + n.project_id;
          const a = h("a", { class: "np-item" + (sudah ? " is-read" : ""), href },
            h("span", { class: ("badge " + kelas).trim() }, label),
            h("span", { class: "np-text" }, n.pesan));
          a.addEventListener("click", () => {
            tandaiNotifDibaca(user.id, [n]);
            npSinkron();
            npAtur(false);
          });
          return a;
        }));
      }
      function npAtur(b) {
        if (b === npTerbuka()) return;
        belEl.setAttribute("aria-expanded", String(b));
        aturMelayang(panelNotif, b);
        if (!b) return;
        aturAkun(false);
        npPesan("Memuat pengingat...");
        npTutup.focus();
        notifikasi()
          .then((d) => {
            dataNotif = Array.isArray(d.notifikasi) ? d.notifikasi : [];
            npGambar();
            npSinkron();
          })
          .catch(() => npPesan("Pengingat gagal dimuat."));
      }
      tutupPengingat = () => npAtur(false);
      belEl.addEventListener("click", () => npAtur(!npTerbuka()));
      npTutup.addEventListener("click", () => {
        npAtur(false);
        belEl.focus();
      });
      npSemua.addEventListener("click", () => {
        tandaiNotifDibaca(user.id, dataNotif);
        npGambar();
        npSinkron();
      });
      document.addEventListener("click", (e) => {
        if (npTerbuka() && !e.target.closest(".notif-panel, [aria-controls=\"panelNotif\"]")) npAtur(false);
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && npTerbuka()) {
          npAtur(false);
          belEl.focus();
        }
      });
    }

    // ---------- Command Palette (Ctrl+K / ⌘K) ----------
    const cmdInput = h("input", {
      class: "cmd-input",
      type: "search",
      role: "combobox",
      "aria-expanded": "true",
      "aria-controls": "cmdPaletteList",
      "aria-autocomplete": "list",
      placeholder: "Ketik halaman, aksi, proyek, atau tugas...",
      autocomplete: "off",
      spellcheck: "false",
      "aria-label": "Cari halaman atau perintah",
    });
    const cmdList = h("div", { id: "cmdPaletteList", class: "cmd-list", role: "listbox", "aria-label": "Hasil perintah" });
    const cmdDialog = h("dialog", { class: "cmd-dialog", "aria-label": "Command Palette" },
      h("div", { class: "cmd-head" },
        UI.ikon("search"),
        cmdInput,
        h("kbd", { class: "cmd-esc" }, "ESC")),
      cmdList,
      h("div", { class: "cmd-foot" },
        h("span", {}, h("kbd", {}, "↑"), h("kbd", {}, "↓"), " pilih"),
        h("span", {}, h("kbd", {}, "↵"), " buka"),
        h("span", {}, h("kbd", {}, "ESC"), " tutup")));

    const itemStatis = [];
    for (const item of [...navigasi, ...halamanLain]) {
      if (item.href) {
        itemStatis.push({
          grup: "Halaman",
          label: item.teks,
          detail: item.href,
          ikon: item.ikon || "arrow-right",
          href: item.href,
        });
      }
    }
    if (user.role === "mahasiswa") {
      itemStatis.push(
        {
          grup: "Aksi cepat",
          label: "Buat proyek baru",
          detail: "Buka formulir proyek baru",
          ikon: "plus",
          aksi: () => window.dispatchEvent(new CustomEvent("kontribusiq:buka-dialog-proyek")),
        },
        {
          grup: "Aksi cepat",
          label: "Gabung proyek via kode",
          detail: "Masukkan kode undangan 6 karakter",
          ikon: "users",
          aksi: () => window.dispatchEvent(new CustomEvent("kontribusiq:buka-dialog-gabung")),
        },
        {
          grup: "Aksi cepat",
          label: "Tambah tugas individu",
          detail: "Catat tugas akademik pribadimu di Tugas Individu",
          ikon: "check-square",
          href: "/tugas-individu?action=add",
        }
      );
    }
    itemStatis.push(
      {
        grup: "Aksi cepat",
        label: "Ganti tema tampilan",
        detail: "Putar tema: Terang, Warm Paper, atau Gelap",
        ikon: "moon",
        aksi: () => {
          if (typeof UI.toggleTheme === "function") UI.toggleTheme();
        },
      },
      {
        grup: "Aksi cepat",
        label: "Buka Panduan Lengkap",
        detail: "Tutorial detail langkah demi langkah untuk semua peran",
        ikon: "book-open",
        href: "/panduan",
      },
      {
        grup: "Aksi cepat",
        label: "Putar Tur Singkat",
        detail: "Tur sorotan interaktif cepat di Dashboard",
        ikon: "info",
        aksi: () => {
          const tour = getOptionalRuntimeApi("Tour");
          if (norm(location.pathname) === "/dashboard" && tour) {
            tour.mulai({ ...user, peranNavigasi }, { paksa: true });
          } else {
            navigasiDenganWipe("/dashboard?tour=1", "Tur Singkat");
          }
        },
      },
      {
        grup: "Aksi cepat",
        label: "Lapor bug / kirim masukan",
        detail: "Kirim laporan bug, saran fitur, atau kritik ke pengembang",
        ikon: "message-square",
        aksi: () => bukaDialogFeedback(),
      },
      {
        grup: "Aksi cepat",
        label: "Perkecil / perlebar sidebar",
        detail: "Ubah lebar panel navigasi kiri",
        ikon: "menu",
        aksi: () => aturCollapse(!document.body.classList.contains("sidebar-collapsed")),
      }
    );

    let cmdItems = [];
    let cmdIdx = 0;
    let cmdTimer = null;
    let cmdReq = 0;
    let cmdLastFocus = null;
    let cmdNavigating = false;

    function syncCmdActive(scroll = false) {
      const items = cmdList.querySelectorAll(".cmd-item");
      items.forEach((elItem, i) => {
        const aktif = i === cmdIdx;
        elItem.classList.toggle("is-active", aktif);
        elItem.setAttribute("aria-selected", String(aktif));
      });
      const aktifBtn = items[cmdIdx];
      if (aktifBtn && aktifBtn.id) {
        cmdInput.setAttribute("aria-activedescendant", aktifBtn.id);
        if (scroll) aktifBtn.scrollIntoView({ block: "nearest" });
      } else {
        cmdInput.removeAttribute("aria-activedescendant");
      }
    }

    function jalankanCmd(item) {
      if (!item) return;
      cmdNavigating = Boolean(item.href);
      cmdDialog.close();
      if (typeof item.aksi === "function") {
        item.aksi();
        return;
      }
      if (item.href) {
        navigasiDenganWipe(item.href, item.label);
      }
    }

    function gambarCmd(remoteItems = [], sedangCari = false) {
      const q = cmdInput.value.trim().toLowerCase();
      const lokal = itemStatis.filter(
        (x) => !q || x.label.toLowerCase().includes(q) || x.detail.toLowerCase().includes(q)
      );
      cmdItems = [...lokal, ...remoteItems];
      cmdIdx = Math.min(cmdIdx, Math.max(0, cmdItems.length - 1));
      cmdList.replaceChildren();

      if (!cmdItems.length) {
        cmdInput.removeAttribute("aria-activedescendant");
        cmdList.append(h("p", { class: "cmd-empty" }, sedangCari ? "Mencari di KontribusiQ..." : "Tidak ada perintah atau hasil yang cocok."));
        return;
      }

      let grupTerakhir = "";
      cmdItems.forEach((item, idx) => {
        if (item.grup !== grupTerakhir) {
          grupTerakhir = item.grup;
          cmdList.append(h("div", { class: "cmd-group" }, item.grup));
        }
        const btn = h("button", {
          id: "cmd-opt-" + idx,
          type: "button",
          class: "cmd-item" + (idx === cmdIdx ? " is-active" : ""),
          role: "option",
          "aria-selected": String(idx === cmdIdx),
        },
          UI.ikon(item.ikon || "arrow-right"),
          h("span", { class: "cmd-item-body" },
            h("strong", {}, item.label),
            h("small", {}, item.detail)));
        btn.addEventListener("mouseenter", () => {
          cmdIdx = idx;
          syncCmdActive(false);
        });
        btn.addEventListener("click", () => jalankanCmd(item));
        cmdList.append(btn);
      });
      if (sedangCari) {
        cmdList.append(h("p", { class: "cmd-empty" }, "Mencari proyek & tugas..."));
      }
      syncCmdActive(false);
    }

    function bukaCmd() {
      if (!cmdDialog.isConnected) document.body.append(cmdDialog);
      cmdLastFocus = document.activeElement;
      cmdNavigating = false;
      tutupCari();
      cmdInput.value = "";
      cmdIdx = 0;
      gambarCmd();
      if (typeof cmdDialog.showModal === "function" && !cmdDialog.open) {
        cmdDialog.showModal();
      }
      cmdInput.focus();
    }

    cmdInput.addEventListener("input", () => {
      clearTimeout(cmdTimer);
      cmdIdx = 0;
      const q = cmdInput.value.trim();
      if (q.length < 2) {
        cmdReq++;
        gambarCmd();
        return;
      }
      gambarCmd([], true);
      const id = ++cmdReq;
      cmdTimer = setTimeout(async () => {
        try {
          const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
          if (res.status === 401) {
            hapusCacheSesi();
            location.href = "/masuk?lanjut=1";
            return;
          }
          const data = await res.json().catch(() => ({ results: [] }));
          if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
            hapusCacheSesi();
            location.href = "/masuk?nonaktif=1";
            return;
          }
          if (id !== cmdReq) return;
          if (!res.ok) {
            gambarCmd([], false);
            return;
          }
          const mapped = (Array.isArray(data.results) ? data.results : [])
            .filter((r) => isSafeInternalPath(r && r.href))
            .slice(0, 8)
            .map((r) => ({
              grup: "Hasil pencarian",
              label: r.label,
              detail: `${r.type} · ${r.detail}`,
              ikon: r.type === "Tugas Individu" ? "check-square" : r.type === "Tugas" ? "clipboard-check" : r.type === "Proyek" ? "folder" : "search",
              href: r.href,
            }));
          gambarCmd(mapped, false);
        } catch {
          if (id === cmdReq) gambarCmd([], false);
        }
      }, 180);
    });

    cmdInput.addEventListener("keydown", (event) => {
      if (!cmdItems.length) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        cmdIdx = (cmdIdx + 1) % cmdItems.length;
        syncCmdActive(true);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        cmdIdx = (cmdIdx - 1 + cmdItems.length) % cmdItems.length;
        syncCmdActive(true);
      } else if (event.key === "Home") {
        event.preventDefault();
        cmdIdx = 0;
        syncCmdActive(true);
      } else if (event.key === "End") {
        event.preventDefault();
        cmdIdx = cmdItems.length - 1;
        syncCmdActive(true);
      } else if (event.key === "Enter") {
        event.preventDefault();
        jalankanCmd(cmdItems[cmdIdx]);
      }
    });

    cmdDialog.addEventListener("click", (event) => {
      if (event.target === cmdDialog) cmdDialog.close();
    });
    cmdDialog.addEventListener("close", () => {
      if (!cmdNavigating && cmdLastFocus && cmdLastFocus.isConnected && typeof cmdLastFocus.focus === "function") {
        cmdLastFocus.focus({ preventScroll: true });
      }
      cmdLastFocus = null;
      cmdNavigating = false;
    });
    tombolCmd.addEventListener("click", bukaCmd);
    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (cmdDialog.open) cmdDialog.close();
        else bukaCmd();
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === "/") {
        const tg = event.target;
        const isEditable = tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ""));
        if (!isEditable && !document.querySelector("dialog[open]")) {
          event.preventDefault();
          bukaCmd();
        }
      }
    });

    // Menu akun (pola disclosure): tersedia di sidebar bawah DAN di bilah atas (header) agar mudah ditemukan.
    const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(user.nama) : "";
    const topAvatar = h("span", { class: ("avatar " + avTone).trim(), "aria-hidden": "true" });
    isiAvatar(topAvatar, user.nama, user.avatar_url);
    const barAvatar = h("span", { class: ("avatar appbar-avatar " + avTone).trim(), "aria-hidden": "true" });
    isiAvatar(barAvatar, user.nama, user.avatar_url);
    const namaDepan = String(user.nama || "Akun").trim().split(/\s+/)[0];
    const labelPeran = LABEL_PERAN[user.role] || user.role;
    const tombolAkun = h("button", {
      class: "side-user", type: "button", title: user.nama,
      "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "menuPengguna",
    },
      sideAvatar,
      h("div", {}, h("strong", {}, user.nama), h("span", { class: "peran" }, labelPeran)));
    sidebarBottom.append(tombolAkun);

    const tombolBantuanHeader = h("button", {
      class: "icon-link appbar-help-btn",
      type: "button",
      id: "btnBantuanHeader",
      "aria-label": "Panduan & Tur Singkat",
      title: "Panduan & Tur Singkat",
    }, UI.ikon("help-circle"));
    const tombolAkunHeader = h("button", {
      class: "appbar-user",
      type: "button",
      id: "btnAkunHeader",
      title: `Menu akun (${user.nama})`,
      "aria-label": `Menu akun ${user.nama}`,
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": "menuPengguna",
    },
      barAvatar,
      h("span", { class: "appbar-user-name" }, namaDepan),
      UI.ikon("chevron-down"));
    const tombolKeluarHeader = h("button", {
      class: "icon-link appbar-logout-btn",
      type: "button",
      id: "btnKeluarHeader",
      "aria-label": "Keluar dari akun",
      title: "Keluar dari akun",
    }, UI.ikon("log-out"));
    aksi.append(tombolBantuanHeader, tombolAkunHeader, tombolKeluarHeader);

    const keluarMenu = h("button", { class: "menu-item menu-item-danger", type: "button" }, UI.ikon("log-out"), "Keluar");
    const passwordMenu = h("a", { class: "menu-item", href: "/profil#password" }, UI.ikon("settings"), "Pengaturan Akun");
    const panduanLengkapMenu = h("a", { class: "menu-item", href: "/panduan" }, UI.ikon("book-open"), "Panduan Lengkap");
    const panduanMenu = h("button", { class: "menu-item", type: "button" }, UI.ikon("info"), "Tur Singkat");
    const feedbackMenu = h("button", { class: "menu-item", type: "button" }, UI.ikon("message-square"), "Lapor Bug / Masukan");
    const instalMenu = h("button", { class: "menu-item", type: "button", hidden: "" }, UI.ikon("download"), "Instal Aplikasi");
    function sinkronInstal() {
      instalMenu.hidden = !(typeof UI.canInstall === "function" && UI.canInstall());
    }
    sinkronInstal();
    window.addEventListener("kontribusiq:installable", sinkronInstal);
    instalMenu.addEventListener("click", () => {
      aturAkun(false);
      if (typeof UI.installApp === "function") UI.installApp();
    });
    function bukaTurSingkat() {
      const tour = getOptionalRuntimeApi("Tour");
      if (norm(location.pathname) === "/dashboard" && tour) {
        tour.mulai({ ...user, peranNavigasi }, { paksa: true });
      } else {
        navigasiDenganWipe("/dashboard?tour=1", "Tur Singkat");
      }
    }
    panduanMenu.addEventListener("click", () => {
      aturAkun(false);
      bukaTurSingkat();
    });
    tombolBantuanHeader.addEventListener("click", () => {
      aturAkun(false);
      tutupPengingat();
      bukaTurSingkat();
    });
    feedbackMenu.addEventListener("click", () => {
      aturAkun(false);
      if (!mq.matches && buka) atur(false, false);
      bukaDialogFeedback();
    });

    // Pemilih Tampilan (Nuansa + Aksen) di dalam menu akun
    const temaBtns = [
      ["light", "Terang"],
      ["warm", "Warm"],
      ["dark", "Gelap"],
    ].map(([k, label]) => {
      const b = h("button", { type: "button", class: "appear-pill" }, label);
      b.addEventListener("click", () => {
        if (typeof UI.setTheme === "function") UI.setTheme(k);
      });
      return [k, b];
    });
    const aksenBtns = [
      ["cobalt", "Biru Cobalt"],
      ["teal", "Teal"],
      ["indigo", "Indigo"],
      ["amber", "Amber"],
    ].map(([k, label]) => {
      const b = h("button", { type: "button", class: "appear-dot appear-dot-" + k, "aria-label": "Aksen " + label, title: label });
      b.addEventListener("click", () => {
        if (typeof UI.setAccent === "function") UI.setAccent(k);
      });
      return [k, b];
    });
    function sinkronAppearance() {
      const t = typeof UI.getTheme === "function" ? UI.getTheme() : "light";
      const a = typeof UI.getAccent === "function" ? UI.getAccent() : "cobalt";
      temaBtns.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === t)));
      aksenBtns.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === a)));
    }
    sinkronAppearance();
    window.addEventListener("kontribusiq:theme", sinkronAppearance);

    const panelTampilan = h("div", { class: "menu-appear" },
      h("span", { class: "menu-appear-label" }, "Tampilan"),
      h("div", { class: "appear-pills", role: "group", "aria-label": "Pilih nuansa tema" }, ...temaBtns.map(([, b]) => b)),
      h("div", { class: "appear-dots", role: "group", "aria-label": "Pilih warna aksen" }, ...aksenBtns.map(([, b]) => b)));

    // Menu akun: panel melayang di <body> (bukan di dalam sidebar yang bisa menggulir) dan diposisikan saat dibuka.
    const panelAkun = h("div", { class: "menu side-menu", id: "menuPengguna", role: "menu", hidden: "" },
      h("div", { class: "menu-info" },
        topAvatar,
        h("div", {}, h("strong", {}, user.nama), h("span", {}, user.email || labelPeran))),
      panelTampilan,
      h("hr", { class: "menu-sep" }),
      passwordMenu,
      panduanLengkapMenu,
      panduanMenu,
      h("hr", { class: "menu-sep" }),
      feedbackMenu,
      instalMenu,
      h("hr", { class: "menu-sep" }),
      keluarMenu);

    const appbar = h("header", { class: "appbar" }, kiri, aksi);
    const scrim = h("div", { class: "scrim", hidden: "" });

    // Perilaku laci (HP/tablet) dan menu akun
    const mq = window.matchMedia("(min-width: 1024px)");
    let buka = false;
    function sinkron() {
      if (mq.matches) {
        buka = false;
        sidebar.removeAttribute("data-open");
        sidebar.inert = false;
        scrim.hidden = true;
        document.body.classList.remove("no-scroll");
      } else {
        sidebar.setAttribute("data-open", String(buka));
        sidebar.inert = !buka;
        scrim.hidden = !buka;
        document.body.classList.toggle("no-scroll", buka);
      }
      menuBtn.setAttribute("aria-expanded", String(buka));
    }
    function atur(b, kembaliFokus) {
      buka = b;
      sinkron();
      if (b) tutup.focus();
      else if (kembaliFokus) menuBtn.focus();
    }
    menuBtn.addEventListener("click", () => atur(!buka, true));
    tutup.addEventListener("click", () => atur(false, true));
    scrim.addEventListener("click", () => atur(false, true));
    sidebar.addEventListener("click", (e) => {
      if (e.target.closest("a") && !mq.matches) atur(false, false);
    });
    mq.addEventListener("change", sinkron);

    let pemicuAkun = tombolAkun;
    const akunTerbuka = () =>
      tombolAkun.getAttribute("aria-expanded") === "true" ||
      tombolAkunHeader.getAttribute("aria-expanded") === "true";
    // Desktop sidebar: di kanan tombol; Header atas: di bawah kanan tombol header; Laci HP: di atas tombol.
    function posisikanAkun() {
      const m = panelAkun.style;
      if (pemicuAkun === tombolAkunHeader) {
        const r = tombolAkunHeader.getBoundingClientRect();
        panelAkun.dataset.anchor = "header";
        m.top = Math.round(r.bottom + 8) + "px";
        m.bottom = "auto";
        m.left = "auto";
        m.right = Math.max(8, Math.round(window.innerWidth - r.right)) + "px";
        m.width = "";
        return;
      }
      const r = tombolAkun.getBoundingClientRect();
      panelAkun.dataset.anchor = "sidebar";
      m.top = "auto";
      m.right = "auto";
      if (mq.matches) {
        m.left = Math.round(r.right + 8) + "px";
        m.width = "";
        m.bottom = Math.max(8, Math.round(window.innerHeight - r.bottom)) + "px";
      } else {
        m.left = Math.round(r.left) + "px";
        m.width = Math.round(r.width) + "px";
        m.bottom = Math.round(window.innerHeight - r.top + 8) + "px";
      }
    }
    function aturAkun(b, sumber = pemicuAkun) {
      if (b) {
        pemicuAkun = sumber || tombolAkun;
        tutupPengingat();
        posisikanAkun();
      }
      tombolAkun.setAttribute("aria-expanded", String(b && pemicuAkun === tombolAkun));
      tombolAkunHeader.setAttribute("aria-expanded", String(b && pemicuAkun === tombolAkunHeader));
      aturMelayang(panelAkun, b);
    }
    tombolAkun.addEventListener("click", () => {
      const sedangDariIni = akunTerbuka() && pemicuAkun === tombolAkun;
      aturAkun(!sedangDariIni, tombolAkun);
    });
    tombolAkunHeader.addEventListener("click", () => {
      const sedangDariIni = akunTerbuka() && pemicuAkun === tombolAkunHeader;
      aturAkun(!sedangDariIni, tombolAkunHeader);
    });
    panelAkun.addEventListener("click", (e) => {
      if (!e.target.closest("a.menu-item")) return;
      aturAkun(false);
      if (!mq.matches && buka) atur(false, false);
    });
    // Ukuran layar berubah (mis. bilah alamat HP muncul/hilang): pertahankan menu, cukup posisikan ulang.
    window.addEventListener("resize", () => {
      if (akunTerbuka()) posisikanAkun();
    });
    document.addEventListener("click", (e) => {
      if (akunTerbuka() && !e.target.closest(".side-user, .appbar-user, .side-menu")) aturAkun(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (akunTerbuka()) {
        const fokusKembali = pemicuAkun;
        aturAkun(false);
        fokusKembali?.focus();
      } else if (pencarian.classList.contains("is-open") || !hasilCari.hidden) {
        tutupCari({ bersihkan: true });
        inputCari.blur();
      } else if (buka) {
        atur(false, true);
      }
    });

    async function keluar(tombol) {
      UI.sibuk(tombol, true);
      try {
        const res = await fetch("/api/logout", { method: "POST", headers: { "X-Requested-With": "fetch" } });
        if (!res.ok && res.status !== 401) {
          throw new Error("Gagal keluar dari sesi. Coba lagi.");
        }
        const data = await res.json().catch(() => ({}));
        hapusCacheSesi();
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && key.startsWith(NOTIF_READ_PREFIX)) {
              localStorage.removeItem(key);
            }
          }
        } catch {
          // Abaikan bila localStorage tidak tersedia.
        }
        emitUtEvent({
          kind: "auth",
          action: "logout",
          ut_reset: Boolean(data && data.ut_reset),
          ut_scope: (data && data.ut_scope) || null,
        });
        if (data && data.ut_reset) {
          const scopeParam = data.ut_scope ? `ut_role=${encodeURIComponent(data.ut_scope)}&` : "";
          location.href = `/masuk?${scopeParam}ut_reset=1`;
          return;
        }
        location.href = "/";
      } catch (err) {
        UI.sibuk(tombol, false);
        if (window.UI && typeof UI.toast === "function") {
          UI.toast((err && err.message) || "Gagal keluar dari sesi.", "error");
        }
      }
    }
    keluarMenu.addEventListener("click", () => keluar(keluarMenu));
    tombolKeluarHeader.addEventListener("click", () => {
      aturAkun(false);
      keluar(tombolKeluarHeader);
    });

    // Navigasi cepat bawah layar khusus mobile/tablet (< 1024px)
    const LABEL_PENDEK_MOB = {
      dashboard: "Beranda",
      proyek: "Proyek",
      tugas: "Kelompok",
      "tugas-individu": "Individu",
      notifikasi: "Notif",
      mahasiswa: "Mahasiswa",
      laporan: "Laporan",
      admin: "Pengguna",
      "mata-kuliah": "Matkul",
      "hak-akses": "Akses",
      profil: "Profil",
    };
    const mobItems = navigasi
      .filter((item) => Boolean(item.href))
      .slice(0, 4)
      .map((item) => {
        const selected = item.kunci === aktif || cocokMenu(item);
        const a = h("a", { class: "mob-bnav-link", href: item.href, title: item.teks },
          UI.ikon(item.ikon),
          h("span", {}, LABEL_PENDEK_MOB[item.kunci] || item.teks));
        if (selected) a.setAttribute("aria-current", "page");
        return a;
      });
    const mobBottomNav = h("nav", { class: "mob-bottom-nav", "aria-label": "Navigasi cepat mobile" }, ...mobItems);

    sinkron();
    return { sidebar, appbar, scrim, searchScrim, mobBottomNav, akunMenu: panelAkun, notifPanel: panelNotif };
  }

  async function ambilMe() {
    const res = await fetch("/api/me");
    if (res.status === 401) {
      hapusCacheSesi();
      location.href = "/masuk?lanjut=1";
      return null;
    }
    if (res.status === 403) {
      hapusCacheSesi();
      location.href = "/masuk?nonaktif=1";
      return null;
    }
    if (!res.ok) throw new Error("Gagal memuat akun.");
    const { user } = await res.json();
    return user;
  }

  function pastikanWipeEl() {
    if (wipeEl && wipeEl.isConnected) return wipeEl;
    // Pakai ulang elemen tirai milik router SPA bila sudah ada, jangan buat duplikat.
    wipeEl = document.querySelector(".bp-wipe");
    if (wipeEl) {
      wipeLabelEl = wipeEl.querySelector(".bp-wipe-label");
      return wipeEl;
    }
    wipeLabelEl = h("span", { class: "bp-wipe-label" }, "MEMUAT HALAMAN");
    wipeEl = h(
      "div",
      { class: "bp-wipe", "aria-hidden": "true" },
      h("div", { class: "bp-wipe-bar" }),
      h("div", { class: "bp-wipe-core" }, h("img", { class: "bp-wipe-mark", src: "/logo.svg", alt: "", width: "56", height: "56" }), wipeLabelEl)
    );
    document.body.append(wipeEl);
    return wipeEl;
  }

  function resetWipe() {
    wipeNavigating = false;
    if (wipeEl) wipeEl.removeAttribute("data-phase");
  }

  function jalankanRevealWipe() {
    const raw = bacaStore(WIPE_KEY);
    try {
      sessionStorage.removeItem(WIPE_KEY);
    } catch {
      // Abaikan bila storage tidak tersedia.
    }
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !raw || Date.now() - (raw.ts || 0) > WIPE_TTL_MS) return;

    const elWipe = pastikanWipeEl();
    if (wipeLabelEl) wipeLabelEl.textContent = raw.label || "KONTRIBUSIQ";
    elWipe.setAttribute("data-phase", "hold");

    const main = document.getElementById("konten");
    if (main) main.classList.add("bp-page-enter");

    // Tahan tirai sesaat di halaman tujuan sebelum keluar, supaya transisi terasa
    // selesai penuh dan tidak hilang mendadak begitu halaman selesai dimuat.
    setTimeout(() => {
      requestAnimationFrame(() => {
        if (!elWipe.isConnected) return;
        elWipe.setAttribute("data-phase", "out");
        let selesai = false;
        const tutup = () => {
          if (selesai) return;
          selesai = true;
          if (elWipe.getAttribute("data-phase") === "out") {
            elWipe.removeAttribute("data-phase");
          }
          if (main) main.classList.remove("bp-page-enter");
        };
        elWipe.addEventListener("transitionend", tutup, { once: true });
        setTimeout(tutup, 380);
      });
    }, 260);
  }

  function navigasiDenganWipe(href, labelTeks) {
    let target = typeof href === "string" ? href : "";
    if (/^https?:\/\//i.test(target)) {
      try {
        const parsed = new URL(target);
        if (parsed.origin !== location.origin) return;
        target = parsed.pathname + parsed.search + parsed.hash;
      } catch {
        return;
      }
    }
    if (!isSafeInternalPath(target)) return;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasDirty = window.UI && typeof UI.hasDirtyForm === "function" && UI.hasDirtyForm();
    if (reduced || wipeNavigating || hasDirty) {
      location.href = target;
      return;
    }
    wipeNavigating = true;
    const rawLabel = String(labelTeks || "").replace(/\s+/g, " ").trim();
    const label = rawLabel && rawLabel.length <= 28 ? rawLabel : "KONTRIBUSIQ";
    tulisStore(WIPE_KEY, { label, ts: Date.now() });

    const elWipe = pastikanWipeEl();
    if (wipeLabelEl) wipeLabelEl.textContent = label;
    elWipe.removeAttribute("data-phase");
    void elWipe.offsetWidth;
    elWipe.setAttribute("data-phase", "in");

    // Berangkat setelah animasi masuk tirai (220ms) selesai, bukan di tengahnya.
    setTimeout(() => {
      location.href = target;
    }, 240);
    // Pemulihan otomatis bila navigasi dibatalkan user (mis. dialog beforeunload).
    setTimeout(() => {
      if (wipeNavigating) {
        try { sessionStorage.removeItem(WIPE_KEY); } catch {}
        resetWipe();
      }
    }, 1500);
  }

  function pasangWipeNavigasi() {
    if (wipeListenersReady) return;
    wipeListenersReady = true;

    window.addEventListener("pageshow", () => {
      resetWipe();
    });

    document.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (wipeNavigating) return;

      const link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (!link) return;
      if (link.hasAttribute("download")) return;
      const targetAttr = link.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;

      let tujuan;
      try {
        tujuan = new URL(link.href, location.href);
      } catch {
        return;
      }
      if (tujuan.origin !== location.origin) return;
      if (tujuan.pathname.startsWith("/api/")) return;
      if (norm(tujuan.pathname) === norm(location.pathname) && tujuan.search === location.search) return;
      if (!/^\/(dashboard|proyek(\/\d+)?|daftar-proyek|tugas-saya|tugas-individu|notifikasi|laporan|profil|panduan|admin|mata-kuliah|hak-akses|masuk|daftar|lupa-password|reset-password|demo)?$/.test(tujuan.pathname)) return;

      // Optimistic active state pada sidebar agar terasa langsung merespons.
      const sidebar = link.closest(".sidebar");
      if (sidebar) {
        sidebar.querySelectorAll('[aria-current="page"]').forEach((node) => node.removeAttribute("aria-current"));
        link.setAttribute("aria-current", "page");
      }

      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) return;

      event.preventDefault();
      const rawLabel = (link.getAttribute("title") || link.textContent || "").replace(/\s+/g, " ").trim();
      navigasiDenganWipe(tujuan.pathname + tujuan.search + tujuan.hash, rawLabel);
    });
  }

  function muatPanduanHalaman(userLengkap) {
    const params = new URLSearchParams(location.search);
    if (!params.has("guide")) return;
    if (norm(location.pathname) === "/dashboard") return;
    const tour = getOptionalRuntimeApi("Tour");
    if (typeof tour?.otomatis === "function") {
      tour.otomatis(userLengkap);
      return;
    }
    import("./tour.js").then(() => {
      getOptionalRuntimeApi("Tour")?.otomatis?.(userLengkap);
    });
  }

  function pasangShellDom(wadah, user, aktif, konteks, peranNavigasi, notifCount) {
    activeUserId = user.id;
    activeUserObj = user;
    document.body.classList.add("app-shell");
    const { sidebar, appbar, scrim, searchScrim, mobBottomNav, akunMenu, notifPanel } = buat(user, aktif, konteks, peranNavigasi);
    wadahAsli = wadah;
    shellNodes = [sidebar, appbar, scrim, searchScrim, mobBottomNav, akunMenu, notifPanel].filter(Boolean);
    wadah.replaceWith(...shellNodes);
    pasangWipeNavigasi();
    jalankanRevealWipe();
    muatPanduanHalaman({ ...user, peranNavigasi });
    if (typeof notifCount === "number" && notifCount > 0) {
      setPengingat(notifCount);
    }
    if (punyaPengingat(peranNavigasi, user)) {
      const dashCached = dashboardCache();
      if (dashCached && Array.isArray(dashCached.notifikasi)) {
        setPengingat(hitungBelumDibaca(dashCached.notifikasi, user.id));
      } else {
        notifikasi().then((d) => setPengingat(hitungBelumDibaca(d.notifikasi, user.id))).catch((error) => {
          console.error("Pengingat gagal dimuat.", error);
        });
      }
    }
  }

  // Dipakai router SPA saat pindah halaman: bongkar shell (sidebar, appbar, dll.) dan kembalikan wadah #topbar
  // supaya pasang() berikutnya membangun shell untuk halaman baru dari awal.
  function lepas() {
    if (!shellNodes.length) return;
    if (wadahAsli && !wadahAsli.isConnected) shellNodes[0].before(wadahAsli);
    for (const node of shellNodes) node.remove();
    shellNodes = [];
    document.querySelectorAll("body > dialog.cmd-dialog").forEach((node) => node.remove());
    document.body.classList.remove("no-scroll");
    // Listener klik tirai terpasang sekali di document dan tidak dilepas di sini;
    // mereset penandanya akan menumpuk listener duplikat tiap pindah halaman SPA.
  }

  async function pasang({ aktif, konteks } = {}) {
    const wadah = document.getElementById("topbar");
    if (!wadah) return null;
    const cached = bacaShellCache();

    // Render instan dari sessionStorage (0 ms), lalu validasi sesi di latar belakang.
    if (cached) {
      const { user, peranNavigasi, notifCount } = cached;
      pasangShellDom(wadah, user, aktif, konteks, peranNavigasi, notifCount);

      ambilMe()
        .then((fresh) => {
          if (!fresh) return;
          const freshPeran = fresh.peran_navigasi || fresh.role;
          activeUserObj = fresh;
          simpanShellCache(fresh, freshPeran);
          if (fresh.id !== user.id || fresh.role !== user.role || freshPeran !== peranNavigasi) {
            location.reload();
            return;
          }
          if (fresh.nama !== user.nama || fresh.email !== user.email || fresh.avatar_url !== user.avatar_url) {
            const nameEl = document.querySelector(".user-name");
            const sideStrong = document.querySelector(".side-user strong");
            const appbarName = document.querySelector(".appbar-user-name");
            const menuStrong = document.querySelector(".menu-info strong");
            const menuEmail = document.querySelector(".menu-info span");
            if (nameEl) nameEl.textContent = fresh.nama;
            if (sideStrong) sideStrong.textContent = fresh.nama;
            if (appbarName) appbarName.textContent = String(fresh.nama || "Akun").trim().split(/\s+/)[0];
            if (menuStrong) menuStrong.textContent = fresh.nama;
            if (menuEmail && fresh.email) menuEmail.textContent = fresh.email;
            setAvatar(fresh.avatar_url, fresh.nama);
          }
        })
        .catch(() => {
          // Biarkan tampilan tetap berjalan bila validasi latar belakang gagal karena jaringan sementara.
        });

      return { ...user, peranNavigasi };
    }

    const user = await ambilMe();
    if (!user) return new Promise(() => {});

    const peranNavigasi = user.peran_navigasi || user.role;
    simpanShellCache(user, peranNavigasi, 0);
    pasangShellDom(wadah, user, aktif, konteks, peranNavigasi, 0);
    return { ...user, peranNavigasi };
  }

  const topbar = { pasang, setKonteks, setPengingat, setAvatar, notifKey, hitungBelumDibaca, dashboard, dashboardCache, notifikasi, hapusCacheDashboard, hapusCacheSesi, bukaFeedback: bukaDialogFeedback, lepas };
  registerRuntimeApi("Topbar", topbar);
})();