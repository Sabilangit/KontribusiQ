/* Alias transisi satu release: HTML baru memakai skrip inline tema awal di
   head (lihat frontend/index.html), tetapi tab yang terbuka sebelum deploy
   masih meminta /theme-init.js dari HTML lama. Berkas ini menjaga permintaan
   itu tidak 404 selama transisi; server menyajikannya must-revalidate dan
   service worker network-first seperti kode statis tanpa hash lainnya.
   Hapus berkas ini pada release berikutnya, bersama alias CSS nama polos.
   Logikanya cermin skrip inline di index.html dan getTheme/getAccent di
   src/lib/ui.js; jaga ketiganya selaras selama alias ini ada. */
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
