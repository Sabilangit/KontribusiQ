# KontribusiQ frontend

Vite + Svelte 5 multi-page app. Every `frontend/<halaman>.html` is one page (same URLs as before, e.g. `/dashboard.html`).

```
<halaman>.html                 page head (title, meta, CSS links) + module entry
src/pages/<halaman>/Page.svelte  page markup (Svelte component)
src/pages/<halaman>/main.js      mounts the page, then loads the page logic
src/pages/<halaman>/*.js         page logic (imperative DOM code carried over from the old public/*.js)
src/lib/*.js                     shared modules (ui, app, topbar, komponen, tour, auth)
src/components/AppShell.svelte   skip link + topbar container + <main> shared by app pages
static/                          copied as-is to dist/ (css/, icons, manifest, sw.js, robots, sitemap, audio, video)
scripts/prerender.mjs            post-build: renders each Page.svelte into dist/*.html and fills the service-worker precache list
```

Commands (from the repo root): `npm run build`, `npm run lint:frontend`, `npm run dev:frontend`.

## Status of the migration

The first phase is a like-for-like move: no UI change. Page markup lives in Svelte components and is prerendered at build time,
so first paint matches the old static HTML. The page logic is still the old imperative code (it is loaded as ES modules after
the page mounts). Shared helpers still use globals (`UI`, `K`, `Topbar`, `api`, `el`, ...), declared in `eslint.config.js`.
CSS is served unchanged from `static/css` so the cascade order stays identical.

Next phases (one page at a time): replace imperative DOM code with reactive Svelte components, remove the legacy globals, bundle CSS.
