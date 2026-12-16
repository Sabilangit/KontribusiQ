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
  let inputs = {};
  let query;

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

  onMount(() => {
    query = new URLSearchParams(window.location.search);
    if (mode === "login") {
      if (query.has("nonaktif")) showMessage("Akun ini tidak aktif. Hubungi admin.");
      else if (query.has("verified")) showMessage("Email berhasil diverifikasi. Silakan masuk ke akunmu.", "success");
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
      <input bind:this={inputs.password} bind:value={password} class="input" id="password" name="password" type="password" autocomplete={mode === "login" ? "current-password" : "new-password"} required aria-invalid={fieldErrors.password ? "true" : undefined} aria-describedby={fieldErrors.password ? "passwordError" : mode === "register" || mode === "reset" ? "petunjuk-password" : undefined} onblur={() => checkField("password")} oninput={() => clearFieldError("password")}>
      {#if mode === "register" || mode === "reset"}<p class="field-hint" id="petunjuk-password">Minimal 8 karakter.</p>{/if}
      {#if fieldErrors.password}<p class="field-error" id="passwordError" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>{fieldErrors.password}</p>{/if}
    </div>
  {/if}
  {#if mode === "register" || mode === "reset"}
    <div class="field">
      <label class="field-label" for="konfirmasi">{mode === "reset" ? "Ulangi password baru" : "Ulangi password"}</label>
      <input bind:this={inputs.konfirmasi} bind:value={konfirmasi} class="input" id="konfirmasi" name="konfirmasi" type="password" autocomplete="new-password" required aria-invalid={fieldErrors.konfirmasi ? "true" : undefined} aria-describedby={fieldErrors.konfirmasi ? "konfirmasiError" : undefined} onblur={() => checkField("konfirmasi")} oninput={() => clearFieldError("konfirmasi")}>
      {#if fieldErrors.konfirmasi}<p class="field-error" id="konfirmasiError" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>{fieldErrors.konfirmasi}</p>{/if}
    </div>
  {/if}
  <button class="btn btn-primary btn-block" type="submit" disabled={submitting} aria-busy={submitting}>
    {mode === "login" ? "Masuk" : mode === "register" ? "Daftar" : mode === "forgot" ? "Kirim tautan reset" : "Simpan password baru"}
  </button>
</form>
