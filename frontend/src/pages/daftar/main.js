import { flushSync, hydrate, mount } from "svelte";
import "../../lib/ui.js";
import Page from "./Page.svelte";

// Markup halaman diprarender saat build (hydrate); pada dev server body masih kosong (mount).
const target = document.body;
const prerendered = target.firstChild?.nodeType === Node.COMMENT_NODE && target.firstChild.data === "[";
if (prerendered) hydrate(Page, { target }); else mount(Page, { target });
flushSync();
// Tampilkan alamat tanpa ".html" (halaman tetap bisa dibuka lewat kedua bentuk).
if (location.pathname.endsWith(".html")) {
  history.replaceState(null, "", location.pathname.replace(/\.html$/, "") + location.search + location.hash);
}

// Logika halaman lama (imperatif) dijalankan setelah markup siap, urutannya sama seperti tag <script> sebelumnya.
await import("../../lib/auth.js");
