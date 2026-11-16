(() => {
  const tombol = document.getElementById("menuToggle");
  const panel = document.getElementById("navLinks");
  const label = tombol.querySelector(".sr-only");

  document.getElementById("year").textContent = new Date().getFullYear();

  function atur(buka) {
    tombol.setAttribute("aria-expanded", String(buka));
    panel.dataset.open = String(buka);
    label.textContent = buka ? "Tutup menu" : "Buka menu";
  }
  const terbuka = () => tombol.getAttribute("aria-expanded") === "true";

  tombol.addEventListener("click", () => atur(!terbuka()));

  // Tutup menu setelah memilih tautan.
  panel.addEventListener("click", (e) => {
    if (e.target.closest("a")) atur(false);
  });

  // Tutup dengan Esc (fokus kembali ke tombol) atau klik di luar menu.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && terbuka()) {
      atur(false);
      tombol.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (terbuka() && !e.target.closest(".nav")) atur(false);
  });

  // Reset saat layar dilebarkan.
  window.matchMedia("(min-width: 768px)").addEventListener("change", (e) => {
    if (e.matches) atur(false);
  });
})();