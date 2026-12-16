import { flushSync, mount, unmount } from "svelte";
import App from "./App.svelte";
import { app } from "./state.svelte.js";
import { cleanUrl, routeFor } from "./routes.js";
import { beginScope, endScope } from "./scope.js";
import { getOptionalRuntimeApi, getRuntimeApi } from "../lib/runtime-api.js";
import { emitUtEvent } from "../lib/app.js";

let token = 0;
let instance = null;
let anchor = null;

// Tirai transisi (bp-wipe di layout.css): menutupi area konten selama halaman tujuan
// dimuat, supaya klik terasa langsung direspons walau jaringan lelet. Tirai baru
// dimunculkan bila pemuatan melewati ambang singkat, agar navigasi cepat tidak berkedip.
const WIPE_DELAY_MS = 120;
// Sekali tirai tampil, ia tidak boleh hilang di tengah animasi hanya karena halaman
// selesai dimuat lebih dulu: animasi masuk 220ms (layout.css) diselesaikan, ditahan
// sesaat, baru animasi keluar. Total tampil minimum dihitung dari tirai muncul.
const WIPE_MIN_VISIBLE_MS = 480;
let wipeEl = null;
let wipeLabelEl = null;
let wipeTimer = null;
let wipeOwner = 0;
let wipeShownAt = 0;

function ensureWipe() {
  if (wipeEl?.isConnected) return wipeEl;
  // Pakai ulang elemen tirai milik topbar.js bila sudah ada, jangan buat duplikat.
  wipeEl = document.querySelector(".bp-wipe");
  if (!wipeEl) {
    wipeEl = document.createElement("div");
    wipeEl.className = "bp-wipe";
    wipeEl.setAttribute("aria-hidden", "true");
    const bar = document.createElement("div");
    bar.className = "bp-wipe-bar";
    const core = document.createElement("div");
    core.className = "bp-wipe-core";
    const mark = document.createElement("img");
    mark.className = "bp-wipe-mark";
    mark.src = "/logo.svg";
    mark.alt = "";
    mark.width = 56;
    mark.height = 56;
    wipeLabelEl = document.createElement("span");
    wipeLabelEl.className = "bp-wipe-label";
    core.append(mark, wipeLabelEl);
    wipeEl.append(bar, core);
    document.body.append(wipeEl);
  } else {
    wipeLabelEl = wipeEl.querySelector(".bp-wipe-label");
  }
  return wipeEl;
}

function scheduleWipe(label, mine) {
  wipeOwner = mine;
  document.body.setAttribute("aria-busy", "true");
  const el = ensureWipe();
  if (wipeLabelEl) wipeLabelEl.textContent = label;
  // Tirai sudah tampil dari navigasi sebelumnya yang belum selesai: cukup ganti label.
  if (el.dataset.phase === "in" || el.dataset.phase === "hold") return;
  clearTimeout(wipeTimer);
  wipeTimer = setTimeout(() => {
    if (mine !== token || wipeOwner !== mine) return;
    el.removeAttribute("data-phase");
    void el.offsetWidth;
    el.dataset.phase = "in";
    wipeShownAt = performance.now();
  }, WIPE_DELAY_MS);
}

function hideWipe(mine) {
  if (wipeOwner !== mine) return;
  wipeOwner = 0;
  clearTimeout(wipeTimer);
  document.body.removeAttribute("aria-busy");
  const el = wipeEl;
  if (!el?.isConnected || !el.dataset.phase) return;
  // Tunggu sisa durasi minimum tampil supaya animasi masuk selesai penuh;
  // bila navigasi baru mengambil alih tirai (phase kembali "in"), jangan ditutup.
  const wait = Math.max(0, WIPE_MIN_VISIBLE_MS - (performance.now() - wipeShownAt));
  setTimeout(() => {
    if (!el.isConnected || el.dataset.phase !== "in") return;
    el.dataset.phase = "out";
    setTimeout(() => {
      if (el.dataset.phase === "out") el.removeAttribute("data-phase");
    }, 220);
  }, wait);
}

export async function loadRoute(route) {
  for (const load of route.setup || []) await load();
  if (route.page) {
    const page = await route.page();
    return { Page: page.default, logic: route.logic };
  }
  const [main, dialogs] = await Promise.all([route.main(), route.dialogs()]);
  return { Main: main.default, Dialogs: dialogs.default, Page: null, logic: route.logic };
}

// Logika halaman dijalankan sesudah markup siap, dalam urutan deklarasinya.
async function runLogic(loaders = []) {
  for (const load of loaders) {
    const mod = await load();
    if (typeof mod.default === "function") await mod.default();
  }
}

function sameLinks(link, href) {
  return new URL(link.href, location.href).pathname === href;
}

// Siapkan CSS halaman tujuan. Link yang sama di awal daftar dipertahankan; sisanya diganti.
// Link baru dimuat dengan media="print" lebih dulu, lalu diaktifkan bersamaan dengan pergantian DOM.
export async function prepareCss(list) {
  const have = [...document.head.querySelectorAll("link[data-kq-css]")];
  let keep = 0;
  while (keep < have.length && keep < list.length && sameLinks(have[keep], list[keep])) keep += 1;
  const drop = have.slice(keep);
  const added = list.slice(keep).map((href) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.media = "print";
    link.setAttribute("data-kq-css", "");
    document.head.append(link);
    return link;
  });
  await Promise.all(
    added.map((link) => new Promise((resolve) => {
      link.addEventListener("load", resolve, { once: true });
      link.addEventListener("error", resolve, { once: true });
    }))
  );
  return {
    commit() {
      // Aktifkan CSS baru sebelum melepas yang lama: tidak ada celah tanpa CSS
      // halaman yang bisa terlukis sebagai kedipan latar putih.
      for (const link of added) link.media = "all";
      for (const link of drop) link.remove();
    },
    abort() {
      for (const link of added) link.remove();
    },
  };
}

function swapTo(route, loaded) {
  getOptionalRuntimeApi("Topbar")?.lepas?.();
  getOptionalRuntimeApi("Tour")?.lepas?.();
  document.title = route.title;
  document.body.className = route.bodyClass || "";
  // Kode halaman lama kadang mengganti seluruh isi <main> (termasuk penanda milik Svelte), jadi blok dinamis
  // tidak aman dipakai untuk bertukar halaman. Kerangka dipasang ulang utuh di posisi yang sama.
  unmount(instance);
  app.Page = loaded.Page;
  app.Main = loaded.Main;
  app.Dialogs = loaded.Dialogs;
  instance = mount(App, { target: document.body, anchor });
  flushSync();
}

export async function navigate(rawUrl, { push = true, label = "" } = {}) {
  // Bentuk alamat lama (mis. /proyek.html?id=5) diubah ke bentuk barunya sebelum rute dicari.
  const url = cleanUrl(rawUrl);
  const route = routeFor(url.pathname);
  if (!route?.spa) {
    location.href = url.href;
    return;
  }
  const mine = ++token;
  const labelTirai = label && label.length <= 28 ? label : route.title.split(" — ")[0];
  scheduleWipe(labelTirai, mine);
  let loaded;
  let css;
  try {
    loaded = await loadRoute(route);
    css = await prepareCss(route.css);
  } catch (error) {
    // Tirai dibiarkan tampil: halaman akan dimuat ulang penuh oleh browser.
    console.error("Gagal memuat halaman, memuat ulang penuh.", error);
    location.href = url.href;
    return;
  }
  if (mine !== token) {
    css.abort();
    return;
  }

  endScope();
  if (push) history.pushState(null, "", url.href);
  // CSS tujuan aktif dulu, baru DOM diganti: halaman baru tidak pernah
  // dirender di bawah set CSS halaman lama.
  css.commit();
  swapTo(route, loaded);
  hideWipe(mine);
  // ui.js membungkus input password saat dimuat; untuk halaman yang baru dirender, lakukan lagi.
  getRuntimeApi("UI").pasangTogglePassword(document);
  document.activeElement?.blur?.();
  window.scrollTo(0, 0);
  beginScope();
  await runLogic(loaded.logic);
  emitUtEvent({ kind: "route", pathname: location.pathname, search: location.search });
}

function shouldHandle(event, link) {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  if (link.hasAttribute("download")) return null;
  const target = link.getAttribute("target");
  if (target && target !== "_self") return null;
  let url;
  try {
    url = new URL(link.href, location.href);
  } catch {
    return null;
  }
  if (url.origin !== location.origin) return null;
  const tujuan = cleanUrl(url);
  if (!routeFor(tujuan.pathname)?.spa) return null;
  // Hanya hash yang berbeda (atau URL sama persis): biarkan browser yang menangani.
  const sekarang = cleanUrl(new URL(location.href));
  if (tujuan.pathname === sekarang.pathname && tujuan.search === sekarang.search) return null;
  return url;
}

export async function startRouter(mounted, loaded) {
  instance = mounted.instance;
  anchor = mounted.anchor;
  document.addEventListener(
    "click",
    (event) => {
      const link = event.target?.closest?.("a[href]");
      if (!link) return;
      const url = shouldHandle(event, link);
      if (!url) return;
      // Form belum tersimpan: biarkan browser bernavigasi penuh agar peringatan
      // beforeunload tampil, jangan ditelan perpindahan SPA.
      if (getOptionalRuntimeApi("UI")?.hasDirtyForm?.()) return;
      event.preventDefault();
      // Keadaan aktif optimistis pada sidebar agar klik langsung terasa direspons.
      const sidebar = link.closest(".sidebar");
      if (sidebar) {
        sidebar.querySelectorAll('[aria-current="page"]').forEach((node) => node.removeAttribute("aria-current"));
        link.setAttribute("aria-current", "page");
      }
      const label = (link.getAttribute("title") || link.textContent || "").replace(/\s+/g, " ").trim();
      navigate(url, { label });
    },
    true
  );
  window.addEventListener("popstate", () => {
    const url = new URL(location.href);
    if (routeFor(url.pathname)?.spa) navigate(url, { push: false });
    else location.reload();
  });
  beginScope();
  await runLogic(loaded.logic);
  emitUtEvent({ kind: "route", pathname: location.pathname, search: location.search });
}
