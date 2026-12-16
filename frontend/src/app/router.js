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
      for (const link of drop) link.remove();
      for (const link of added) link.media = "all";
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

export async function navigate(rawUrl, { push = true } = {}) {
  // Bentuk alamat lama (mis. /proyek.html?id=5) diubah ke bentuk barunya sebelum rute dicari.
  const url = cleanUrl(rawUrl);
  const route = routeFor(url.pathname);
  if (!route?.spa) {
    location.href = url.href;
    return;
  }
  const mine = ++token;
  let loaded;
  let css;
  try {
    loaded = await loadRoute(route);
    css = await prepareCss(route.css);
  } catch (error) {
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
  swapTo(route, loaded);
  css.commit();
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
      event.preventDefault();
      navigate(url);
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
