(async () => {
  const verifyToken = new URLSearchParams(location.search).get("verify_token");
  let verifyOutcome = null;
  if (verifyToken) {
    try {
      const res = await fetch("/api/verify-email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({ token: verifyToken }),
      });
      const data = await res.json().catch(() => ({}));
      verifyOutcome = res.ok
        ? { ok: true, message: data.message || "Email berhasil diverifikasi." }
        : { ok: false, message: data.error || "Tautan verifikasi email tidak valid atau sudah kedaluwarsa." };
    } catch {
      verifyOutcome = { ok: false, message: "Gagal memverifikasi email. Periksa koneksimu lalu coba lagi." };
    }
    history.replaceState({}, "", "/profil.html");
    if (verifyOutcome.ok && typeof Topbar !== "undefined" && typeof Topbar.hapusCacheSesi === "function") {
      Topbar.hapusCacheSesi();
    }
    const meCheck = await fetch("/api/me").catch(() => null);
    if (meCheck && meCheck.status === 401) {
      location.href = verifyOutcome.ok ? "/masuk.html?verified=1" : "/masuk.html?lanjut=1";
      return;
    }
  }

  const user = await Topbar.pasang({ aktif: "profil", konteks: ["Akunku", "Profil Saya"] });
  const formProfil = document.getElementById("formProfil");
  const formPassword = document.getElementById("formPassword");
  const pesanProfil = document.getElementById("pesanProfil");
  const pesanPassword = document.getElementById("pesanPassword");
  const pesanFoto = document.getElementById("pesanFoto");
  const profilAvatar = document.getElementById("profilAvatar");
  const inputAvatar = document.getElementById("inputAvatar");
  const btnGantiFoto = document.getElementById("btnGantiFoto");
  const btnKameraFoto = document.getElementById("btnKameraFoto");
  const btnHapusFoto = document.getElementById("btnHapusFoto");
  const btnVerifEmail = document.getElementById("btnVerifEmail");
  const profilVerifBadge = document.getElementById("profilVerifBadge");
  const inputNama = document.getElementById("nama");
  const inputNim = document.getElementById("nim");
  const inputProdi = document.getElementById("prodi");
  const inputBio = document.getElementById("bio");
  const bioCount = document.getElementById("bioCount");
  const profilAkademik = document.getElementById("profilAkademik");
  const profilBioTeks = document.getElementById("profilBioTeks");
  const profilStats = document.getElementById("profilStats");
  const inputPwBaru = document.getElementById("passwordBaru");
  const pwMeter = document.getElementById("pwMeter");
  const pwLabel = document.getElementById("pwLabel");

  inputNama.value = user.nama || "";
  document.getElementById("email").value = user.email || "";
  if (inputNim) inputNim.value = user.nim || "";
  if (inputProdi) inputProdi.value = user.prodi || "";
  if (inputBio) inputBio.value = user.bio || "";
  if (user.role === "dosen" && document.getElementById("labelNim")) {
    document.getElementById("labelNim").innerHTML = 'NIDN <span class="opsional">(opsional)</span>';
    if (inputNim) inputNim.placeholder = "Contoh: 0412058901";
  } else if (user.role === "mahasiswa" && document.getElementById("labelNim")) {
    document.getElementById("labelNim").innerHTML = 'NIM <span class="opsional">(opsional)</span>';
  }

  const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
  const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
  const ALLOWED_AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
  let avatarUrlAktif = user.avatar_url || null;

  const dlgCrop = document.getElementById("dlgCropAvatar");
  const cropStage = document.getElementById("cropStage");
  const cropCanvas = document.getElementById("cropCanvas");
  const cropZoom = document.getElementById("cropZoom");
  const cropZoomVal = document.getElementById("cropZoomVal");
  const btnResetCrop = document.getElementById("btnResetCrop");
  const btnTutupCrop = document.getElementById("tutupCropAvatar");
  const btnBatalCrop = document.getElementById("batalCropAvatar");
  const btnSimpanCrop = document.getElementById("simpanCropAvatar");
  const pesanCrop = document.getElementById("pesanCrop");
  const STAGE_SIZE = 280;
  const CROP_INSET = 12;
  const CROP_SIZE = STAGE_SIZE - CROP_INSET * 2;
  const EXPORT_SIZE = 512;

  UI.pasangDialog(dlgCrop);
  if (dlgCrop) {
    dlgCrop.addEventListener("close", () => {
      if (inputAvatar) inputAvatar.value = "";
    });
  }

  const cropState = {
    img: null,
    baseScale: 1,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    dragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startOffX: 0,
    startOffY: 0,
  };

  function inisialNama(nama) {
    const bagian = String(nama || "").trim().split(/\s+/).filter(Boolean);
    return ((bagian[0] || "?").charAt(0) + (bagian[1] || "").charAt(0)).toUpperCase();
  }

  function renderProfilAvatar(url) {
    profilAvatar.replaceChildren();
    const safeUrl =
      typeof url === "string" &&
      ((url.startsWith("/") && !/^\/[\/\\]/.test(url)) || /^data:image\/(?:png|jpeg|webp);base64,/i.test(url));
    if (safeUrl) {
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

  function sinkronRingkasanIdentitas(data) {
    document.getElementById("profilNama").textContent = data.nama;
    document.getElementById("profilEmail").textContent = data.email;
    const barisAkademik = [data.nim, data.prodi].filter(Boolean).join(" · ");
    if (profilAkademik) {
      profilAkademik.textContent = barisAkademik;
      profilAkademik.hidden = !barisAkademik;
    }
    if (profilBioTeks) {
      profilBioTeks.textContent = data.bio || "";
      profilBioTeks.hidden = !data.bio;
    }
    if (bioCount && inputBio) {
      bioCount.textContent = `${inputBio.value.length}/240`;
    }
  }

  renderProfilAvatar(avatarUrlAktif);
  sinkronRingkasanIdentitas(user);
  const labelPeran = {
    admin: "Administrator",
    dosen: "Dosen Pengampu",
    ketua: "Mahasiswa · Ketua Proyek",
    mahasiswa: "Mahasiswa",
  };
  document.getElementById("profilPeran").textContent = labelPeran[user.peranNavigasi] || labelPeran[user.role] || user.role;

  const panelPengingatEmail = document.getElementById("panelPengingatEmail");
  const toggleEmailHarian = document.getElementById("toggleEmailHarian");
  const hintEmailHarian = document.getElementById("hintEmailHarian");

  function renderStatusVerifikasi(verified) {
    user.email_verified = Boolean(verified);
    if (profilVerifBadge) {
      profilVerifBadge.hidden = false;
      profilVerifBadge.className = verified ? "badge badge-success" : "badge badge-warning";
      profilVerifBadge.replaceChildren(
        UI.ikon(verified ? "check" : "info"),
        verified ? "Email terverifikasi" : "Email belum terverifikasi"
      );
    }
    if (btnVerifEmail) btnVerifEmail.hidden = Boolean(verified);
    if (hintEmailHarian) {
      hintEmailHarian.classList.toggle("is-warn", !verified);
      hintEmailHarian.textContent = verified
        ? "Email terverifikasi. Ringkasan hanya dikirim jika ada tugas proyek atau tugas individu yang mendesak/terlambat."
        : "Email akunmu belum terverifikasi — verifikasi dulu supaya pengingat harian otomatis bisa dikirim.";
    }
  }
  renderStatusVerifikasi(Boolean(user.email_verified));

  if (panelPengingatEmail && toggleEmailHarian && (user.role === "mahasiswa" || user.role === "dosen")) {
    panelPengingatEmail.hidden = false;
    toggleEmailHarian.checked = Boolean(user.email_reminder_enabled);
    toggleEmailHarian.addEventListener("change", async () => {
      const nextVal = toggleEmailHarian.checked;
      toggleEmailHarian.disabled = true;
      try {
        const res = await api("/api/profile/preferences", {
          method: "PATCH",
          body: { email_reminder_enabled: nextVal },
        });
        user.email_reminder_enabled = Boolean(res.email_reminder_enabled);
        toggleEmailHarian.checked = user.email_reminder_enabled;
        if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
        UI.toast(res.message || "Preferensi pengingat email diperbarui.", "success");
      } catch (err) {
        toggleEmailHarian.checked = !nextVal;
        UI.toast(err.message || "Gagal menyimpan preferensi pengingat email.", "error");
      } finally {
        toggleEmailHarian.disabled = false;
      }
    });
  }

  if (verifyOutcome) {
    if (verifyOutcome.ok) {
      renderStatusVerifikasi(true);
      UI.toast(verifyOutcome.message, "success");
    } else {
      tampilAlert(pesanFoto, verifyOutcome.message);
    }
  }

  if (btnVerifEmail) {
    btnVerifEmail.addEventListener("click", async () => {
      pesanFoto.replaceChildren();
      UI.sibuk(btnVerifEmail, true);
      try {
        const res = await api("/api/verify-email/request", { method: "POST" });
        if (res.already_verified) {
          renderStatusVerifikasi(true);
          UI.toast(res.message, "success");
        } else {
          UI.toast(res.message, res.sent ? "success" : "info");
        }
      } catch (err) {
        tampilAlert(pesanFoto, err.message);
      } finally {
        UI.sibuk(btnVerifEmail, false);
      }
    });
  }

  if (inputBio && bioCount) {
    inputBio.addEventListener("input", () => {
      bioCount.textContent = `${inputBio.value.length}/240`;
    });
  }

  // Ringkasan aktivitas asli dari /api/dashboard
  if (profilStats && typeof Topbar.dashboard === "function") {
    Topbar.dashboard()
      .then((d) => {
        const items =
          user.role === "mahasiswa"
            ? [
                ["Proyek diikuti", (d.proyek || []).length],
                ["Tugas proyek selesai", (d.tugas_saya || []).filter((t) => t.persen >= 100).length],
                ["Tugas individu selesai", d.tugas_individu_ringkasan ? d.tugas_individu_ringkasan.selesai : 0],
              ]
            : [
                ["Proyek terpantau", d.ringkasan ? d.ringkasan.proyek : 0],
                ["Tugas selesai", d.ringkasan ? d.ringkasan.tugas_selesai : 0],
                ["Perlu perhatian", d.ringkasan ? d.ringkasan.tugas_terlambat : 0],
              ];
        profilStats.replaceChildren(
          ...items.map(([label, val]) =>
            el("div", { class: "profile-stat" }, el("dt", {}, label), el("dd", {}, String(val)))
          )
        );
        profilStats.hidden = false;
      })
      .catch(() => {});
  }

  // Indikator kekuatan password real-time
  function hitungKekuatanPassword(pw) {
    if (!pw) return { level: 0, label: "" };
    let skor = 0;
    if (pw.length >= 8) skor++;
    if (pw.length >= 12) skor++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) skor++;
    if (/\d/.test(pw)) skor++;
    if (/[^A-Za-z0-9]/.test(pw)) skor++;
    if (pw.length < 8 || skor <= 2) return { level: 1, label: "Lemah — tambahkan panjang atau variasi karakter" };
    if (skor <= 3) return { level: 2, label: "Cukup kuat" };
    return { level: 3, label: "Kuat" };
  }
  if (inputPwBaru && pwMeter && pwLabel) {
    inputPwBaru.addEventListener("input", () => {
      const { level, label } = hitungKekuatanPassword(inputPwBaru.value);
      pwMeter.hidden = level === 0;
      pwMeter.setAttribute("data-level", String(level));
      pwLabel.textContent = label;
    });
  }

  // Panel preferensi tema & aksen langsung di halaman profil
  const prefTema = document.getElementById("prefTema");
  const prefAksen = document.getElementById("prefAksen");
  if (prefTema && prefAksen) {
    const temaBtns = [
      ["light", "Terang"],
      ["warm", "Warm Paper"],
      ["dark", "Gelap"],
    ].map(([k, label]) => {
      const b = el("button", { type: "button", class: "pref-choice" }, label);
      b.addEventListener("click", () => { if (typeof UI.setTheme === "function") UI.setTheme(k); });
      return [k, b];
    });
    const aksenBtns = [
      ["cobalt", "Cobalt"],
      ["teal", "Teal"],
      ["indigo", "Indigo"],
      ["amber", "Amber"],
    ].map(([k, label]) => {
      const b = el("button", { type: "button", class: "pref-choice" },
        el("span", { class: "pref-swatch swatch-" + k, "aria-hidden": "true" }),
        label);
      b.addEventListener("click", () => { if (typeof UI.setAccent === "function") UI.setAccent(k); });
      return [k, b];
    });
    prefTema.replaceChildren(...temaBtns.map(([, b]) => b));
    prefAksen.replaceChildren(...aksenBtns.map(([, b]) => b));
    function sinkronPref() {
      const t = typeof UI.getTheme === "function" ? UI.getTheme() : "light";
      const a = typeof UI.getAccent === "function" ? UI.getAccent() : "cobalt";
      temaBtns.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === t)));
      aksenBtns.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === a)));
    }
    sinkronPref();
    window.addEventListener("kontribusiq:theme", sinkronPref);
  }

  const PETA_GALAT_PASS = {
    "Password lama tidak benar.": "password_lama",
    "Password baru minimal 8 karakter.": "password_baru",
    "Password minimal 8 karakter.": "password_baru",
  };
  const PETA_GALAT_EMAIL = {
    "Email baru wajib diisi.": "email_baru",
    "Format email baru tidak valid.": "email_baru",
    "Email baru sama dengan email saat ini.": "email_baru",
    "Email sudah digunakan akun lain.": "email_baru",
    "Password saat ini wajib diisi untuk mengganti email.": "password",
    "Password saat ini salah.": "password",
  };

  const btnGantiEmail = document.getElementById("btnGantiEmail");
  const dlgGantiEmail = document.getElementById("dlgGantiEmail");
  const formGantiEmail = document.getElementById("formGantiEmail");
  const pesanGantiEmail = document.getElementById("pesanGantiEmail");
  const emailSaatIniTeks = document.getElementById("emailSaatIniTeks");
  const inputEmailBaru = document.getElementById("emailBaru");
  const inputPassEmail = document.getElementById("passwordKonfirmEmail");
  const inputKirimVerif = document.getElementById("kirimVerifBaru");
  const btnTutupEmail = document.getElementById("tutupGantiEmail");
  const btnBatalEmail = document.getElementById("batalGantiEmail");

  if (dlgGantiEmail && formGantiEmail && btnGantiEmail) {
    UI.pasangDialog(dlgGantiEmail);

    function tutupDialogEmail() {
      UI.bersihkanGalat(formGantiEmail);
      pesanGantiEmail.replaceChildren();
      formGantiEmail.reset();
      if (inputKirimVerif) inputKirimVerif.checked = true;
      if (dlgGantiEmail.open) dlgGantiEmail.close();
    }

    btnGantiEmail.addEventListener("click", () => {
      UI.bersihkanGalat(formGantiEmail);
      pesanGantiEmail.replaceChildren();
      formGantiEmail.reset();
      if (inputKirimVerif) inputKirimVerif.checked = true;
      if (emailSaatIniTeks) emailSaatIniTeks.textContent = user.email || "";
      dlgGantiEmail.showModal();
      if (inputEmailBaru) inputEmailBaru.focus();
    });
    if (btnTutupEmail) btnTutupEmail.addEventListener("click", tutupDialogEmail);
    if (btnBatalEmail) btnBatalEmail.addEventListener("click", tutupDialogEmail);

    formGantiEmail.addEventListener("submit", async (event) => {
      event.preventDefault();
      UI.bersihkanGalat(formGantiEmail);
      pesanGantiEmail.replaceChildren();

      const email_baru = (inputEmailBaru ? inputEmailBaru.value : "").trim().toLowerCase();
      const password = inputPassEmail ? inputPassEmail.value : "";
      const kirim_verifikasi = inputKirimVerif ? inputKirimVerif.checked : true;

      const galat = {};
      if (!email_baru) galat.email_baru = "Email baru wajib diisi.";
      else if (email_baru.length > 254 || !/^\S+@\S+\.\S+$/.test(email_baru)) galat.email_baru = "Format email baru tidak valid.";
      else if (email_baru === String(user.email || "").trim().toLowerCase()) galat.email_baru = "Email baru sama dengan email saat ini.";
      if (!password) galat.password = "Password saat ini wajib diisi untuk mengganti email.";
      if (Object.keys(galat).length) {
        UI.tampilGalat(formGantiEmail, galat);
        return;
      }

      const tombol = formGantiEmail.querySelector("button[type=submit]");
      UI.sibuk(tombol, true);
      try {
        const res = await api("/api/profile/email", {
          method: "PATCH",
          body: { email_baru, password, kirim_verifikasi },
        });
        if (res && res.user) {
          user.email = res.user.email;
          user.email_verified = false;
          document.getElementById("email").value = res.user.email;
          sinkronRingkasanIdentitas({ ...user, ...res.user });
          renderStatusVerifikasi(false);
        }
        if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
        tutupDialogEmail();
        UI.toast(res.message || "Email berhasil diganti.", "success");
      } catch (error) {
        const kolom = PETA_GALAT_EMAIL[error.message];
        if (kolom) UI.tampilGalat(formGantiEmail, { [kolom]: error.message });
        else tampilAlert(pesanGantiEmail, error.message);
      } finally {
        UI.sibuk(tombol, false);
      }
    });
  }

  function tampilAlert(wadah, teks) {
    wadah.replaceChildren(
      el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, teks))
    );
  }

  function clampCropOffsets() {
    if (!cropState.img) return;
    const scale = cropState.baseScale * cropState.zoom;
    const drawW = cropState.img.naturalWidth * scale;
    const drawH = cropState.img.naturalHeight * scale;
    const maxX = Math.max(0, (drawW - CROP_SIZE) / 2);
    const maxY = Math.max(0, (drawH - CROP_SIZE) / 2);
    cropState.offsetX = Math.max(-maxX, Math.min(maxX, cropState.offsetX));
    cropState.offsetY = Math.max(-maxY, Math.min(maxY, cropState.offsetY));
  }

  function gambarCrop() {
    if (!cropState.img || !cropCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cropCanvas.width !== STAGE_SIZE * dpr || cropCanvas.height !== STAGE_SIZE * dpr) {
      cropCanvas.width = STAGE_SIZE * dpr;
      cropCanvas.height = STAGE_SIZE * dpr;
    }
    const ctx = cropCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, STAGE_SIZE, STAGE_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    clampCropOffsets();
    const scale = cropState.baseScale * cropState.zoom;
    const drawW = cropState.img.naturalWidth * scale;
    const drawH = cropState.img.naturalHeight * scale;
    const x = STAGE_SIZE / 2 + cropState.offsetX - drawW / 2;
    const y = STAGE_SIZE / 2 + cropState.offsetY - drawH / 2;
    ctx.drawImage(cropState.img, x, y, drawW, drawH);
    cropZoomVal.textContent = `${cropState.zoom.toFixed(1)}×`;
  }

  function resetCropState() {
    cropState.zoom = 1;
    cropState.offsetX = 0;
    cropState.offsetY = 0;
    cropZoom.value = "1";
    gambarCrop();
  }

  function tutupDialogCrop() {
    cropState.img = null;
    cropState.dragging = false;
    pesanCrop.replaceChildren();
    inputAvatar.value = "";
    if (dlgCrop.open) dlgCrop.close();
  }

  function eksporCropBlob() {
    return new Promise((resolve, reject) => {
      if (!cropState.img) return reject(new Error("Gambar belum siap."));
      const out = document.createElement("canvas");
      out.width = EXPORT_SIZE;
      out.height = EXPORT_SIZE;
      const ctx = out.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      clampCropOffsets();
      const ratio = EXPORT_SIZE / CROP_SIZE;
      const scale = cropState.baseScale * cropState.zoom;
      const expW = cropState.img.naturalWidth * scale * ratio;
      const expH = cropState.img.naturalHeight * scale * ratio;
      const expX = EXPORT_SIZE / 2 + cropState.offsetX * ratio - expW / 2;
      const expY = EXPORT_SIZE / 2 + cropState.offsetY * ratio - expH / 2;
      ctx.drawImage(cropState.img, expX, expY, expW, expH);

      const previewDataUrl = out.toDataURL("image/webp", 0.9);
      out.toBlob(
        (blob) => {
          if (blob) return resolve({ blob, previewDataUrl, ext: blob.type === "image/png" ? "png" : "webp" });
          out.toBlob(
            (jpgBlob) => {
              if (!jpgBlob) return reject(new Error("Gagal memproses hasil potongan foto."));
              resolve({ blob: jpgBlob, previewDataUrl: out.toDataURL("image/jpeg", 0.92), ext: "jpg" });
            },
            "image/jpeg",
            0.92
          );
        },
        "image/webp",
        0.9
      );
    });
  }

  cropStage.addEventListener("pointerdown", (e) => {
    if (!cropState.img) return;
    cropState.dragging = true;
    cropState.pointerId = e.pointerId;
    cropState.startX = e.clientX;
    cropState.startY = e.clientY;
    cropState.startOffX = cropState.offsetX;
    cropState.startOffY = cropState.offsetY;
    cropStage.setPointerCapture(e.pointerId);
  });

  cropStage.addEventListener("pointermove", (e) => {
    if (!cropState.dragging || e.pointerId !== cropState.pointerId) return;
    const rect = cropStage.getBoundingClientRect();
    const scaleFactor = rect.width ? STAGE_SIZE / rect.width : 1;
    cropState.offsetX = cropState.startOffX + (e.clientX - cropState.startX) * scaleFactor;
    cropState.offsetY = cropState.startOffY + (e.clientY - cropState.startY) * scaleFactor;
    gambarCrop();
  });

  function akhiriDrag(e) {
    if (!cropState.dragging || (e.pointerId !== undefined && e.pointerId !== cropState.pointerId)) return;
    cropState.dragging = false;
    cropState.pointerId = null;
  }
  cropStage.addEventListener("pointerup", akhiriDrag);
  cropStage.addEventListener("pointercancel", akhiriDrag);

  cropStage.addEventListener(
    "wheel",
    (e) => {
      if (!cropState.img) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      cropState.zoom = Math.max(1, Math.min(3, Math.round((cropState.zoom + delta) * 100) / 100));
      cropZoom.value = String(cropState.zoom);
      gambarCrop();
    },
    { passive: false }
  );

  cropZoom.addEventListener("input", () => {
    cropState.zoom = Math.max(1, Math.min(3, Number(cropZoom.value) || 1));
    gambarCrop();
  });

  btnResetCrop.addEventListener("click", resetCropState);
  btnTutupCrop.addEventListener("click", tutupDialogCrop);
  btnBatalCrop.addEventListener("click", tutupDialogCrop);
  dlgCrop.addEventListener("cancel", () => {
    cropState.img = null;
    pesanCrop.replaceChildren();
    inputAvatar.value = "";
  });

  function bukaPemilihFoto() {
    pesanFoto.replaceChildren();
    inputAvatar.value = "";
    inputAvatar.click();
  }
  btnGantiFoto.addEventListener("click", bukaPemilihFoto);
  if (btnKameraFoto) btnKameraFoto.addEventListener("click", bukaPemilihFoto);

  inputAvatar.addEventListener("change", () => {
    pesanFoto.replaceChildren();
    const file = inputAvatar.files && inputAvatar.files[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      tampilAlert(pesanFoto, "Format foto harus PNG, JPG, atau WEBP.");
      inputAvatar.value = "";
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      tampilAlert(pesanFoto, "Ukuran file foto sumber maksimal 8 MB.");
      inputAvatar.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const img = new Image();
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) {
          tampilAlert(pesanFoto, "File gambar tidak dapat dibaca.");
          inputAvatar.value = "";
          return;
        }
        cropState.img = img;
        cropState.baseScale = Math.max(CROP_SIZE / img.naturalWidth, CROP_SIZE / img.naturalHeight);
        cropState.zoom = 1;
        cropState.offsetX = 0;
        cropState.offsetY = 0;
        cropZoom.value = "1";
        pesanCrop.replaceChildren();
        dlgCrop.showModal();
        gambarCrop();
      };
      img.onerror = () => {
        tampilAlert(pesanFoto, "File gambar rusak atau format tidak didukung.");
        inputAvatar.value = "";
      };
      img.src = reader.result;
    };
    reader.onerror = () => {
      tampilAlert(pesanFoto, "Gagal membaca file gambar.");
      inputAvatar.value = "";
    };
    reader.readAsDataURL(file);
  });

  btnSimpanCrop.addEventListener("click", async () => {
    pesanCrop.replaceChildren();
    const avatarSebelumnya = avatarUrlAktif;
    UI.sibuk(btnSimpanCrop, true);
    btnBatalCrop.disabled = true;
    try {
      const { blob, previewDataUrl, ext } = await eksporCropBlob();
      if (blob.size > MAX_UPLOAD_BYTES) {
        throw new Error("Hasil potongan foto melebihi batas 2 MB. Coba pilih foto lain.");
      }

      renderProfilAvatar(previewDataUrl);
      const formData = new FormData();
      formData.append("avatar", blob, `avatar.${ext}`);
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
      if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
        if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
        location.href = "/masuk.html?nonaktif=1";
        return;
      }
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah foto profil.");

      avatarUrlAktif = (data.user && data.user.avatar_url) || null;
      renderProfilAvatar(avatarUrlAktif);
      if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
      if (typeof Topbar.setAvatar === "function") Topbar.setAvatar(avatarUrlAktif, user.nama);
      tutupDialogCrop();
      UI.toast("Foto profil berhasil diperbarui.", "success");
    } catch (error) {
      avatarUrlAktif = avatarSebelumnya;
      renderProfilAvatar(avatarUrlAktif);
      tampilAlert(pesanCrop, error.message);
    } finally {
      UI.sibuk(btnSimpanCrop, false);
      btnBatalCrop.disabled = false;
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

    const payload = {
      nama,
      nim: inputNim ? inputNim.value.trim() : "",
      prodi: inputProdi ? inputProdi.value.trim() : "",
      bio: inputBio ? inputBio.value.trim() : "",
    };

    const tombol = formProfil.querySelector("button[type=submit]");
    UI.sibuk(tombol, true);
    try {
      const hasil = await api("/api/profile", { method: "PATCH", body: payload });
      if (hasil && hasil.user) {
        sinkronRingkasanIdentitas(hasil.user);
      }
      UI.toast("Profil berhasil diperbarui.", "success");
      setTimeout(() => location.reload(), 650);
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
      if (pwMeter) pwMeter.hidden = true;
      UI.toast("Password berhasil diubah.", "success");
    } catch (error) {
      const kolom = PETA_GALAT_PASS[error.message];
      if (kolom) UI.tampilGalat(formPassword, { [kolom]: error.message });
      else tampilAlert(pesanPassword, error.message);
    } finally {
      UI.sibuk(tombol, false);
    }
  });

  const btnKeluarSemua = document.getElementById("btnKeluarSemuaPerangkat");
  if (btnKeluarSemua) {
    btnKeluarSemua.addEventListener("click", async () => {
      const ok = typeof UI.konfirmasi === "function"
        ? await UI.konfirmasi({
            judul: "Keluar dari semua perangkat?",
            pesan: "Semua sesi aktif milik akunmu di seluruh perangkat (termasuk perangkat ini) akan langsung diakhiri.",
            labelYa: "Ya, keluar semua",
            bahaya: true,
          })
        : confirm("Keluar dari semua perangkat sekarang?");
      if (!ok) return;
      UI.sibuk(btnKeluarSemua, true);
      try {
        await api("/api/logout-all", { method: "POST" });
        if (typeof bersihkanCacheSesi === "function") bersihkanCacheSesi();
        if (typeof Topbar !== "undefined" && typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
        UI.toast("Semua sesi berhasil diakhiri.", "success");
        setTimeout(() => { location.href = "/masuk.html?lanjut=1"; }, 350);
      } catch (error) {
        tampilAlert(pesanPassword, error.message || "Gagal mengeluarkan semua sesi.");
        UI.sibuk(btnKeluarSemua, false);
      }
    });
  }
})();
