import { flushSync, hydrate, mount } from "svelte";
import "../lib/ui.js";
import App from "./App.svelte";
import { routeFor } from "./routes.js";
import { loadRoute, prepareCss, startRouter } from "./router.js";
import { installScope } from "./scope.js";
import { app } from "./state.svelte.js";

const route = routeFor(location.pathname);
if (!route) {
  location.replace("/404.html");
} else {
  const loaded = await loadRoute(route);
  const css = await prepareCss(route.css);
  css.commit();
  app.Main = loaded.Main;
  app.Dialogs = loaded.Dialogs;
  app.Page = loaded.Page;
  document.title = route.title;
  document.body.className = route.bodyClass || "";

  if (route.clean && location.pathname.endsWith(".html")) {
    history.replaceState(null, "", location.pathname.replace(/\.html$/, "") + location.search + location.hash);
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
