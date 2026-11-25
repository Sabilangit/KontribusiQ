(() => {
  const form = document.getElementById("authForm");
  const wadahPesan = document.getElementById("pesan");
  const tombol = form.querySelector("button[type=submit]");
  const mode = form.dataset.mode;

  // Dialihkan dari halaman yang butuh login atau akun dinonaktifkan.
  const qs = new URLSearchParams(location.search);
  if (mode === "login" && qs.has("nonaktif")) {
    const kotak = document.createElement("div");
    kotak.className = "alert alert-error";
    const p = document.createElement("p");
    p.textContent = "Akun ini tidak aktif. Hubungi admin.";
    kotak.append(UI.ikon("alert-circle"), p);
    wadahPesan.replaceChildren(kotak);
  } else if (mode === "login" && qs.has("lanjut")) {
    const kotak = document.createElement("div");
    kotak.className = "alert alert-info";
    const p = document.createElement("p");
    p.textContent = "Silakan masuk untuk melanjutkan.";
    kotak.append(UI.ikon("info"), p);
    wadahPesan.replaceChildren(kotak);
  }

  // Pesan dari server yang jelas milik satu kolom ditampilkan di bawah kolom itu.
  const PETA_GALAT = {
    "Email sudah terdaftar.": "email",
    "Format email tidak valid.": "email",
    "Password minimal 8 karakter.": "password",
  };

  // Kalau sudah login, langsung ke dashboard.
  fetch("/api/me")
    .then((r) => {
      if (r.ok) location.href = "/dashboard.html";
    })
    .catch(() => {});

  form.querySelectorAll("input").forEach((i) => {
    i.dataset.hint = i.getAttribute("aria-describedby") || "";
  });

  function bersihkanGalat() {
    wadahPesan.replaceChildren();
    form.querySelectorAll(".field-error").forEach((e) => e.remove());
    form.querySelectorAll("[aria-invalid]").forEach((i) => {
      i.removeAttribute("aria-invalid");
      if (i.dataset.hint) i.setAttribute("aria-describedby", i.dataset.hint);
      else i.removeAttribute("aria-describedby");
    });
  }

  function tampilGalat(galat) {
    let pertama = null;
    for (const [nama, pesan] of Object.entries(galat)) {
      const input = form.elements[nama];
      if (!input) continue;
      const id = "galat-" + nama;
      const p = document.createElement("p");
      p.className = "field-error";
      p.id = id;
      p.append(UI.ikon("alert-circle"), document.createTextNode(pesan));
      input.closest(".field").append(p);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", [input.dataset.hint, id].filter(Boolean).join(" "));
      if (!pertama) pertama = input;
    }
    if (pertama) pertama.focus();
  }

  function tampilAlert(teks) {
    const kotak = document.createElement("div");
    kotak.className = "alert alert-error";
    const p = document.createElement("p");
    p.textContent = teks;
    kotak.append(UI.ikon("alert-circle"), p);
    wadahPesan.replaceChildren(kotak);
  }

  function validasi(data) {
    const galat = {};
    if (mode === "register" && !data.nama.trim()) galat.nama = "Nama lengkap wajib diisi.";
    if (!data.email.trim()) galat.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) galat.email = "Format email belum benar.";
    if (!data.password) galat.password = "Password wajib diisi.";
    else if (mode === "register" && data.password.length < 8) galat.password = "Password minimal 8 karakter.";
    if (mode === "register" && data.konfirmasi !== data.password) {
      galat.konfirmasi = "Konfirmasi password tidak sama.";
    }
    return galat;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    bersihkanGalat();

    const data = Object.fromEntries(new FormData(form));
    const galat = validasi(data);
    if (Object.keys(galat).length) {
      tampilGalat(galat);
      return;
    }

    UI.sibuk(tombol, true);
    try {
      const res = await fetch("/api/" + (mode === "register" ? "register" : "login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const hasil = await res.json().catch(() => ({}));
      if (!res.ok) {
        const pesan = hasil.error || "Terjadi kesalahan. Coba lagi.";
        const kolom = PETA_GALAT[pesan];
        if (kolom) tampilGalat({ [kolom]: pesan });
        else tampilAlert(pesan);
        UI.sibuk(tombol, false);
        return;
      }
      location.href = "/dashboard.html";
    } catch {
      tampilAlert("Tidak bisa terhubung ke server. Periksa koneksimu lalu coba lagi.");
      UI.sibuk(tombol, false);
    }
  });
})();