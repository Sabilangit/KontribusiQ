import { flushSync, hydrate, mount } from "svelte";
import "../lib/ui.js";
import App from "./App.svelte";
import { cleanUrl, routeFor } from "./routes.js";
import { loadRoute, prepareCss, startRouter } from "./router.js";
import { installScope } from "./scope.js";
import { app } from "./state.svelte.js";

const canonical = cleanUrl(new URL(location.href));
const route = routeFor(canonical.pathname);
if (!route) {
  location.replace("/404.html");
} else if (routeFor(location.pathname) !== route) {
  // Alamat lama menunjuk halaman lain daripada yang dilayani (mis. /proyek.html?id=5): muat ulang ke alamat barunya.
  location.replace(canonical.href);
} else {
  const loaded = await loadRoute(route);
  const css = await prepareCss(route.css);
  css.commit();
  app.Main = loaded.Main;
  app.Dialogs = loaded.Dialogs;
  app.Page = loaded.Page;
  document.title = route.title;
  document.body.className = route.bodyClass || "";

  if (route.clean) {
    const tampil = canonical.pathname + canonical.search + canonical.hash;
    if (tampil !== location.pathname + location.search + location.hash) history.replaceState(null, "", tampil);
  }

  const target = document.body;
  const prerendered = target.firstChild?.nodeType === Node.COMMENT_NODE && target.firstChild.data === "[";
  const instance = prerendered ? hydrate(App, { target }) : mount(App, { target });
  flushSync();
  const anchor = document.createComment("kq-app-end");
  target.append(anchor);

  installScope();
  await startRouter({ instance, anchor }, loaded);
}
