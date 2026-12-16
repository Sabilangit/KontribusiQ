/* Fungsi bantu bersama untuk halaman aplikasi */
const KQ_SHELL_CACHE_KEY = "kontribusiq-shell-v1";
const KQ_DASH_CACHE_KEY = "kontribusiq-dash-v1";

function bersihkanCacheSesi() {
  try {
    sessionStorage.removeItem(KQ_SHELL_CACHE_KEY);
    sessionStorage.removeItem(KQ_DASH_CACHE_KEY);
  } catch {
    // Abaikan bila sessionStorage tidak tersedia.
  }
}

function invalidasiCacheData(url) {
  try {
    sessionStorage.removeItem(KQ_DASH_CACHE_KEY);
    if (typeof url === "string" && (url.startsWith("/api/profile") || url.startsWith("/api/projects") || url.startsWith("/api/admin/users"))) {
      sessionStorage.removeItem(KQ_SHELL_CACHE_KEY);
    }
  } catch {
    // Abaikan bila sessionStorage tidak tersedia.
  }
}

function emitUtEvent(payload) {
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage({ type: "KQ_UT_EVENT", ...payload }, "*");
    }
  } catch {
    // Abaikan jika postMessage tidak diizinkan.
  }
}

async function api(url, opsi = {}) {
  const method = (opsi.method || "GET").toUpperCase();
  const headers = { "X-Requested-With": "fetch" };
  if (opsi.body) headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method,
    headers,
    body: opsi.body ? JSON.stringify(opsi.body) : undefined,
  });
  if (res.status === 401) {
    bersihkanCacheSesi();
    location.href = "/masuk.html?lanjut=1";
    throw new Error("Belum login.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
    bersihkanCacheSesi();
    location.href = "/masuk.html?nonaktif=1";
    throw new Error(data.error);
  }
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
  emitUtEvent({ kind: "api", method, url, pathname: location.pathname });
  if (method !== "GET" && method !== "HEAD") {
    invalidasiCacheData(url);
  }
  return data;
}

function el(tag, attrs = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else e.setAttribute(k, v);
  }
  for (const a of anak) if (a) e.append(a);
  return e;
}

function formatTanggal(s) {
  if (!s) return "Tanpa deadline";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}
export { api, el, emitUtEvent, formatTanggal, invalidasiCacheData, bersihkanCacheSesi };
