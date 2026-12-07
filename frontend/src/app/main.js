import { flushSync, hydrate, mount } from "svelte";
import "../lib/ui.js";
import "../lib/app.js";
import "../lib/topbar.js";
import "../lib/komponen.js";
import App from "./App.svelte";
import { routeFor } from "./routes.js";
import { startRouter } from "./router.js";
import { installScope } from "./scope.js";
import { app } from "./state.svelte.js";

const route = routeFor(location.pathname);
const [main, dialogs, logic] = await Promise.all([
  route.main(),
  route.dialogs(),
  Promise.all(route.logic.map((load) => load())),
]);
app.Main = main.default;
app.Dialogs = dialogs.default;

// Markup halaman diprarender saat build (hydrate); pada dev server body masih kosong (mount).
const target = document.body;
const prerendered = target.firstChild?.nodeType === Node.COMMENT_NODE && target.firstChild.data === "[";
const instance = prerendered ? hydrate(App, { target }) : mount(App, { target });
flushSync();
// Penanda akhir kerangka: router memasang ulang kerangka tepat di depannya.
const anchor = document.createComment("kq-app-end");
target.append(anchor);

// Tampilkan alamat tanpa ".html" (halaman tetap bisa dibuka lewat kedua bentuk).
if (location.pathname.endsWith(".html")) {
  history.replaceState(null, "", location.pathname.replace(/\.html$/, "") + location.search + location.hash);
}

installScope();
await startRouter({ instance, anchor }, { logic });
