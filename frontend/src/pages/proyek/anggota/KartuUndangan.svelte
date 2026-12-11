<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import { salinTeks } from "../aksi-util.js";

  // Tombol yang sedang memproses: "buat" | "reset" | "nonaktif" | "".
  let aktif = $state("");

  const kode = $derived(proyekShell.project?.invite_code || null);
  const tautan = $derived(kode ? `${location.origin}/proyek?kode=${encodeURIComponent(kode)}` : "");

  async function buatAtauReset(jenis) {
    aktif = jenis;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/invite-code`, { method: "POST" });
      proyekShell.project.invite_code = res.invite_code;
      proyekShell.project.invite_code_updated_at = res.invite_code_updated_at || null;
      getRuntimeApi("UI").toast(jenis === "reset" ? "Kode undangan berhasil diperbarui." : "Kode undangan aktif.", "success");
    } catch (err) {
      getRuntimeApi("UI").toast(err.message, "error");
    } finally {
      aktif = "";
    }
  }

  async function nonaktifkan() {
    aktif = "nonaktif";
    try {
      await api(`/api/projects/${proyekShell.id}/invite-code`, { method: "DELETE" });
      proyekShell.project.invite_code = null;
      proyekShell.project.invite_code_updated_at = null;
      getRuntimeApi("UI").toast("Kode undangan dinonaktifkan.", "info");
    } catch (err) {
      getRuntimeApi("UI").toast(err.message, "error");
    } finally {
      aktif = "";
    }
  }
</script>

{#if kode}
  <section class="panel invite-card" aria-label="Kode undangan proyek">
    <div class="invite-card-copy">
      <strong>Kode undangan aktif</strong>
      <p>Bagikan kode atau tautan ini ke teman kelompok. Hanya ketua yang bisa melihat dan mengatur kode.</p>
    </div>
    <div class="invite-card-body">
      <code class="invite-code-pill" id="kodeUndanganAktif">{kode}</code>
      <div class="invite-card-actions">
        <button type="button" class="btn btn-primary btn-sm" onclick={() => salinTeks(kode, `Kode ${kode} disalin.`)}>Salin kode</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick={() => salinTeks(tautan, "Tautan undangan disalin.")}>Salin tautan</button>
        <button type="button" class="btn btn-quiet btn-sm" disabled={aktif !== ""} aria-busy={aktif === "reset" ? "true" : undefined} onclick={() => buatAtauReset("reset")}>Reset kode</button>
        <button type="button" class="btn btn-quiet btn-danger btn-sm" disabled={aktif !== ""} aria-busy={aktif === "nonaktif" ? "true" : undefined} onclick={nonaktifkan}>Nonaktifkan</button>
      </div>
    </div>
  </section>
{:else}
  <section class="panel invite-card" aria-label="Kode undangan proyek">
    <div class="invite-card-copy">
      <strong>Kode undangan proyek</strong>
      <p>Buat kode 6 karakter agar anggota kelompok bisa gabung sendiri tanpa perlu ditambah satu per satu.</p>
    </div>
    <div class="invite-card-actions">
      <button type="button" class="btn btn-secondary btn-sm" disabled={aktif !== ""} aria-busy={aktif === "buat" ? "true" : undefined} onclick={() => buatAtauReset("buat")}>Buat kode undangan</button>
    </div>
  </section>
{/if}
