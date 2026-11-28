/* Fungsi bantu bersama untuk halaman aplikasi */
async function api(url, opsi = {}) {
  const headers = { "X-Requested-With": "fetch" };
  if (opsi.body) headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method: opsi.method || "GET",
    headers,
    body: opsi.body ? JSON.stringify(opsi.body) : undefined,
  });
  if (res.status === 401) {
    location.href = "/masuk.html?lanjut=1";
    throw new Error("Belum login.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
    location.href = "/masuk.html?nonaktif=1";
    throw new Error(data.error);
  }
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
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