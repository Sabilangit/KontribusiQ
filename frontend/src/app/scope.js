// Lingkup satu halaman. Kode halaman lama ditulis dengan asumsi halaman dimuat ulang tiap pindah,
// jadi saat router berpindah halaman kita harus membersihkan sisa halaman sebelumnya:
//  - listener di window/document yang dipasang selama halaman aktif dilepas;
//  - respons fetch yang datang setelah halaman ditinggalkan dibuang, supaya tidak menulis ke DOM halaman baru.
let installed = false;
let recording = false;
let generation = 0;
const records = [];

export function installScope() {
  if (installed) return;
  installed = true;

  const nativeAdd = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function addEventListener(type, listener, options) {
    if (recording && (this === window || this === document)) records.push([this, type, listener, options]);
    return nativeAdd.call(this, type, listener, options);
  };

  const nativeFetch = window.fetch.bind(window);
  const never = () => new Promise(() => {});
  window.fetch = function fetch(...args) {
    const owner = generation;
    return nativeFetch(...args).then(
      (res) => (owner === generation ? res : never()),
      (err) => (owner === generation ? Promise.reject(err) : never())
    );
  };
}

export function beginScope() {
  recording = true;
}

export function endScope() {
  generation += 1;
  recording = false;
  for (const [target, type, listener, options] of records.splice(0)) {
    target.removeEventListener(type, listener, options);
  }
}
