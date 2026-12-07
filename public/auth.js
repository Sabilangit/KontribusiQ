(() => {
  const form = document.getElementById("authForm");
  const wadahPesan = document.getElementById("pesan");
  const tombol = form.querySelector("button[type=submit]");
  const mode = form.dataset.mode;

  // Pasang tombol ganti tema (Editorial Light / Night) pada bilah atas halaman auth.
  const authBar = document.querySelector(".auth-bar");
  if (authBar && typeof UI !== "undefined" && typeof UI.toggleTheme === "function") {
    const btnTema = document.createElement("button");
    btnTema.type = "button";
    btnTema.className = "btn btn-quiet btn-sm";
    btnTema.setAttribute("aria-label", "Ganti tema gelap atau terang");
    const sinkron = () => {
      const gelap = UI.getTheme() === "dark";
      btnTema.replaceChildren(UI.ikon(gelap ? "sun" : "moon"), gelap ? "Terang" : "Gelap");
      btnTema.setAttribute("aria-pressed", String(gelap));
    };
    sinkron();
    btnTema.addEventListener("click", () => UI.toggleTheme());
    window.addEventListener("kontribusiq:theme", sinkron);
    authBar.append(btnTema);
  }

  // Dialihkan dari halaman yang butuh login atau akun dinonaktifkan.
  const qs = new URLSearchParams(location.search);
  const resetTokenFromUrl = mode === "reset" ? (qs.get("token") || "").trim() : "";
  if (mode === "reset" && resetTokenFromUrl && typeof history !== "undefined" && typeof history.replaceState === "function") {
    try {
      history.replaceState(null, "", location.pathname);
    } catch {}
  }
  if (mode === "login" && qs.has("nonaktif")) {
    const kotak = document.createElement("div");
    kotak.className = "alert alert-error";
    const p = document.createElement("p");
    p.textContent = "Akun ini tidak aktif. Hubungi admin.";
    kotak.append(UI.ikon("alert-circle"), p);
    wadahPesan.replaceChildren(kotak);
  } else if (mode === "login" && qs.has("verified")) {
    const kotak = document.createElement("div");
    kotak.className = "alert alert-success";
    const p = document.createElement("p");
    p.textContent = "Email berhasil diverifikasi. Silakan masuk ke akunmu.";
    kotak.append(UI.ikon("check-circle"), p);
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

  // Kalau sudah login, langsung ke dashboard (kecuali saat reset password).
  if (mode !== "reset") {
    fetch("/api/me")
      .then((r) => {
        if (r.ok) location.href = "/dashboard.html";
      })
      .catch(() => {});
  }

  function tampilAlert(teks, jenis = "error") {
    const kotak = document.createElement("div");
    kotak.className = "alert alert-" + jenis;
    const p = document.createElement("p");
    p.textContent = teks;
    const namaIkon = jenis === "success" ? "check-circle" : jenis === "info" ? "info" : "alert-circle";
    kotak.append(UI.ikon(namaIkon), p);
    wadahPesan.replaceChildren(kotak);
  }

  function validasiKolom(nama, data) {
    if (nama === "nama" && mode === "register") {
      return !data.nama.trim() ? "Nama lengkap wajib diisi." : "";
    }
    if (nama === "email" && mode !== "reset") {
      if (!data.email.trim()) return "Email wajib diisi.";
      if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) return "Format email belum benar.";
      return "";
    }
    if (nama === "password" && mode !== "forgot") {
      if (!data.password) return "Password wajib diisi.";
      if ((mode === "register" || mode === "reset") && data.password.length < 8) return "Password minimal 8 karakter.";
      return "";
    }
    if (nama === "konfirmasi" && (mode === "register" || mode === "reset")) {
      return data.konfirmasi !== data.password ? "Konfirmasi password tidak sama." : "";
    }
    return "";
  }

  function validasi(data) {
    const galat = {};
    const fields =
      mode === "forgot"
        ? ["email"]
        : mode === "reset"
          ? ["password", "konfirmasi"]
          : ["nama", "email", "password", "konfirmasi"];
    for (const nama of fields) {
      const pesan = validasiKolom(nama, data);
      if (pesan) galat[nama] = pesan;
    }
    return galat;
  }

  form.querySelectorAll("input").forEach((input) => {
    input.addEventListener("blur", () => {
      const data = Object.fromEntries(new FormData(form));
      if (!input.value && !input.hasAttribute("aria-invalid")) return;
      const pesan = validasiKolom(input.name, data);
      if (pesan) UI.tampilGalat(form, { [input.name]: pesan }, { fokus: false });
      else UI.bersihkanGalat(form, input.name);
    });
    input.addEventListener("input", () => {
      if (!input.hasAttribute("aria-invalid")) return;
      const data = Object.fromEntries(new FormData(form));
      const pesan = validasiKolom(input.name, data);
      if (!pesan) UI.bersihkanGalat(form, input.name);
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    wadahPesan.replaceChildren();
    UI.bersihkanGalat(form);

    const data = Object.fromEntries(new FormData(form));
    const galat = validasi(data);
    if (Object.keys(galat).length) {
      UI.tampilGalat(form, galat);
      return;
    }

    UI.sibuk(tombol, true);
    try {
      let endpoint = mode === "register" ? "/api/register" : "/api/login";
      let payload = data;
      if (mode === "forgot") {
        endpoint = "/api/forgot-password";
        payload = { email: data.email };
      } else if (mode === "reset") {
        const token = resetTokenFromUrl;
        if (!token) {
          tampilAlert("Tautan reset password tidak memiliki token yang valid.");
          UI.sibuk(tombol, false);
          return;
        }
        endpoint = "/api/reset-password";
        payload = { token, password_baru: data.password };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify(payload),
      });
      const hasil = await res.json().catch(() => ({}));
      if (!res.ok) {
        const pesan = hasil.error || "Terjadi kesalahan. Coba lagi.";
        const kolom = PETA_GALAT[pesan];
        if (kolom) UI.tampilGalat(form, { [kolom]: pesan });
        else tampilAlert(pesan);
        UI.sibuk(tombol, false);
        return;
      }

      if (mode === "forgot") {
        form.reset();
        tampilAlert(hasil.message || "Jika email terdaftar, tautan reset password telah dikirim.", "success");
        UI.sibuk(tombol, false);
        return;
      }
      if (mode === "reset") {
        form.reset();
        tampilAlert(hasil.message || "Password berhasil diatur ulang. Mengarahkan ke halaman masuk...", "success");
        setTimeout(() => { location.href = "/masuk.html"; }, 1400);
        return;
      }

      try {
        sessionStorage.removeItem("kontribusiq-shell-v1");
        sessionStorage.removeItem("kontribusiq-dash-v1");
      } catch {
        // Abaikan bila storage tidak tersedia.
      }
      location.href = "/dashboard.html";
    } catch {
      tampilAlert("Tidak bisa terhubung ke server. Periksa koneksimu lalu coba lagi.");
      UI.sibuk(tombol, false);
    }
  });
})();