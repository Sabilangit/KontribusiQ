// Buka/tutup <dialog> dengan animasi dua arah yang sama di semua halaman:
// masuk dari .dialog[open] (shell.css), keluar lewat kelas .is-closing —
// dialog baru benar-benar ditutup setelah animasi selesai.
export const DURASI_DIALOG_KELUAR = 180;

const timerDialog = new WeakMap();

function gerakDikurangi() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function bukaDialog(dialog) {
  if (!dialog) return;
  clearTimeout(timerDialog.get(dialog));
  dialog.classList.remove("is-closing");
  if (!dialog.open) dialog.showModal();
}

export function tutupDialog(dialog) {
  if (!dialog || !dialog.open || dialog.classList.contains("is-closing")) {
    return Promise.resolve();
  }
  if (gerakDikurangi()) {
    dialog.close();
    return Promise.resolve();
  }
  dialog.classList.add("is-closing");
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      dialog.classList.remove("is-closing");
      if (dialog.open) dialog.close();
      resolve();
    }, DURASI_DIALOG_KELUAR);
    timerDialog.set(dialog, timer);
  });
}

// Escape dan klik backdrop menutup dengan animasi keluar, bukan seketika.
// bolehTutup: () => boolean untuk menahan penutupan (mis. saat menyimpan).
export function pasangDialogAnimasi(dialog, bolehTutup = () => true) {
  if (!dialog || dialog.dataset.animasiTerpasang) return;
  dialog.dataset.animasiTerpasang = "1";
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (bolehTutup()) void tutupDialog(dialog);
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog && bolehTutup()) void tutupDialog(dialog);
  });
}
