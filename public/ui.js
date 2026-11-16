/* Fungsi UI bersama KontribusiQ */
(() => {
  const NS = "http://www.w3.org/2000/svg";

  // Membuat elemen ikon dari icons.svg.
  function ikon(nama, kelas = "") {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", ("icon " + kelas).trim());
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS(NS, "use");
    use.setAttribute("href", "/icons.svg#" + nama);
    svg.append(use);
    return svg;
  }

  // Menandai tombol sedang memproses (mencegah klik ganda).
  function sibuk(tombol, aktif) {
    tombol.disabled = aktif;
    if (aktif) tombol.setAttribute("aria-busy", "true");
    else tombol.removeAttribute("aria-busy");
  }

  // Notifikasi singkat: jenis = success | error | warning | info.
  let wadah = null;
  function toast(pesan, jenis = "info") {
    if (!wadah) {
      wadah = document.createElement("div");
      wadah.className = "toasts";
      wadah.setAttribute("role", "region");
      wadah.setAttribute("aria-label", "Notifikasi");
      document.body.append(wadah);
    }

    const ikonJenis = {
      success: "check-circle",
      error: "alert-circle",
      warning: "alert-triangle",
      info: "info",
    };
    const el = document.createElement("div");
    el.className = "toast toast-" + jenis;
    el.setAttribute("role", jenis === "error" ? "alert" : "status");

    const status = ikon(ikonJenis[jenis] || "info", "icon-status");
    const teks = document.createElement("p");
    teks.textContent = pesan;
    const tutup = document.createElement("button");
    tutup.type = "button";
    tutup.className = "toast-close";
    tutup.setAttribute("aria-label", "Tutup notifikasi");
    tutup.append(ikon("x"));

    el.append(status, teks, tutup);
    wadah.append(el);

    let timer = null;
    function hapus() {
      clearTimeout(timer);
      el.classList.add("keluar");
      setTimeout(() => el.remove(), 180);
    }
    function mulai() {
      timer = setTimeout(hapus, jenis === "error" ? 8000 : 5000);
    }
    tutup.addEventListener("click", hapus);
    el.addEventListener("mouseenter", () => clearTimeout(timer));
    el.addEventListener("mouseleave", mulai);
    el.addEventListener("focusin", () => clearTimeout(timer));
    el.addEventListener("focusout", mulai);
    mulai();
  }

  // Error per kolom form: ikon + teks di bawah kolom, aria-invalid, fokus ke kolom pertama.
  function petunjukAwal(input) {
    if (input.dataset.hint === undefined) {
      input.dataset.hint = input.getAttribute("aria-describedby") || "";
    }
    return input.dataset.hint;
  }

  function bersihkanGalat(form) {
    form.querySelectorAll(".field-error").forEach((e) => e.remove());
    form.querySelectorAll("[aria-invalid]").forEach((i) => {
      i.removeAttribute("aria-invalid");
      const awal = petunjukAwal(i);
      if (awal) i.setAttribute("aria-describedby", awal);
      else i.removeAttribute("aria-describedby");
    });
  }

  function tampilGalat(form, galat) {
    let pertama = null;
    for (const [nama, pesan] of Object.entries(galat)) {
      const input = form.elements[nama];
      if (!input) continue;
      const id = (form.id || "form") + "-galat-" + nama;
      const p = document.createElement("p");
      p.className = "field-error";
      p.id = id;
      p.append(ikon("alert-circle"), document.createTextNode(pesan));
      input.closest(".field").append(p);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", [petunjukAwal(input), id].filter(Boolean).join(" "));
      if (!pertama) pertama = input;
    }
    if (pertama) pertama.focus();
  }

  // Dialog bawaan browser (<dialog>): fokus terkunci dan Esc menutup secara otomatis.
  // Tambahan: klik di area gelap menutup dialog.
  function pasangDialog(dialog) {
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
  }

  window.UI = { ikon, sibuk, toast, bersihkanGalat, tampilGalat, pasangDialog };
})();