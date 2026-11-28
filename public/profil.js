(async () => {
  const user = await Topbar.pasang({ aktif: "profil", konteks: ["Akunku", "Profil Saya"] });
  const formProfil = document.getElementById("formProfil");
  const formPassword = document.getElementById("formPassword");
  const pesanProfil = document.getElementById("pesanProfil");
  const pesanPassword = document.getElementById("pesanPassword");
  const inputNama = document.getElementById("nama");
  inputNama.value = user.nama;
  document.getElementById("email").value = user.email;

  const bagianNama = String(user.nama || "").trim().split(/\s+/).filter(Boolean);
  document.getElementById("profilAvatar").textContent =
    ((bagianNama[0] || "?").charAt(0) + (bagianNama[1] || "").charAt(0)).toUpperCase();
  document.getElementById("profilNama").textContent = user.nama;
  document.getElementById("profilEmail").textContent = user.email;
  const labelPeran = {
    admin: "Administrator",
    dosen: "Dosen Pengampu",
    ketua: "Mahasiswa · Ketua Proyek",
    mahasiswa: "Mahasiswa",
  };
  document.getElementById("profilPeran").textContent = labelPeran[user.peranNavigasi] || labelPeran[user.role] || user.role;

  const PETA_GALAT_PASS = {
    "Password lama salah.": "password_lama",
    "Password baru minimal 8 karakter.": "password_baru",
    "Password minimal 8 karakter.": "password_baru",
  };

  function tampilAlert(wadah, teks) {
    wadah.replaceChildren(
      el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, teks))
    );
  }

  formProfil.addEventListener("submit", async (event) => {
    event.preventDefault();
    UI.bersihkanGalat(formProfil);
    pesanProfil.replaceChildren();

    const nama = inputNama.value.trim();
    if (!nama) {
      UI.tampilGalat(formProfil, { nama: "Nama lengkap wajib diisi." });
      return;
    }

    const tombol = formProfil.querySelector("button[type=submit]");
    UI.sibuk(tombol, true);
    try {
      await api("/api/profile", { method: "PATCH", body: { nama } });
      UI.toast("Profil berhasil diperbarui.", "success");
      setTimeout(() => location.reload(), 700);
    } catch (error) {
      tampilAlert(pesanProfil, error.message);
    } finally {
      UI.sibuk(tombol, false);
    }
  });

  formPassword.addEventListener("submit", async (event) => {
    event.preventDefault();
    UI.bersihkanGalat(formPassword);
    pesanPassword.replaceChildren();

    const password_lama = document.getElementById("passwordLama").value;
    const password_baru = document.getElementById("passwordBaru").value;
    const konfirmasi_password = document.getElementById("konfirmasiPassword").value;

    const galat = {};
    if (!password_lama) galat.password_lama = "Password lama wajib diisi.";
    if (!password_baru) galat.password_baru = "Password baru wajib diisi.";
    else if (password_baru.length < 8) galat.password_baru = "Password baru minimal 8 karakter.";
    if (!konfirmasi_password) galat.konfirmasi_password = "Ulangi password baru.";
    else if (konfirmasi_password !== password_baru) galat.konfirmasi_password = "Konfirmasi password tidak sama.";
    if (Object.keys(galat).length) {
      UI.tampilGalat(formPassword, galat);
      return;
    }

    const tombol = formPassword.querySelector("button[type=submit]");
    UI.sibuk(tombol, true);
    try {
      await api("/api/password", { method: "PATCH", body: { password_lama, password_baru } });
      formPassword.reset();
      UI.toast("Password berhasil diubah.", "success");
    } catch (error) {
      const kolom = PETA_GALAT_PASS[error.message];
      if (kolom) UI.tampilGalat(formPassword, { [kolom]: error.message });
      else tampilAlert(pesanPassword, error.message);
    } finally {
      UI.sibuk(tombol, false);
    }
  });
})();
