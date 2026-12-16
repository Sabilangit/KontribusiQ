/* Fungsi UI bersama KontribusiQ */
import { registerRuntimeApi } from "./runtime-api.js";
import { bukaDialog, tutupDialog, pasangDialogAnimasi } from "./dialog-animasi.js";

(() => {
  const NS = "http://www.w3.org/2000/svg";
  const THEME_KEY = "kontribusiq-theme";
  const ACCENT_KEY = "kontribusiq-accent";
  const VALID_THEMES = ["light", "warm", "dark"];
  const VALID_ACCENTS = ["cobalt", "teal", "indigo", "amber"];

  function getTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (VALID_THEMES.includes(saved)) return saved;
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme(theme) {
    const mode = VALID_THEMES.includes(theme) ? theme : "light";
    document.documentElement.setAttribute("data-theme", mode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", mode === "dark" ? "#0b1220" : mode === "warm" ? "#f6f2ea" : "#0c1526");
    return mode;
  }

  function setTheme(theme) {
    const mode = applyTheme(theme);
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
    window.dispatchEvent(new CustomEvent("kontribusiq:theme", { detail: { theme: mode } }));
    return mode;
  }

  function toggleTheme() {
    const cur = getTheme();
    const next = VALID_THEMES[(VALID_THEMES.indexOf(cur) + 1) % VALID_THEMES.length];
    return setTheme(next);
  }

  function getAccent() {
    try {
      const saved = localStorage.getItem(ACCENT_KEY);
      if (VALID_ACCENTS.includes(saved)) return saved;
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
    return "cobalt";
  }

  function applyAccent(accent) {
    const val = VALID_ACCENTS.includes(accent) ? accent : "cobalt";
    if (val === "cobalt") document.documentElement.removeAttribute("data-accent");
    else document.documentElement.setAttribute("data-accent", val);
    return val;
  }

  function setAccent(accent) {
    const val = applyAccent(accent);
    try {
      localStorage.setItem(ACCENT_KEY, val);
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
    window.dispatchEvent(new CustomEvent("kontribusiq:theme", { detail: { theme: getTheme(), accent: val } }));
    return val;
  }

  function avatarTone(nama) {
    const str = String(nama || "").trim().toLowerCase();
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    return "av-" + (hash % 6);
  }

  // Terapkan tema & aksen tersimpan seawal mungkin agar tidak berkedip saat pindah halaman.
  applyTheme(getTheme());
  applyAccent(getAccent());

  // ---------- Indikator Offline / Online ----------
  let offlineBanner = null;
  function sinkronOffline() {
    if (typeof navigator === "undefined" || !document.body) return;
    if (navigator.onLine === false) {
      if (!offlineBanner) {
        offlineBanner = document.createElement("div");
        offlineBanner.className = "offline-banner";
        offlineBanner.setAttribute("role", "status");
        offlineBanner.setAttribute("aria-live", "polite");
        offlineBanner.append(ikon("alert-triangle"), "Koneksi internet terputus. Perubahan tidak dapat disimpan hingga kembali online.");
        document.body.prepend(offlineBanner);
      }
    } else if (offlineBanner) {
      offlineBanner.remove();
      offlineBanner = null;
      toast("Kembali terhubung ke internet.", "success");
    }
  }
  window.addEventListener("offline", sinkronOffline);
  window.addEventListener("online", sinkronOffline);

  // ---------- Unsaved Changes Guard (mencegah isian form hilang tak sengaja) ----------
  const dirtyForms = new Set();
  function clearClosedOrDetachedDirtyForms() {
    for (const form of dirtyForms) {
      if (!form || !form.isConnected) {
        dirtyForms.delete(form);
        continue;
      }
      const dlg = typeof form.closest === "function" ? form.closest("dialog") : null;
      if (dlg && !dlg.open) {
        dirtyForms.delete(form);
      }
    }
  }
  function hasDirtyForm() {
    clearClosedOrDetachedDirtyForms();
    return dirtyForms.size > 0;
  }
  document.addEventListener("input", (event) => {
    const form = event.target && event.target.closest ? event.target.closest("form") : null;
    if (!form || form.id === "authForm") return;
    if (event.target.type === "search") return;
    dirtyForms.add(form);
  });
  document.addEventListener("submit", (event) => {
    if (event.target && dirtyForms.has(event.target)) {
      dirtyForms.delete(event.target);
    }
  });
  document.addEventListener("reset", (event) => {
    if (event.target && dirtyForms.has(event.target)) {
      dirtyForms.delete(event.target);
    }
  });
  document.addEventListener("close", (event) => {
    const target = event.target;
    if (target && target.tagName === "DIALOG" && typeof target.querySelectorAll === "function") {
      target.querySelectorAll("form").forEach((f) => dirtyForms.delete(f));
    }
  }, true);
  window.addEventListener("beforeunload", (event) => {
    if (!hasDirtyForm()) return;
    event.preventDefault();
    event.returnValue = "";
  });

  // Membuat elemen ikon dari icons.svg.
  function ikon(nama, kelas = "") {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", ("icon " + kelas).trim());
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS(NS, "use");
    use.setAttribute("href", "/icons.svg#" + nama);
    svg.append(use);
    return svg;
  }

  // Menandai tombol sedang memproses (mencegah klik ganda).
  function sibuk(tombol, aktif) {
    tombol.disabled = aktif;
    if (aktif) tombol.setAttribute("aria-busy", "true");
    else tombol.removeAttribute("aria-busy");
  }

  // Notifikasi singkat: jenis = success | error | warning | info.
  let wadah = null;
  function toast(pesan, jenis = "info") {
    if (!wadah) {
      wadah = document.createElement("div");
      wadah.className = "toasts";
      wadah.setAttribute("role", "region");
      wadah.setAttribute("aria-label", "Notifikasi");
      document.body.append(wadah);
    }

    const ikonJenis = {
      success: "check-circle",
      error: "alert-circle",
      warning: "alert-triangle",
      info: "info",
    };
    const el = document.createElement("div");
    el.className = "toast toast-" + jenis;
    el.setAttribute("role", jenis === "error" ? "alert" : "status");

    const status = ikon(ikonJenis[jenis] || "info", "icon-status");
    const teks = document.createElement("p");
    teks.textContent = pesan;
    const tutup = document.createElement("button");
    tutup.type = "button";
    tutup.className = "toast-close";
    tutup.setAttribute("aria-label", "Tutup notifikasi");
    tutup.append(ikon("x"));

    el.append(status, teks, tutup);
    wadah.append(el);

    let timer = null;
    function hapus() {
      clearTimeout(timer);
      el.classList.add("keluar");
      setTimeout(() => el.remove(), 180);
    }
    function mulai() {
      timer = setTimeout(hapus, jenis === "error" ? 8000 : 5000);
    }
    tutup.addEventListener("click", hapus);
    el.addEventListener("mouseenter", () => clearTimeout(timer));
    el.addEventListener("mouseleave", mulai);
    el.addEventListener("focusin", () => clearTimeout(timer));
    el.addEventListener("focusout", mulai);
    mulai();
  }

  // Error per kolom form: ikon + teks di bawah kolom, aria-invalid, fokus ke kolom pertama.
  function petunjukAwal(input) {
    if (input.dataset.hint === undefined) {
      input.dataset.hint = input.getAttribute("aria-describedby") || "";
    }
    return input.dataset.hint;
  }

  function bersihkanGalat(form, kolom = null) {
    if (kolom) {
      const input = form.elements[kolom];
      if (!input) return;
      const field = input.closest(".field");
      if (field) field.querySelectorAll(".field-error").forEach((e) => e.remove());
      input.removeAttribute("aria-invalid");
      const awal = petunjukAwal(input);
      if (awal) input.setAttribute("aria-describedby", awal);
      else input.removeAttribute("aria-describedby");
      return;
    }
    form.querySelectorAll(".field-error").forEach((e) => e.remove());
    form.querySelectorAll("[aria-invalid]").forEach((i) => {
      i.removeAttribute("aria-invalid");
      const awal = petunjukAwal(i);
      if (awal) i.setAttribute("aria-describedby", awal);
      else i.removeAttribute("aria-describedby");
    });
  }

  function normalisasiTautan(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]{2,})+(?:[/:?#]\S*)?$/i.test(s)) {
      return "https://" + s;
    }
    return s;
  }

  function picuAnimasi(el, cls, fallbackMs = 320) {
    if (!el || !el.classList) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    let selesai = false;
    const bersihkan = () => {
      if (selesai) return;
      selesai = true;
      el.classList.remove(cls);
    };
    if (typeof el.addEventListener === "function") {
      el.addEventListener("animationend", bersihkan, { once: true });
    }
    setTimeout(bersihkan, fallbackMs);
  }

  function tampilGalat(form, galat, { fokus = true } = {}) {
    let pertama = null;
    for (const [nama, pesan] of Object.entries(galat)) {
      const input = form.elements[nama];
      if (!input) continue;
      bersihkanGalat(form, nama);
      const id = (form.id || "form") + "-galat-" + nama;
      const p = document.createElement("p");
      p.className = "field-error";
      p.id = id;
      p.append(ikon("alert-circle"), document.createTextNode(pesan));
      const field = input.closest && input.closest(".field");
      if (field) field.append(p);
      if (typeof input.setAttribute === "function") {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", [petunjukAwal(input), id].filter(Boolean).join(" "));
      }
      picuAnimasi(input, "is-shake", 320);
      if (!pertama && typeof input.focus === "function") pertama = input;
    }
    if (fokus && pertama) pertama.focus();
  }

  // Dialog bawaan browser (<dialog>): fokus terkunci; Escape dan klik area
  // gelap menutup dengan animasi keluar (dialog-animasi.js).
  function pasangDialog(dialog) {
    pasangDialogAnimasi(dialog);
  }

  // Dialog konfirmasi aksesibel (pengganti window.confirm).
  let dlgKonf = null;
  let konfElems = null;
  let selesaiKonf = null;
  let fokusAsalKonf = null;

  function tutupKonf(hasil) {
    const cb = selesaiKonf;
    selesaiKonf = null;
    const fokusAsal = fokusAsalKonf;
    fokusAsalKonf = null;
    const selesai = () => {
      if (fokusAsal && typeof fokusAsal.focus === "function" && fokusAsal.isConnected) {
        fokusAsal.focus();
      }
      if (cb) cb(hasil);
    };
    // Animasi keluar dulu, baru hasil konfirmasi diteruskan ke pemanggil.
    if (dlgKonf && dlgKonf.open) void tutupDialog(dlgKonf).then(selesai);
    else selesai();
  }

  function siapkanKonf() {
    if (dlgKonf) return;
    dlgKonf = document.createElement("dialog");
    dlgKonf.className = "dialog confirm-dialog";
    dlgKonf.setAttribute("aria-modal", "true");

    const head = document.createElement("div");
    head.className = "dialog-head";
    const judul = document.createElement("h2");
    judul.id = "uiKonfJudul";
    dlgKonf.setAttribute("aria-labelledby", "uiKonfJudul");
    const btnTutup = document.createElement("button");
    btnTutup.type = "button";
    btnTutup.className = "icon-btn";
    btnTutup.setAttribute("aria-label", "Tutup");
    btnTutup.append(ikon("x"));
    head.append(judul, btnTutup);

    const body = document.createElement("div");
    body.className = "dialog-body";
    const pesan = document.createElement("p");
    const catatan = document.createElement("p");
    catatan.className = "confirm-warn";
    catatan.hidden = true;
    body.append(pesan, catatan);

    const foot = document.createElement("div");
    foot.className = "dialog-foot";
    const btnBatal = document.createElement("button");
    btnBatal.type = "button";
    btnBatal.className = "btn btn-secondary";
    const btnYa = document.createElement("button");
    btnYa.type = "button";
    btnYa.className = "btn btn-primary";
    foot.append(btnBatal, btnYa);

    dlgKonf.append(head, body, foot);
    document.body.append(dlgKonf);

    dlgKonf.addEventListener("cancel", (e) => {
      e.preventDefault();
      tutupKonf(false);
    });
    dlgKonf.addEventListener("click", (e) => {
      if (e.target === dlgKonf) tutupKonf(false);
    });
    btnTutup.addEventListener("click", () => tutupKonf(false));
    btnBatal.addEventListener("click", () => tutupKonf(false));
    btnYa.addEventListener("click", () => tutupKonf(true));

    konfElems = { judul, pesan, catatan, btnBatal, btnYa };
  }

  function konfirmasi({
    judul = "Konfirmasi",
    pesan = "",
    catatan = "",
    labelYa = "Lanjutkan",
    labelBatal = "Batal",
    bahaya = false,
  } = {}) {
    siapkanKonf();
    if (selesaiKonf) tutupKonf(false);
    if (typeof dlgKonf.showModal !== "function") {
      return Promise.resolve(window.confirm(catatan ? `${pesan}\n\n${catatan}` : pesan));
    }

    konfElems.judul.textContent = judul;
    konfElems.pesan.textContent = pesan;
    konfElems.catatan.textContent = catatan;
    konfElems.catatan.hidden = !catatan;
    konfElems.btnBatal.textContent = labelBatal;
    konfElems.btnYa.textContent = labelYa;
    konfElems.btnYa.className = "btn " + (bahaya ? "btn-danger" : "btn-primary");

    fokusAsalKonf = document.activeElement;
    return new Promise((resolve) => {
      selesaiKonf = resolve;
      bukaDialog(dlgKonf);
      (bahaya ? konfElems.btnBatal : konfElems.btnYa).focus();
    });
  }

  // Tombol tampilkan/sembunyikan password di setiap input[type="password"].
  function pasangTogglePassword(root = document) {
    root.querySelectorAll('input[type="password"]').forEach((input) => {
      if (input.closest(".pass-wrap") || !input.parentNode) return;
      const wrap = document.createElement("div");
      wrap.className = "pass-wrap";
      input.parentNode.insertBefore(wrap, input);
      wrap.append(input);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pass-toggle";
      btn.setAttribute("aria-label", "Tampilkan password");
      btn.setAttribute("aria-pressed", "false");
      btn.append(ikon("eye"));
      btn.addEventListener("click", () => {
        const tampil = input.type === "password";
        input.type = tampil ? "text" : "password";
        btn.setAttribute("aria-pressed", String(tampil));
        btn.setAttribute("aria-label", tampil ? "Sembunyikan password" : "Tampilkan password");
        btn.replaceChildren(ikon(tampil ? "eye-off" : "eye"));
        input.focus();
      });
      wrap.append(btn);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => pasangTogglePassword(document));
  } else {
    pasangTogglePassword(document);
  }

  // Animasi naik halus untuk angka KPI integer (menghormati prefers-reduced-motion).
  function hitungAngka(elemen, target, durasi = 360) {
    if (!elemen) return;
    const nilai = Number(target);
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!Number.isInteger(nilai) || nilai <= 0 || reduced || typeof requestAnimationFrame !== "function") {
      elemen.textContent = String(target);
      return;
    }
    const mulai = performance.now();
    function langkah(sekarang) {
      const t = Math.min(1, (sekarang - mulai) / durasi);
      const eased = 1 - Math.pow(1 - t, 3);
      elemen.textContent = String(Math.round(nilai * eased));
      if (t < 1) requestAnimationFrame(langkah);
      else elemen.textContent = String(nilai);
    }
    elemen.textContent = "0";
    requestAnimationFrame(langkah);
  }

  // Selebrasi ringan (confetti Editorial Blueprint + toast) saat capaian 100%.
  function selebrasi(pesan) {
    if (pesan) toast(pesan, "success");
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !document.body) return;

    const warna = ["#1f5eff", "#6b97ff", "#34d399", "#f59e0b", "#eef3fc"];
    const layer = document.createElement("div");
    layer.className = "kq-confetti-layer";
    layer.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 24; i++) {
      const p = document.createElement("span");
      p.className = "kq-confetti-piece";
      p.style.left = `${14 + Math.random() * 72}%`;
      p.style.backgroundColor = warna[i % warna.length];
      p.style.setProperty("--dx", `${Math.round((Math.random() - 0.5) * 180)}px`);
      p.style.setProperty("--rot", `${Math.round((Math.random() - 0.5) * 720)}deg`);
      p.style.setProperty("--dur", `${(1.0 + Math.random() * 0.55).toFixed(2)}s`);
      p.style.setProperty("--delay", `${Math.round(Math.random() * 180)}ms`);
      layer.append(p);
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 1800);
  }

  // ---------- PWA Service Worker & Install Prompt ----------
  let deferredInstallPrompt = null;
  function canInstall() {
    return Boolean(deferredInstallPrompt);
  }
  async function installApp() {
    if (!deferredInstallPrompt) return false;
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    window.dispatchEvent(new CustomEvent("kontribusiq:installable", { detail: { available: false } }));
    promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => ({ outcome: "dismissed" }));
    return Boolean(choice && choice.outcome === "accepted");
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    window.dispatchEvent(new CustomEvent("kontribusiq:installable", { detail: { available: true } }));
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    window.dispatchEvent(new CustomEvent("kontribusiq:installable", { detail: { available: false } }));
    toast("KontribusiQ berhasil dipasang di perangkatmu.", "success");
  });
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  const ui = {
    ikon,
    sibuk,
    toast,
    bersihkanGalat,
    tampilGalat,
    normalisasiTautan,
    picuAnimasi,
    pasangDialog,
    konfirmasi,
    pasangTogglePassword,
    getTheme,
    setTheme,
    toggleTheme,
    getAccent,
    setAccent,
    avatarTone,
    hitungAngka,
    selebrasi,
    canInstall,
    installApp,
    hasDirtyForm,
  };
  registerRuntimeApi("UI", ui);
})();