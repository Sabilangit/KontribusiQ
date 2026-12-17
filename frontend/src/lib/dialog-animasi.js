// Buka/tutup <dialog> dengan animasi dua arah yang sama di semua halaman:
// masuk dari .dialog[open] (shell.css), keluar lewat kelas .is-closing —
// dialog baru benar-benar ditutup setelah animasi selesai.
export const DURASI_DIALOG_KELUAR = 180;

// Penutupan yang sedang berjalan per dialog: { timer, resolve, promise }.
// Disimpan supaya bukaDialog() di tengah animasi keluar bisa menyelesaikan
// promise tutupDialog() yang tertunda, bukan menggantungkannya.
const penutupanDialog = new WeakMap();

function gerakDikurangi() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function bukaDialog(dialog) {
  if (!dialog) return;
  const tertunda = penutupanDialog.get(dialog);
  if (tertunda) {
    clearTimeout(tertunda.timer);
    penutupanDialog.delete(dialog);
    tertunda.resolve();
  }
  dialog.classList.remove("is-closing");
  dialog.inert = false;
  if (!dialog.open) dialog.showModal();
}

export function tutupDialog(dialog) {
  if (!dialog || !dialog.open) {
    return Promise.resolve();
  }
  const berjalan = penutupanDialog.get(dialog);
  if (berjalan) return berjalan.promise;
  if (dialog.classList.contains("is-closing")) {
    return Promise.resolve();
  }
  if (gerakDikurangi()) {
    dialog.close();
    return Promise.resolve();
  }
  dialog.classList.add("is-closing");
  // Selama animasi keluar dialog tidak interaktif: klik/ketik (mis. Batal
  // lalu Simpan) tidak boleh tembus. CSS .is-closing juga pointer-events:
  // none sebagai lapis kedua.
  dialog.inert = true;
  let resolvePenutupan;
  const promise = new Promise((resolve) => {
    resolvePenutupan = resolve;
  });
  const timer = setTimeout(() => {
    penutupanDialog.delete(dialog);
    dialog.classList.remove("is-closing");
    dialog.inert = false;
    if (dialog.open) dialog.close();
    resolvePenutupan();
  }, DURASI_DIALOG_KELUAR);
  penutupanDialog.set(dialog, { timer, resolve: resolvePenutupan, promise });
  return promise;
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
