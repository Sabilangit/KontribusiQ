import { flushSync, hydrate, mount } from "svelte";

import Page from "./Page.svelte";

// Markup halaman diprarender saat build (hydrate); pada dev server body masih kosong (mount).
const target = document.body;
const prerendered = target.firstChild?.nodeType === Node.COMMENT_NODE && target.firstChild.data === "[";
if (prerendered) hydrate(Page, { target }); else mount(Page, { target });
flushSync();

// Logika halaman lama (imperatif) dijalankan setelah markup siap, urutannya sama seperti tag <script> sebelumnya.
await import("./seo-schema.js");
await import("./editorial.js");
