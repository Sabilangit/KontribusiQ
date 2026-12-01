(async () => {
  const user = await Topbar.pasang({ aktif: "profil", konteks: ["Akunku", "Profil Saya"] });
  const formProfil = document.getElementById("formProfil");
  const formPassword = document.getElementById("formPassword");
  const pesanProfil = document.getElementById("pesanProfil");
  const pesanPassword = document.getElementById("pesanPassword");
  const pesanFoto = document.getElementById("pesanFoto");
  const profilAvatar = document.getElementById("profilAvatar");
  const inputAvatar = document.getElementById("inputAvatar");
  const btnGantiFoto = document.getElementById("btnGantiFoto");
  const btnHapusFoto = document.getElementById("btnHapusFoto");
  const inputNama = document.getElementById("nama");
  inputNama.value = user.nama;
  document.getElementById("email").value = user.email;

  const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
  const ALLOWED_AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
  let avatarUrlAktif = user.avatar_url || null;

  function inisialNama(nama) {
    const bagian = String(nama || "").trim().split(/\s+/).filter(Boolean);
    return ((bagian[0] || "?").charAt(0) + (bagian[1] || "").charAt(0)).toUpperCase();
  }

  function renderProfilAvatar(url) {
    profilAvatar.replaceChildren();
    if (url) {
      const img = el("img", { class: "avatar-img", src: url, alt: "" });
      img.addEventListener("error", () => {
        profilAvatar.replaceChildren(document.createTextNode(inisialNama(user.nama)));
      });
      profilAvatar.append(img);
    } else {
      profilAvatar.textContent = inisialNama(user.nama);
    }
    btnHapusFoto.hidden = !avatarUrlAktif;
  }

  renderProfilAvatar(avatarUrlAktif);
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

  btnGantiFoto.addEventListener("click", () => {
    pesanFoto.replaceChildren();
    inputAvatar.value = "";
    inputAvatar.click();
  });

  inputAvatar.addEventListener("change", async () => {
    pesanFoto.replaceChildren();
    const file = inputAvatar.files && inputAvatar.files[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      tampilAlert(pesanFoto, "Format foto harus PNG, JPG, atau WEBP.");
      inputAvatar.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      tampilAlert(pesanFoto, "Ukuran foto profil maksimal 2 MB.");
      inputAvatar.value = "";
      return;
    }

    const avatarSebelumnya = avatarUrlAktif;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") renderProfilAvatar(reader.result);
    };
    reader.readAsDataURL(file);

    UI.sibuk(btnGantiFoto, true);
    btnHapusFoto.disabled = true;
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "X-Requested-With": "fetch" },
        body: formData,
      });
      if (res.status === 401) {
        if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
        location.href = "/masuk.html?lanjut=1";
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah foto profil.");

      avatarUrlAktif = (data.user && data.user.avatar_url) || null;
      renderProfilAvatar(avatarUrlAktif);
      if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
      if (typeof Topbar.setAvatar === "function") Topbar.setAvatar(avatarUrlAktif, user.nama);
      UI.toast("Foto profil berhasil diperbarui.", "success");
    } catch (error) {
      avatarUrlAktif = avatarSebelumnya;
      renderProfilAvatar(avatarUrlAktif);
      tampilAlert(pesanFoto, error.message);
    } finally {
      inputAvatar.value = "";
      UI.sibuk(btnGantiFoto, false);
      btnHapusFoto.disabled = false;
    }
  });

  btnHapusFoto.addEventListener("click", async () => {
    pesanFoto.replaceChildren();
    const setuju = await UI.konfirmasi({
      judul: "Hapus foto profil?",
      pesan: "Foto profilmu akan dihapus dan kembali menampilkan inisial nama.",
      labelYa: "Hapus foto",
      labelBatal: "Batal",
      bahaya: true,
    });
    if (!setuju) return;

    UI.sibuk(btnHapusFoto, true);
    btnGantiFoto.disabled = true;
    try {
      await api("/api/profile/avatar", { method: "DELETE" });
      avatarUrlAktif = null;
      renderProfilAvatar(null);
      if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
      if (typeof Topbar.setAvatar === "function") Topbar.setAvatar(null, user.nama);
      UI.toast("Foto profil dihapus.", "success");
    } catch (error) {
      tampilAlert(pesanFoto, error.message);
    } finally {
      UI.sibuk(btnHapusFoto, false);
      btnGantiFoto.disabled = false;
    }
  });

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
