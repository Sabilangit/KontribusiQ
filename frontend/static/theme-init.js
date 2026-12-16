/* Tema awal sebelum paint pertama. Skrip klasik kecil ini dimuat di <head>
   (memblokir parse sesaat) supaya HTML prerender tidak sempat tampil dengan
   variabel terang bawaan :root lalu berkedip putih sebelum ui.js berjalan.
   Logikanya cermin getTheme/getAccent di src/lib/ui.js; jaga keduanya selaras. */
(function () {
  var theme = null;
  var accent = null;
  try {
    theme = localStorage.getItem("kontribusiq-theme");
    accent = localStorage.getItem("kontribusiq-accent");
  } catch (e) {
    // Abaikan bila localStorage tidak tersedia.
  }
  if (["light", "warm", "dark"].indexOf(theme) < 0) {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-theme", theme);
  if (["teal", "indigo", "amber"].indexOf(accent) >= 0) {
    document.documentElement.setAttribute("data-accent", accent);
  }
})();
