<script>
  import { onMount } from "svelte";
  import { emitUtEvent } from "../lib/app.js";

  let { mode } = $props();
  let nama = $state("");
  let email = $state("");
  let password = $state("");
  let konfirmasi = $state("");
  let fieldErrors = $state({});
  let message = $state("");
  let messageType = $state("error");
  let submitting = $state(false);
  let showPassword = $state(false);
  let showKonfirmasi = $state(false);
  let googleEnabled = $state(false);
  let googleHref = $state("/api/auth/google");
  let utRole = $state("");
  let inputs = {};
  let query;

  const UT_SANDBOX_ACCOUNTS = {
    anggota: { label: "Mahasiswa Anggota", email: "ut.anggota@ut.kq.id" },
    ketua: { label: "Mahasiswa Ketua", email: "ut.ketua@ut.kq.id" },
    dosen: { label: "Dosen Pengampu", email: "ut.dosen@ut.kq.id" },
    admin: { label: "Admin Sistem", email: "ut.admin@ut.kq.id" },
  };

  async function quickUtLogin(targetEmail) {
    email = targetEmail;
    password = "UtLab2026!";
    message = "";
    fieldErrors = {};
    submitting = true;
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({ email: targetEmail, password: "UtLab2026!" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        showMessage(result.error || "Gagal masuk dengan akun sandbox UT.");
        return;
      }
      emitUtEvent({ kind: "auth", action: "login", email: targetEmail });
      try {
        sessionStorage.removeItem("kontribusiq-shell-v1");
        sessionStorage.removeItem("kontribusiq-dash-v1");
      } catch {
        // ignore
      }
      location.href = "/dashboard";
    } catch {
      showMessage("Tidak bisa terhubung ke server. Periksa koneksimu lalu coba lagi.");
    } finally {
      submitting = false;
    }
  }

  function values() {
    return { nama, email, password, konfirmasi };
  }

  function validateField(field, data = values()) {
    if (field === "nama" && mode === "register") {
      return !data.nama.trim() ? "Nama lengkap wajib diisi." : "";
    }
    if (field === "email" && mode !== "reset") {
      if (!data.email.trim()) return "Email wajib diisi.";
      if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) return "Format email belum benar.";
      return "";
    }
    if (field === "password" && mode !== "forgot") {
      if (!data.password) return "Password wajib diisi.";
      if ((mode === "register" || mode === "reset") && data.password.length < 8) {
        return "Password minimal 8 karakter.";
      }
      return "";
    }
    if (field === "konfirmasi" && (mode === "register" || mode === "reset")) {
      return data.konfirmasi !== data.password ? "Konfirmasi password tidak sama." : "";
    }
    return "";
  }

  function validate() {
    const fields = mode === "forgot"
      ? ["email"]
      : mode === "reset"
        ? ["password", "konfirmasi"]
        : ["nama", "email", "password", "konfirmasi"];
    return Object.fromEntries(fields.flatMap((field) => {
      const error = validateField(field);
      return error ? [[field, error]] : [];
    }));
  }

  function checkField(field) {
    const error = validateField(field);
    if (!values()[field] && !fieldErrors[field]) return;
    fieldErrors = { ...fieldErrors, [field]: error };
  }

  function clearFieldError(field) {
    if (!fieldErrors[field]) return;
    const error = validateField(field);
    if (!error) fieldErrors = { ...fieldErrors, [field]: "" };
  }

  function showMessage(text, type = "error") {
    message = text;
    messageType = type;
  }

  function syncFormValues(form) {
    const data = new FormData(form);
    if (mode === "register") nama = String(data.get("nama") || "");
    if (mode !== "reset") email = String(data.get("email") || "");
    if (mode !== "forgot") password = String(data.get("password") || "");
    if (mode === "register" || mode === "reset") konfirmasi = String(data.get("konfirmasi") || "");
  }

  async function submit(event) {
    event.preventDefault();
    syncFormValues(event.currentTarget);
    message = "";
    fieldErrors = {};
    const errors = validate();
    if (Object.keys(errors).length) {
      fieldErrors = errors;
      inputs[Object.keys(errors)[0]]?.focus();
      return;
    }

    const data = values();
    let endpoint = mode === "register" ? "/api/register" : "/api/login";
    let payload = mode === "register"
      ? { nama: data.nama, email: data.email, password: data.password, konfirmasi: data.konfirmasi }
      : { email: data.email, password: data.password };
    if (mode === "forgot") {
      endpoint = "/api/forgot-password";
      payload = { email: data.email };
    } else if (mode === "reset") {
      const token = query.get("token") || "";
      if (!token) {
        showMessage("Tautan reset password tidak memiliki token yang valid.");
        return;
      }
      endpoint = "/api/reset-password";
      payload = { token, password_baru: data.password };
    }

    submitting = true;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const text = result.error || "Terjadi kesalahan. Coba lagi.";
        const field = {
          "Email sudah terdaftar.": "email",
          "Format email tidak valid.": "email",
          "Password minimal 8 karakter.": "password",
        }[text];
        if (field) {
          fieldErrors = { ...fieldErrors, [field]: text };
          inputs[field]?.focus();
        } else {
          showMessage(text);
        }
        return;
      }

      if (mode === "forgot") {
        email = "";
        showMessage(result.message || "Jika email terdaftar, tautan reset password telah dikirim.", "success");
        return;
      }
      if (mode === "reset") {
        password = "";
        konfirmasi = "";
        showMessage(result.message || "Password berhasil diatur ulang. Mengarahkan ke halaman masuk...", "success");
        setTimeout(() => { location.href = "/masuk"; }, 1400);
        return;
      }

      emitUtEvent({
        kind: "auth",
        action: mode === "register" ? "register" : "login",
        email: data.email,
      });

      try {
        sessionStorage.removeItem("kontribusiq-shell-v1");
        sessionStorage.removeItem("kontribusiq-dash-v1");
      } catch {
        // Storage is optional in private browsing contexts.
      }
      location.href = "/dashboard";
    } catch {
      showMessage("Tidak bisa terhubung ke server. Periksa koneksimu lalu coba lagi.");
    } finally {
      submitting = false;
    }
  }

  function clearShellCache() {
    try {
      sessionStorage.removeItem("kontribusiq-shell-v1");
      sessionStorage.removeItem("kontribusiq-dash-v1");
    } catch {
      // Storage is optional in private browsing contexts.
    }
  }

  onMount(() => {
    query = new URLSearchParams(window.location.search);
    if (mode === "login" || mode === "register") {
      const next = query.get("next");
      if (next) googleHref = `/api/auth/google?next=${encodeURIComponent(next)}`;
      fetch("/api/auth/config")
        .then((response) => (response.ok ? response.json() : null))
        .then((config) => {
          googleEnabled = Boolean(config && config.google_login);
        })
        .catch(() => {});
    }
    if (mode === "login") {
      const reqRole = (query.get("ut_role") || "").toLowerCase();
      if (UT_SANDBOX_ACCOUNTS[reqRole]) {
        utRole = reqRole;
        email = UT_SANDBOX_ACCOUNTS[reqRole].email;
        password = "UtLab2026!";
      }
      if (query.has("nonaktif")) showMessage("Akun ini tidak aktif. Hubungi admin.");
      else if (query.get("google") === "gagal") showMessage("Login dengan Google gagal. Coba lagi.");
      else if (query.has("verified")) showMessage("Email berhasil diverifikasi. Silakan masuk ke akunmu.", "success");
      else if (query.has("ut_reset")) showMessage("Sesi berakhir dan progres akun uji telah direset otomatis. Siap dipakai responden berikutnya.", "success");
      else if (query.has("lanjut")) showMessage("Silakan masuk untuk melanjutkan.", "info");
    }
    if (mode !== "reset") {
      fetch("/api/me")
        .then((response) => {
          if (response.ok) location.href = "/dashboard";
        })
        .catch(() => {});
    }
  });
</script>

<div id="pesan" aria-live="polite">
  {#if mode === "login" && utRole && UT_SANDBOX_ACCOUNTS[utRole]}
    <div class="alert alert-info" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
      <p><strong>Mode Usability Testing ({UT_SANDBOX_ACCOUNTS[utRole].label}):</strong> Akun sandbox siap digunakan.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button
          type="button"
          class="btn btn-primary btn-sm"
          disabled={submitting}
          onclick={() => quickUtLogin(UT_SANDBOX_ACCOUNTS[utRole].email)}
        >
          Masuk Cepat ({UT_SANDBOX_ACCOUNTS[utRole].email})
        </button>
        {#if UT_SANDBOX_ACCOUNTS[utRole].altEmail}
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            disabled={submitting}
            onclick={() => quickUtLogin(UT_SANDBOX_ACCOUNTS[utRole].altEmail)}
          >
            Masuk Kandidat ({UT_SANDBOX_ACCOUNTS[utRole].altEmail})
          </button>
        {/if}
      </div>
    </div>
  {/if}
  {#if message}
    <div class={"alert alert-" + messageType} role="alert">
      <svg class="icon" aria-hidden="true">
        <use href={messageType === "success" ? "/icons.svg#check-circle" : messageType === "info" ? "/icons.svg#info" : "/icons.svg#alert-circle"}/>
      </svg>
      <p>{message}</p>
    </div>
  {/if}
</div>

<form id="authForm" method="post" data-mode={mode} novalidate onsubmit={submit}>
  {#if mode === "register"}
    <div class="field">
      <label class="field-label" for="nama">Nama lengkap</label>
      <input bind:this={inputs.nama} bind:value={nama} class="input" id="nama" name="nama" type="text" autocomplete="name" required aria-invalid={fieldErrors.nama ? "true" : undefined} aria-describedby={fieldErrors.nama ? "namaError" : undefined} onblur={() => checkField("nama")} oninput={() => clearFieldError("nama")}>
      {#if fieldErrors.nama}<p class="field-error" id="namaError" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>{fieldErrors.nama}</p>{/if}
    </div>
  {/if}
  {#if mode !== "reset"}
    <div class="field">
      <label class="field-label" for="email">{mode === "forgot" ? "Email akun" : "Email"}</label>
      <input bind:this={inputs.email} bind:value={email} class="input" id="email" name="email" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" required aria-invalid={fieldErrors.email ? "true" : undefined} aria-describedby={fieldErrors.email ? "emailError" : undefined} onblur={() => checkField("email")} oninput={() => clearFieldError("email")}>
      {#if fieldErrors.email}<p class="field-error" id="emailError" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>{fieldErrors.email}</p>{/if}
    </div>
  {/if}
  {#if mode !== "forgot"}
    <div class="field">
      <div class="field-label-row">
        <label class="field-label" for="password">{mode === "reset" ? "Password baru" : "Password"}</label>
        {#if mode === "login"}<a class="auth-forgot" href="lupa-password">Lupa password?</a>{/if}
      </div>
      <div class="password-wrap">
        <input bind:this={inputs.password} bind:value={password} class="input" id="password" name="password" type={showPassword ? "text" : "password"} autocomplete={mode === "login" ? "current-password" : "new-password"} required aria-invalid={fieldErrors.password ? "true" : undefined} aria-describedby={fieldErrors.password ? "passwordError" : mode === "register" || mode === "reset" ? "petunjuk-password" : undefined} onblur={() => checkField("password")} oninput={() => clearFieldError("password")}>
        <button type="button" class="password-toggle" aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"} aria-pressed={showPassword} onclick={() => (showPassword = !showPassword)}>
          <svg class="icon" aria-hidden="true"><use href={showPassword ? "/icons.svg#eye-off" : "/icons.svg#eye"}/></svg>
        </button>
      </div>
      {#if mode === "register" || mode === "reset"}<p class="field-hint" id="petunjuk-password">Minimal 8 karakter.</p>{/if}
      {#if fieldErrors.password}<p class="field-error" id="passwordError" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>{fieldErrors.password}</p>{/if}
    </div>
  {/if}
  {#if mode === "register" || mode === "reset"}
    <div class="field">
      <label class="field-label" for="konfirmasi">{mode === "reset" ? "Ulangi password baru" : "Ulangi password"}</label>
      <div class="password-wrap">
        <input bind:this={inputs.konfirmasi} bind:value={konfirmasi} class="input" id="konfirmasi" name="konfirmasi" type={showKonfirmasi ? "text" : "password"} autocomplete="new-password" required aria-invalid={fieldErrors.konfirmasi ? "true" : undefined} aria-describedby={fieldErrors.konfirmasi ? "konfirmasiError" : undefined} onblur={() => checkField("konfirmasi")} oninput={() => clearFieldError("konfirmasi")}>
        <button type="button" class="password-toggle" aria-label={showKonfirmasi ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"} aria-pressed={showKonfirmasi} onclick={() => (showKonfirmasi = !showKonfirmasi)}>
          <svg class="icon" aria-hidden="true"><use href={showKonfirmasi ? "/icons.svg#eye-off" : "/icons.svg#eye"}/></svg>
        </button>
      </div>
      {#if fieldErrors.konfirmasi}<p class="field-error" id="konfirmasiError" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>{fieldErrors.konfirmasi}</p>{/if}
    </div>
  {/if}
  <button class="btn btn-primary btn-block" type="submit" disabled={submitting} aria-busy={submitting}>
    {mode === "login" ? "Masuk" : mode === "register" ? "Daftar" : mode === "forgot" ? "Kirim tautan reset" : "Simpan password baru"}
  </button>
</form>

{#if googleEnabled && (mode === "login" || mode === "register")}
  <div class="auth-divider" aria-hidden="true"><span>atau</span></div>
  <a class="btn btn-secondary btn-block auth-google" href={googleHref} onclick={clearShellCache}>
    <svg class="auth-google-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"/>
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z"/>
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.98 11.98 0 0 0 12 0 11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/>
    </svg>
    Masuk dengan Google
  </a>
{/if}
