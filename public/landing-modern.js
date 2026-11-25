/* Animasi muncul saat scroll. Tanpa JS atau saat reduced-motion, konten tetap tampil normal. */
(() => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const els = document.querySelectorAll(".section-intro, .context-heading, .prose, .issue-ledger li, .role-ledger li, .weight-ledger > div, .task-ledger, .cta-inner");
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("lm-in"); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  els.forEach((el, i) => { el.classList.add("lm-rv"); el.style.transitionDelay = (i % 3) * 80 + "ms"; io.observe(el); });
})();
