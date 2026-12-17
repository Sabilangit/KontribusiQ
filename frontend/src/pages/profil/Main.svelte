
<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { api } from "../../lib/app.js";
  import { onMount } from "svelte";

  const themes = [
    { key: "light", label: "Terang" },
    { key: "warm", label: "Warm Paper" },
    { key: "dark", label: "Gelap" },
  ];
  const accents = [
    { key: "cobalt", label: "Cobalt" },
    { key: "teal", label: "Teal" },
    { key: "indigo", label: "Indigo" },
    { key: "amber", label: "Amber" },
  ];
  const roleLabels = {
    admin: "Admin",
    dosen: "Dosen",
    ketua: "Mahasiswa",
    mahasiswa: "Mahasiswa",
  };

  let profileUser = $state(null);
  let profileName = $state("");
  let profileNim = $state("");
  let profileProdi = $state("");
  let profileBio = $state("");
  let profileErrors = $state({});
  let profileMessage = $state("");
  let savingProfile = $state(false);
  let nameInput;
  let profileStats = $state([]);
  let profileStatsError = $state("");
  let profileStatsLoaded = $state(false);
  let reminderEnabled = $state(false);
  let savingReminder = $state(false);
  let emailDialog;
  let emailInput;
  let emailPasswordInput;
  let emailAddress = $state("");
  let emailPassword = $state("");
  let sendNewVerification = $state(true);
  let emailErrors = $state({});
  let emailMessage = $state("");
  let savingEmail = $state(false);
  let avatarUrl = $state(null);
  let avatarBroken = $state(false);
  let avatarMessage = $state("");
  let cropMessage = $state("");
  let savingAvatar = $state(false);
  let deletingAvatar = $state(false);
  let avatarInput;
  let cropDialog;
  let cropStage;
  let cropCanvas;
  let cropZoom = $state("1");
  let cropZoomValue = $state("1.0×");
  const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
  const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
  const ALLOWED_AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
  const STAGE_SIZE = 280;
  const CROP_INSET = 12;
  const CROP_SIZE = STAGE_SIZE - CROP_INSET * 2;
  const EXPORT_SIZE = 512;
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
    moved: false,
  };
  let selectedTheme = $state("light");
  let selectedAccent = $state("cobalt");
  let newPassword = $state("");
  let passwordStrength = $derived(calculatePasswordStrength(newPassword));
  let currentPassword = $state("");
  let confirmationPassword = $state("");
  let passwordErrors = $state({});
  let passwordMessage = $state("");
  let savingPassword = $state(false);
  let hasPassword = $derived(profileUser?.has_password !== false);
  let currentPasswordInput;
  let newPasswordInput;
  let confirmationPasswordInput;

  function calculatePasswordStrength(password) {
    if (!password) return { level: 0, label: "" };
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    if (password.length < 8 || score <= 2) {
      return { level: 1, label: "Lemah — tambahkan panjang atau variasi karakter" };
    }
    if (score <= 3) return { level: 2, label: "Cukup kuat" };
    return { level: 3, label: "Kuat" };
  }

  function syncPreferences() {
    selectedTheme = getRuntimeApi("UI").getTheme();
    selectedAccent = getRuntimeApi("UI").getAccent();
  }

  function selectTheme(theme) {
    getRuntimeApi("UI").setTheme(theme);
  }

  function selectAccent(accent) {
    getRuntimeApi("UI").setAccent(accent);
  }

  async function changePassword(event) {
    event.preventDefault();
    passwordErrors = {};
    passwordMessage = "";

    const errors = {};
    if (hasPassword && !currentPassword) errors.password_lama = "Password lama wajib diisi.";
    if (!newPassword) errors.password_baru = "Password baru wajib diisi.";
    else if (newPassword.length < 8) errors.password_baru = "Password baru minimal 8 karakter.";
    if (!confirmationPassword) errors.konfirmasi_password = "Ulangi password baru.";
    else if (confirmationPassword !== newPassword) errors.konfirmasi_password = "Konfirmasi password tidak sama.";
    if (Object.keys(errors).length) {
      passwordErrors = errors;
      focusPasswordError(errors);
      return;
    }

    savingPassword = true;
    try {
      await api("/api/password", {
        method: "PATCH",
        body: hasPassword
          ? { password_lama: currentPassword, password_baru: newPassword }
          : { password_baru: newPassword },
      });
      currentPassword = "";
      newPassword = "";
      confirmationPassword = "";
      const pesanSukses = hasPassword ? "Password berhasil diubah." : "Password berhasil diatur.";
      if (profileUser) profileUser = { ...profileUser, has_password: true };
      getRuntimeApi("UI").toast(pesanSukses, "success");
    } catch (error) {
      const field = {
        "Password lama tidak benar.": "password_lama",
        "Password baru minimal 8 karakter.": "password_baru",
        "Password minimal 8 karakter.": "password_baru",
      }[error.message];
      if (field) {
        passwordErrors = { [field]: error.message };
        focusPasswordError(passwordErrors);
      } else {
        passwordMessage = error.message;
      }
    } finally {
      savingPassword = false;
    }
  }

  function focusPasswordError(errors) {
    const inputs = {
      password_lama: currentPasswordInput,
      password_baru: newPasswordInput,
      konfirmasi_password: confirmationPasswordInput,
    };
    inputs[Object.keys(errors)[0]]?.focus();
  }

  async function loadProfileStats(user) {
    try {
      const data = await getRuntimeApi("Topbar").dashboard();
      profileStats = user.role === "mahasiswa"
        ? [
            { label: "Proyek diikuti", value: (data.proyek || []).length },
            { label: "Tugas proyek selesai", value: (data.tugas_saya || []).filter((task) => task.persen >= 100).length },
            { label: "Tugas individu selesai", value: data.tugas_individu_ringkasan?.selesai ?? 0 },
          ]
        : [
            { label: "Proyek terpantau", value: data.ringkasan?.proyek ?? 0 },
            { label: "Tugas selesai", value: data.ringkasan?.tugas_selesai ?? 0 },
            { label: "Perlu perhatian", value: data.ringkasan?.tugas_terlambat ?? 0 },
          ];
      profileStatsLoaded = true;
    } catch (error) {
      profileStatsError = error.message || "Ringkasan aktivitas gagal dimuat.";
      profileStatsLoaded = true;
    }
  }

  function setProfileUser(user) {
    if (!user) return;
    profileUser = user;
    avatarUrl = user.avatar_url || null;
    avatarBroken = false;
    reminderEnabled = Boolean(user.email_reminder_enabled);
    profileName = user.nama || "";
    profileNim = user.nim || "";
    profileProdi = user.prodi || "";
    profileBio = user.bio || "";
    if (!profileStatsLoaded) loadProfileStats(user);
  }

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((parts[0] || "?").charAt(0) + (parts[1] || "").charAt(0)).toUpperCase();
  }

  function clampCropOffsets() {
    if (!cropState.img) return;
    const scale = cropState.baseScale * cropState.zoom;
    const drawWidth = cropState.img.naturalWidth * scale;
    const drawHeight = cropState.img.naturalHeight * scale;
    const maxX = Math.max(0, (drawWidth - CROP_SIZE) / 2);
    const maxY = Math.max(0, (drawHeight - CROP_SIZE) / 2);
    cropState.offsetX = Math.max(-maxX, Math.min(maxX, cropState.offsetX));
    cropState.offsetY = Math.max(-maxY, Math.min(maxY, cropState.offsetY));
  }

  function drawCrop() {
    if (!cropState.img || !cropCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cropCanvas.width !== STAGE_SIZE * dpr || cropCanvas.height !== STAGE_SIZE * dpr) {
      cropCanvas.width = STAGE_SIZE * dpr;
      cropCanvas.height = STAGE_SIZE * dpr;
    }
    const context = cropCanvas.getContext("2d");
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, STAGE_SIZE, STAGE_SIZE);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    clampCropOffsets();
    const scale = cropState.baseScale * cropState.zoom;
    const drawWidth = cropState.img.naturalWidth * scale;
    const drawHeight = cropState.img.naturalHeight * scale;
    const x = STAGE_SIZE / 2 + cropState.offsetX - drawWidth / 2;
    const y = STAGE_SIZE / 2 + cropState.offsetY - drawHeight / 2;
    context.drawImage(cropState.img, x, y, drawWidth, drawHeight);
    cropZoomValue = `${cropState.zoom.toFixed(1)}×`;
  }

  function resetCrop() {
    cropState.zoom = 1;
    cropState.offsetX = 0;
    cropState.offsetY = 0;
    cropZoom = "1";
    drawCrop();
  }

  function closeCropDialog() {
    cropState.img = null;
    cropState.dragging = false;
    cropMessage = "";
    if (avatarInput) avatarInput.value = "";
    if (cropDialog?.open) cropDialog.close();
  }

  function startCropDrag(event) {
    if (!cropState.img) return;
    cropState.dragging = true;
    cropState.pointerId = event.pointerId;
    cropState.startX = event.clientX;
    cropState.startY = event.clientY;
    cropState.startOffX = cropState.offsetX;
    cropState.startOffY = cropState.offsetY;
    cropState.moved = false;
    cropStage.setPointerCapture(event.pointerId);
  }

  function moveCrop(event) {
    if (!cropState.dragging || event.pointerId !== cropState.pointerId) return;
    const rect = cropStage.getBoundingClientRect();
    const factor = rect.width ? STAGE_SIZE / rect.width : 1;
    const deltaX = (event.clientX - cropState.startX) * factor;
    const deltaY = (event.clientY - cropState.startY) * factor;
    if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) cropState.moved = true;
    cropState.offsetX = cropState.startOffX + deltaX;
    cropState.offsetY = cropState.startOffY + deltaY;
    drawCrop();
  }

  function handleCropClick() {
    if (!cropState.moved) resetCrop();
    cropState.moved = false;
  }

  function handleCropKeydown(event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      resetCrop();
      return;
    }
    const step = event.shiftKey ? 24 : 8;
    const offsets = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const offset = offsets[event.key];
    if (!cropState.img || !offset) return;
    event.preventDefault();
    cropState.offsetX += offset[0];
    cropState.offsetY += offset[1];
    drawCrop();
  }

  function endCropDrag(event) {
    if (!cropState.dragging || (event.pointerId !== undefined && event.pointerId !== cropState.pointerId)) return;
    cropState.dragging = false;
    cropState.pointerId = null;
  }

  function handleCropWheel(event) {
    if (!cropState.img) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.12 : -0.12;
    cropState.zoom = Math.max(1, Math.min(3, Math.round((cropState.zoom + delta) * 100) / 100));
    cropZoom = String(cropState.zoom);
    drawCrop();
  }

  function handleCropZoom(event) {
    cropState.zoom = Math.max(1, Math.min(3, Number(event.currentTarget.value) || 1));
    drawCrop();
  }

  function readImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Gagal membaca file gambar."));
      reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("File gambar rusak atau format tidak didukung."));
      image.src = source;
    });
  }

  async function selectAvatarFile(event) {
    avatarMessage = "";
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      avatarMessage = "Format foto harus PNG, JPG, atau WEBP.";
      avatarInput.value = "";
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      avatarMessage = "Ukuran file foto sumber maksimal 8 MB.";
      avatarInput.value = "";
      return;
    }

    try {
      const image = await loadImage(await readImageFile(file));
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("File gambar tidak dapat dibaca.");
      cropState.img = image;
      cropState.baseScale = Math.max(CROP_SIZE / image.naturalWidth, CROP_SIZE / image.naturalHeight);
      cropState.zoom = 1;
      cropState.offsetX = 0;
      cropState.offsetY = 0;
      cropZoom = "1";
      cropMessage = "";
      cropDialog.showModal();
      drawCrop();
    } catch (error) {
      avatarMessage = error.message || "Gagal membaca file gambar.";
      avatarInput.value = "";
    }
  }

  function openAvatarPicker() {
    avatarMessage = "";
    if (avatarInput) {
      avatarInput.value = "";
      avatarInput.click();
    }
  }

  function exportCropBlob() {
    return new Promise((resolve, reject) => {
      if (!cropState.img) return reject(new Error("Gambar belum siap."));
      const output = document.createElement("canvas");
      output.width = EXPORT_SIZE;
      output.height = EXPORT_SIZE;
      const context = output.getContext("2d");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      clampCropOffsets();
      const ratio = EXPORT_SIZE / CROP_SIZE;
      const scale = cropState.baseScale * cropState.zoom;
      const width = cropState.img.naturalWidth * scale * ratio;
      const height = cropState.img.naturalHeight * scale * ratio;
      const x = EXPORT_SIZE / 2 + cropState.offsetX * ratio - width / 2;
      const y = EXPORT_SIZE / 2 + cropState.offsetY * ratio - height / 2;
      context.drawImage(cropState.img, x, y, width, height);
      const previewDataUrl = output.toDataURL("image/webp", 0.9);
      output.toBlob((blob) => {
        if (blob) return resolve({ blob, previewDataUrl, ext: blob.type === "image/png" ? "png" : "webp" });
        output.toBlob((jpegBlob) => {
          if (!jpegBlob) return reject(new Error("Gagal memproses hasil potongan foto."));
          resolve({ blob: jpegBlob, previewDataUrl: output.toDataURL("image/jpeg", 0.92), ext: "jpg" });
        }, "image/jpeg", 0.92);
      }, "image/webp", 0.9);
    });
  }

  async function saveAvatar() {
    cropMessage = "";
    const previousAvatar = avatarUrl;
    savingAvatar = true;
    try {
      const { blob, previewDataUrl, ext } = await exportCropBlob();
      if (blob.size > MAX_UPLOAD_BYTES) {
        throw new Error("Hasil potongan foto melebihi batas 2 MB. Coba pilih foto lain.");
      }
      avatarUrl = previewDataUrl;
      avatarBroken = false;
      const body = new FormData();
      body.append("avatar", blob, `avatar.${ext}`);
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "X-Requested-With": "fetch" },
        body,
      });
      if (response.status === 401) {
        getOptionalRuntimeApi("Topbar")?.hapusCacheSesi?.();
        location.href = "/masuk?lanjut=1";
        return;
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Gagal mengunggah foto profil.");
      avatarUrl = result.user?.avatar_url || null;
      profileUser = { ...profileUser, avatar_url: avatarUrl };
      getOptionalRuntimeApi("Topbar")?.hapusCacheSesi?.();
      getOptionalRuntimeApi("Topbar")?.setAvatar?.(avatarUrl, profileUser.nama);
      closeCropDialog();
      getRuntimeApi("UI").toast("Foto profil berhasil diperbarui.", "success");
    } catch (error) {
      avatarUrl = previousAvatar;
      cropMessage = error.message || "Gagal mengunggah foto profil.";
    } finally {
      savingAvatar = false;
    }
  }

  async function deleteAvatar() {
    avatarMessage = "";
    const confirmed = await getRuntimeApi("UI").konfirmasi({
      judul: "Hapus foto profil?",
      pesan: "Foto profilmu akan dihapus dan kembali menampilkan inisial nama.",
      labelYa: "Hapus foto",
      labelBatal: "Batal",
      bahaya: true,
    });
    if (!confirmed) return;
    deletingAvatar = true;
    try {
      await api("/api/profile/avatar", { method: "DELETE" });
      avatarUrl = null;
      avatarBroken = false;
      profileUser = { ...profileUser, avatar_url: null };
      getOptionalRuntimeApi("Topbar")?.hapusCacheSesi?.();
      getOptionalRuntimeApi("Topbar")?.setAvatar?.(null, profileUser.nama);
      getRuntimeApi("UI").toast("Foto profil dihapus.", "success");
    } catch (error) {
      avatarMessage = error.message || "Gagal menghapus foto profil.";
    } finally {
      deletingAvatar = false;
    }
  }

  async function toggleEmailReminder(event) {
    const previous = reminderEnabled;
    const next = event.currentTarget.checked;
    reminderEnabled = next;
    savingReminder = true;
    try {
      const result = await api("/api/profile/preferences", {
        method: "PATCH",
        body: { email_reminder_enabled: next },
      });
      reminderEnabled = Boolean(result.email_reminder_enabled);
      profileUser = { ...profileUser, email_reminder_enabled: reminderEnabled };
      getOptionalRuntimeApi("Topbar")?.hapusCacheSesi?.();
      getRuntimeApi("UI").toast(result.message || "Preferensi pengingat email diperbarui.", "success");
    } catch (error) {
      reminderEnabled = previous;
      getRuntimeApi("UI").toast(error.message || "Gagal menyimpan preferensi pengingat email.", "error");
    } finally {
      savingReminder = false;
    }
  }

  async function requestEmailVerification() {
    emailMessage = "";
    savingEmail = true;
    try {
      const result = await api("/api/verify-email/request", { method: "POST" });
      if (result.already_verified) {
        profileUser = { ...profileUser, email_verified: true };
        getRuntimeApi("UI").toast(result.message, "success");
      } else {
        getRuntimeApi("UI").toast(result.message, result.sent ? "success" : "info");
      }
    } catch (error) {
      emailMessage = error.message || "Gagal mengirim tautan verifikasi.";
    } finally {
      savingEmail = false;
    }
  }

  function openEmailDialog() {
    emailErrors = {};
    emailMessage = "";
    emailAddress = "";
    emailPassword = "";
    sendNewVerification = true;
    emailDialog.showModal();
    emailInput?.focus();
  }

  function closeEmailDialog() {
    emailErrors = {};
    emailMessage = "";
    emailAddress = "";
    emailPassword = "";
    sendNewVerification = true;
    if (emailDialog?.open) emailDialog.close();
  }

  async function changeEmail(event) {
    event.preventDefault();
    emailErrors = {};
    emailMessage = "";
    const normalizedEmail = emailAddress.trim().toLowerCase();
    const errors = {};
    if (!normalizedEmail) errors.email_baru = "Email baru wajib diisi.";
    else if (normalizedEmail.length > 254 || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      errors.email_baru = "Format email baru tidak valid.";
    } else if (normalizedEmail === String(profileUser?.email || "").trim().toLowerCase()) {
      errors.email_baru = "Email baru sama dengan email saat ini.";
    }
    if (!hasPassword) errors.password = "Atur password dulu di Keamanan akun untuk mengganti email.";
    else if (!emailPassword) errors.password = "Password saat ini wajib diisi untuk mengganti email.";
    if (Object.keys(errors).length) {
      emailErrors = errors;
      if (errors.email_baru) emailInput?.focus();
      else emailPasswordInput?.focus();
      return;
    }

    savingEmail = true;
    try {
      const result = await api("/api/profile/email", {
        method: "PATCH",
        body: {
          email_baru: normalizedEmail,
          password: emailPassword,
          kirim_verifikasi: sendNewVerification,
        },
      });
      if (result?.user) setProfileUser({ ...profileUser, ...result.user, email_verified: false });
      getOptionalRuntimeApi("Topbar")?.hapusCacheSesi?.();
      closeEmailDialog();
      getRuntimeApi("UI").toast(result.message || "Email berhasil diganti.", "success");
    } catch (error) {
      const field = {
        "Email baru wajib diisi.": "email_baru",
        "Format email baru tidak valid.": "email_baru",
        "Email baru sama dengan email saat ini.": "email_baru",
        "Email sudah digunakan akun lain.": "email_baru",
        "Password saat ini wajib diisi untuk mengganti email.": "password",
        "Password saat ini salah.": "password",
      }[error.message];
      if (field) {
        emailErrors = { [field]: error.message };
        if (field === "email_baru") emailInput?.focus();
        else emailPasswordInput?.focus();
      } else {
        emailMessage = error.message || "Email gagal diperbarui.";
      }
    } finally {
      savingEmail = false;
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    profileErrors = {};
    profileMessage = "";
    if (!profileName.trim()) {
      profileErrors = { nama: "Nama lengkap wajib diisi." };
      nameInput?.focus();
      return;
    }

    savingProfile = true;
    try {
      const result = await api("/api/profile", {
        method: "PATCH",
        body: {
          nama: profileName.trim(),
          nim: profileNim.trim(),
          prodi: profileProdi.trim(),
          bio: profileBio.trim(),
        },
      });
      if (result?.user) setProfileUser({ ...profileUser, ...result.user });
      getOptionalRuntimeApi("Topbar")?.setAvatar?.(profileUser?.avatar_url, profileUser?.nama);
      getRuntimeApi("UI").toast("Profil berhasil diperbarui.", "success");
      setTimeout(() => location.reload(), 650);
    } catch (error) {
      profileMessage = error.message || "Profil gagal diperbarui.";
    } finally {
      savingProfile = false;
    }
  }

  async function initializeProfile() {
    const verifyToken = new URLSearchParams(location.search).get("verify_token");
    let verifyOutcome = null;
    if (verifyToken) {
      try {
        const response = await fetch("/api/verify-email/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
          body: JSON.stringify({ token: verifyToken }),
        });
        const result = await response.json().catch(() => ({}));
        verifyOutcome = response.ok
          ? { ok: true, message: result.message || "Email berhasil diverifikasi." }
          : { ok: false, message: result.error || "Tautan verifikasi email tidak valid atau sudah kedaluwarsa." };
      } catch {
        verifyOutcome = { ok: false, message: "Gagal memverifikasi email. Periksa koneksimu lalu coba lagi." };
      }
      history.replaceState({}, "", "/profil");
      if (verifyOutcome.ok) getOptionalRuntimeApi("Topbar")?.hapusCacheSesi?.();
      const currentUser = await fetch("/api/me").catch(() => null);
      if (currentUser?.status === 401) {
        location.href = verifyOutcome.ok ? "/masuk?verified=1" : "/masuk?lanjut=1";
        return;
      }
    }

    const user = await getRuntimeApi("Topbar").pasang({ aktif: "profil", konteks: ["Akunku", "Profil Saya"] });
    if (verifyOutcome?.ok) user.email_verified = true;
    setProfileUser(user);
    if (verifyOutcome && !verifyOutcome.ok) emailMessage = verifyOutcome.message;
    if (verifyOutcome?.ok) getRuntimeApi("UI").toast(verifyOutcome.message, "success");
  }

  onMount(() => {
    syncPreferences();
    window.addEventListener("kontribusiq:theme", syncPreferences);
    getRuntimeApi("UI").pasangDialog(emailDialog);
    getRuntimeApi("UI").pasangDialog(cropDialog);
    initializeProfile().catch((error) => {
      profileMessage = error.message || "Profil gagal dimuat.";
    });
    return () => {
      window.removeEventListener("kontribusiq:theme", syncPreferences);
    };
  });
</script>

    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Akunku</span><span aria-hidden="true">/</span><span aria-current="page">Profil</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Profil saya.</h1>
        <p class="dash-lead">Kelola identitas akademik, foto profil, keamanan, dan preferensi tampilanmu.</p>
      </div>
    </div>

    <section class="panel profile-card" aria-label="Ringkasan akun">
      <div class="profile-banner" aria-hidden="true"></div>
      <div class="profile-card-body">
        <div class="profile-top-row">
          <div class="profile-identity">
            <div class="profile-avatar-wrap">
              <span class="profile-avatar" id="profilAvatar" aria-hidden="true">
                {#if avatarUrl && !avatarBroken}
                  <img class="avatar-img" src={avatarUrl} alt="" onerror={() => (avatarBroken = true)}>
                {:else}
                  {initials(profileUser?.nama)}
                {/if}
              </span>
              <button class="profile-avatar-cam" id="btnKameraFoto" type="button" aria-label="Ganti foto profil" title="Ganti foto profil" onclick={openAvatarPicker} disabled={savingAvatar || deletingAvatar}>
                <svg class="icon" aria-hidden="true"><use href="/icons.svg#camera"/></svg>
              </button>
            </div>
            <div class="profile-heading">
              <div class="profile-name-row">
                <h2 id="profilNama">{profileUser?.nama || "Memuat..."}</h2>
                <span class="badge badge-primary" id="profilPeran">{profileUser ? roleLabels[profileUser.peranNavigasi] || roleLabels[profileUser.role] || profileUser.role : "Akun"}</span>
                <span class={"badge " + (profileUser?.email_verified ? "badge-success" : "badge-warning")} id="profilVerifBadge" hidden={!profileUser}>
                  {profileUser?.email_verified ? "Email terverifikasi" : "Email belum terverifikasi"}
                </span>
              </div>
              <p class="profile-email" id="profilEmail">{profileUser?.email || ""}</p>
              <p class="profile-academic" id="profilAkademik" hidden={!profileUser?.nim && !profileUser?.prodi}>{[profileUser?.nim, profileUser?.prodi].filter(Boolean).join(" · ")}</p>
              <p class="profile-bio-text" id="profilBioTeks" hidden={!profileUser?.bio}>{profileUser?.bio || ""}</p>
            </div>
          </div>
          <div class="profile-head-actions">
            <input id="inputAvatar" type="file" accept="image/png,image/jpeg,image/webp" hidden bind:this={avatarInput} onchange={selectAvatarFile}>
            <button class="btn btn-quiet btn-sm" id="btnVerifEmail" type="button" hidden={!profileUser || profileUser.email_verified} disabled={savingEmail} onclick={requestEmailVerification}>Verifikasi email</button>
            <button class="btn btn-secondary btn-sm" id="btnGantiFoto" type="button" onclick={openAvatarPicker} disabled={savingAvatar || deletingAvatar}>Ganti foto</button>
            <button class="btn btn-quiet btn-danger btn-sm" id="btnHapusFoto" type="button" hidden={!avatarUrl} onclick={deleteAvatar} disabled={savingAvatar || deletingAvatar} aria-busy={deletingAvatar}>Hapus foto</button>
          </div>
        </div>
        <div class="profile-hero-alert" id="pesanFoto" role="alert">
          {#if avatarMessage}
            <div class="alert alert-error">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
              <p>{avatarMessage}</p>
            </div>
          {/if}
        </div>
        <dl class="profile-stats" id="profilStats" aria-label="Ringkasan aktivitas akun" hidden={!profileStats.length}>
          {#each profileStats as stat (stat.label)}
            <div class="profile-stat"><dt>{stat.label}</dt><dd>{stat.value}</dd></div>
          {/each}
        </dl>
        {#if profileStatsError}<p class="field-error" role="alert">{profileStatsError}</p>{/if}
      </div>
    </section>

    <div class="profile-grid">
      <section class="panel" aria-labelledby="hProfil">
        <div class="panel-head">
          <div>
            <h2 id="hProfil">Informasi profil</h2>
            <p class="panel-sub">Data ini membantu teman kelompok dan dosen mengenalimu.</p>
          </div>
        </div>
        <div class="panel-body panel-form">
          <div id="pesanProfil" role="alert">
            {#if profileMessage}
            <div class="alert alert-error">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
              <p>{profileMessage}</p>
            </div>
            {/if}
          </div>
          <form id="formProfil" novalidate onsubmit={saveProfile}>
            <div class="field">
              <label class="field-label" for="nama">Nama lengkap</label>
              <input class="input" id="nama" name="nama" type="text" maxlength="100" required bind:this={nameInput} bind:value={profileName} aria-invalid={Boolean(profileErrors.nama)} aria-describedby={profileErrors.nama ? "profileNameError" : undefined}>
              {#if profileErrors.nama}<p class="field-error" id="profileNameError">{profileErrors.nama}</p>{/if}
            </div>
            <div class="field">
              <label class="field-label" for="email">Email</label>
              <div class="email-field-row">
              <input class="input" id="email" type="email" value={profileUser?.email || ""} disabled>
                <button class="btn btn-secondary btn-sm" id="btnGantiEmail" type="button" onclick={openEmailDialog}>Ganti email</button>
              </div>
              <p class="field-hint">{hasPassword ? "Mengganti email memerlukan konfirmasi password dan perlu verifikasi ulang." : "Atur password dulu di Keamanan akun untuk mengganti email."}</p>
            </div>
            <div class="field-row-2">
              <div class="field">
                <label class="field-label" for="nim" id="labelNim">{profileUser?.role === "dosen" ? "NIDN" : "NIM"} <span class="opsional">(opsional)</span></label>
                <input class="input" id="nim" name="nim" type="text" maxlength="30" autocomplete="off" placeholder={profileUser?.role === "dosen" ? "Contoh: 0412058901" : "Contoh: 2301010042"} bind:value={profileNim}>
              </div>
              <div class="field">
                <label class="field-label" for="prodi">Program studi <span class="opsional">(opsional)</span></label>
                <input class="input" id="prodi" name="prodi" type="text" maxlength="100" autocomplete="off" placeholder="Contoh: Teknik Informatika" bind:value={profileProdi}>
              </div>
            </div>
            <div class="field">
              <div class="field-label-row">
                <label class="field-label" for="bio">Bio singkat / keahlian <span class="opsional">(opsional)</span></label>
                <span class="char-count" id="bioCount">{profileBio.length}/240</span>
              </div>
              <textarea class="input" id="bio" name="bio" rows="3" maxlength="240" placeholder="Contoh: Fokus di Frontend, UI/UX, dan dokumentasi proyek." bind:value={profileBio}></textarea>
            </div>
            <button class="btn btn-primary" type="submit" disabled={savingProfile} aria-busy={savingProfile}>Simpan profil</button>
          </form>
        </div>
      </section>

      <div class="profile-side">
        <section class="panel" id="password" aria-labelledby="hPassword">
          <div class="panel-head">
            <div>
              <h2 id="hPassword">Keamanan akun</h2>
              <p class="panel-sub">{hasPassword ? "Mengubah password otomatis mengeluarkan sesi di perangkat lain." : "Akunmu masuk dengan Google. Atur password agar bisa masuk dengan email juga."}</p>
            </div>
          </div>
          <div class="panel-body panel-form">
            <div id="pesanPassword" role="alert">
              {#if passwordMessage}
                <div class="alert alert-error">
                  <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
                  <p>{passwordMessage}</p>
                </div>
              {/if}
            </div>
            <form id="formPassword" method="post" novalidate onsubmit={changePassword}>
              {#if hasPassword}
              <div class="field">
                <label class="field-label" for="passwordLama">Password lama</label>
                <input class="input" id="passwordLama" name="password_lama" type="password" autocomplete="current-password" required bind:this={currentPasswordInput} bind:value={currentPassword} aria-invalid={Boolean(passwordErrors.password_lama)} aria-describedby={passwordErrors.password_lama ? "passwordLamaError" : undefined}>
                {#if passwordErrors.password_lama}<p class="field-error" id="passwordLamaError">{passwordErrors.password_lama}</p>{/if}
              </div>
              {/if}
              <div class="field">
                <label class="field-label" for="passwordBaru">{hasPassword ? "Password baru" : "Password"}</label>
                <input class="input" id="passwordBaru" name="password_baru" type="password" autocomplete="new-password" minlength="8" required bind:this={newPasswordInput} bind:value={newPassword} aria-invalid={Boolean(passwordErrors.password_baru)} aria-describedby={passwordErrors.password_baru ? "hintPasswordBaru passwordBaruError" : "hintPasswordBaru"}>
                {#if passwordErrors.password_baru}<p class="field-error" id="passwordBaruError">{passwordErrors.password_baru}</p>{/if}
                <p class="field-hint" id="hintPasswordBaru">Minimal 8 karakter. Campur huruf besar, angka, atau simbol agar lebih kuat.</p>
                <div class="pw-meter" id="pwMeter" data-level={passwordStrength.level} hidden={!newPassword}>
                  <div class="pw-bars" aria-hidden="true">
                    <span class="pw-bar"></span>
                    <span class="pw-bar"></span>
                    <span class="pw-bar"></span>
                  </div>
                  <span class="pw-label" id="pwLabel">{passwordStrength.label}</span>
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="konfirmasiPassword">Ulangi password baru</label>
                <input class="input" id="konfirmasiPassword" name="konfirmasi_password" type="password" autocomplete="new-password" required bind:this={confirmationPasswordInput} bind:value={confirmationPassword} aria-invalid={Boolean(passwordErrors.konfirmasi_password)} aria-describedby={passwordErrors.konfirmasi_password ? "konfirmasiPasswordError" : undefined}>
                {#if passwordErrors.konfirmasi_password}<p class="field-error" id="konfirmasiPasswordError">{passwordErrors.konfirmasi_password}</p>{/if}
              </div>
              <button class="btn btn-secondary" type="submit" disabled={savingPassword} aria-busy={savingPassword}>{hasPassword ? "Ubah password" : "Atur password"}</button>
            </form>
          </div>
        </section>

        <section class="panel" aria-labelledby="hTampilan">
          <div class="panel-head">
            <div>
              <h2 id="hTampilan">Tampilan & kenyamanan</h2>
              <p class="panel-sub">Sesuaikan nuansa warna ruang kerjamu.</p>
            </div>
          </div>
          <div class="panel-body panel-form">
            <div class="pref-group">
              <p class="pref-title">Nuansa tema</p>
              <div class="pref-theme-grid" id="prefTema" role="group" aria-label="Pilih nuansa tema">
                {#each themes as theme (theme.key)}
                  <button class="pref-choice" type="button" aria-pressed={selectedTheme === theme.key} onclick={() => selectTheme(theme.key)}>{theme.label}</button>
                {/each}
              </div>
            </div>
            <div class="pref-group">
              <p class="pref-title">Warna aksen</p>
              <div class="pref-accent-grid" id="prefAksen" role="group" aria-label="Pilih warna aksen">
                {#each accents as accent (accent.key)}
                  <button class="pref-choice" type="button" aria-pressed={selectedAccent === accent.key} onclick={() => selectAccent(accent.key)}>
                    <span class={"pref-swatch swatch-" + accent.key} aria-hidden="true"></span>{accent.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </section>

        <section class="panel" id="panelPengingatEmail" aria-labelledby="hPengingatEmail" hidden={!profileUser || !["mahasiswa", "dosen"].includes(profileUser.role)}>
          <div class="panel-head">
            <div>
              <h2 id="hPengingatEmail">Pengingat email harian</h2>
              <p class="panel-sub">Ringkasan tenggat otomatis tiap pagi (07.00 WITA).</p>
            </div>
          </div>
          <div class="panel-body panel-form">
            <label class="toggle-row" for="toggleEmailHarian">
              <input id="toggleEmailHarian" type="checkbox" checked={reminderEnabled} disabled={savingReminder} onchange={toggleEmailReminder}>
              <span class="toggle-copy">
                <strong>Aktifkan ringkasan email harian</strong>
                <small id="hintEmailHarian" class:is-warn={!profileUser?.email_verified}>
                  {profileUser?.email_verified
                    ? "Email terverifikasi. Ringkasan hanya dikirim jika ada tugas proyek atau tugas individu yang mendesak/terlambat."
                    : "Email akunmu belum terverifikasi — verifikasi dulu supaya pengingat harian otomatis bisa dikirim."}
                </small>
              </span>
            </label>
          </div>
        </section>
      </div>
    </div>

    {#if emailMessage}
      <div class="alert alert-error" role="alert">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
        <p>{emailMessage}</p>
      </div>
    {/if}

    <dialog class="dialog email-dialog" id="dlgGantiEmail" aria-labelledby="judulGantiEmail" aria-modal="true" bind:this={emailDialog}>
      <div class="dialog-head">
        <h2 id="judulGantiEmail">Ganti alamat email</h2>
        <button class="icon-btn" id="tutupGantiEmail" type="button" aria-label="Tutup" onclick={closeEmailDialog}>
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
        </button>
      </div>
      <form id="formGantiEmail" novalidate onsubmit={changeEmail}>
        <div class="dialog-body">
          <div id="pesanGantiEmail" role="alert">
            {#if emailMessage}
              <div class="alert alert-error">
                <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
                <p>{emailMessage}</p>
              </div>
            {/if}
          </div>
          <p class="email-current-note">Email saat ini: <strong id="emailSaatIniTeks">{profileUser?.email || ""}</strong></p>
          <div class="field">
            <label class="field-label" for="emailBaru">Email baru</label>
            <input class="input" id="emailBaru" name="email_baru" type="email" maxlength="254" autocomplete="email" placeholder="nama@gmail.com" required bind:this={emailInput} bind:value={emailAddress} aria-invalid={Boolean(emailErrors.email_baru)} aria-describedby={emailErrors.email_baru ? "emailBaruError" : undefined}>
            {#if emailErrors.email_baru}<p class="field-error" id="emailBaruError">{emailErrors.email_baru}</p>{/if}
          </div>
          {#if hasPassword}
          <div class="field">
            <label class="field-label" for="passwordKonfirmEmail">Password saat ini</label>
            <input class="input" id="passwordKonfirmEmail" name="password" type="password" autocomplete="current-password" required bind:this={emailPasswordInput} bind:value={emailPassword} aria-invalid={Boolean(emailErrors.password)} aria-describedby={emailErrors.password ? "passwordEmailError" : undefined}>
            {#if emailErrors.password}<p class="field-error" id="passwordEmailError">{emailErrors.password}</p>{/if}
            <p class="field-hint">Konfirmasi password diperlukan untuk menjaga keamanan akunmu.</p>
          </div>
          {:else}
          <p class="field-hint">Atur password dulu di Keamanan akun untuk mengganti email.</p>
          {/if}
          {#if hasPassword}
          <label class="check-row" for="kirimVerifBaru">
            <input id="kirimVerifBaru" name="kirim_verifikasi" type="checkbox" bind:checked={sendNewVerification}>
            <span>Langsung kirim tautan verifikasi ke email baru</span>
          </label>
          {/if}
        </div>
        <div class="dialog-foot">
          <button class="btn btn-secondary" id="batalGantiEmail" type="button" onclick={closeEmailDialog}>Batal</button>
          <button class="btn btn-primary" type="submit" disabled={savingEmail || !hasPassword} aria-busy={savingEmail}>Simpan email baru</button>
        </div>
      </form>
    </dialog>

    <dialog class="dialog crop-dialog" id="dlgCropAvatar" aria-labelledby="judulCropAvatar" aria-modal="true" bind:this={cropDialog} onclose={closeCropDialog}>
      <div class="dialog-head">
        <h2 id="judulCropAvatar">Sesuaikan foto profil</h2>
        <button class="icon-btn" id="tutupCropAvatar" type="button" aria-label="Tutup" onclick={closeCropDialog}>
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
        </button>
      </div>
      <div class="dialog-body">
        <div id="pesanCrop" role="alert">
          {#if cropMessage}
            <div class="alert alert-error">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
              <p>{cropMessage}</p>
            </div>
          {/if}
        </div>
        <div class="crop-stage-wrap">
          <div class="crop-stage" id="cropStage" role="button" aria-label="Area crop foto. Gunakan tombol panah untuk menggeser, klik atau tekan Enter untuk reset." tabindex="0" bind:this={cropStage} onclick={handleCropClick} onkeydown={handleCropKeydown} onpointerdown={startCropDrag} onpointermove={moveCrop} onpointerup={endCropDrag} onpointercancel={endCropDrag} onwheel={handleCropWheel}>
            <canvas id="cropCanvas" width="280" height="280" aria-label="Area pemotongan foto profil" bind:this={cropCanvas}></canvas>
            <div class="crop-ring" aria-hidden="true"></div>
          </div>
          <p class="crop-help">Geser foto untuk mengatur posisi, lalu atur zoom sesuai keinginan.</p>
        </div>
        <div class="crop-controls">
          <label class="field-label" for="cropZoom">Perbesar</label>
          <input class="crop-slider" id="cropZoom" type="range" min="1" max="3" step="0.02" value={cropZoom} oninput={handleCropZoom}>
          <span class="crop-zoom-val tnum" id="cropZoomVal">{cropZoomValue}</span>
          <button class="btn btn-quiet btn-sm" id="btnResetCrop" type="button" onclick={resetCrop} disabled={savingAvatar}>Reset</button>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalCropAvatar" type="button" onclick={closeCropDialog} disabled={savingAvatar}>Batal</button>
        <button class="btn btn-primary" id="simpanCropAvatar" type="button" onclick={saveAvatar} disabled={savingAvatar} aria-busy={savingAvatar}>Simpan foto</button>
      </div>
    </dialog>
  