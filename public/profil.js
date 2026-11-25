(async () => {
  const user = await Topbar.pasang({ aktif: "profil", konteks: ["Akunku", "Profil Saya"] });
  const formProfil = document.getElementById("formProfil");
  const formPassword = document.getElementById("formPassword");
  document.getElementById("nama").value = user.nama;
  document.getElementById("email").value = user.email;

  formProfil.addEventListener("submit", async (event) => {
    event.preventDefault();
    const tombol = formProfil.querySelector("button");
    UI.sibuk(tombol, true);
    try {
      const nama = document.getElementById("nama").value.trim();
      await api("/api/profile", { method: "PATCH", body: { nama } });
      UI.toast("Profil berhasil diperbarui.", "success");
      setTimeout(() => location.reload(), 700);
    } catch (error) {
      document.getElementById("pesanProfil").replaceChildren(el("div", { class: "alert alert-error" }, el("p", {}, error.message)));
    } finally {
      UI.sibuk(tombol, false);
    }
  });

  formPassword.addEventListener("submit", async (event) => {
    event.preventDefault();
    const tombol = formPassword.querySelector("button");
    UI.sibuk(tombol, true);
    try {
      const password_lama = document.getElementById("passwordLama").value;
      const password_baru = document.getElementById("passwordBaru").value;
      await api("/api/password", { method: "PATCH", body: { password_lama, password_baru } });
      formPassword.reset();
      UI.toast("Password berhasil diubah.", "success");
    } catch (error) {
      document.getElementById("pesanPassword").replaceChildren(el("div", { class: "alert alert-error" }, el("p", {}, error.message)));
    } finally {
      UI.sibuk(tombol, false);
    }
  });
})();
