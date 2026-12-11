<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import Ikon from "./Ikon.svelte";
  import { SvelteSet } from "svelte/reactivity";

  let { t } = $props();

  const items = $derived(Array.isArray(t.subtasks) ? t.subtasks : []);
  const bolehCentang = $derived(
    proyekShell.project?.status !== "arsip" &&
    proyekShell.user.role === "mahasiswa" &&
    (proyekShell.project?.peran_proyek === "ketua" || proyekShell.user.id === t.pic_id)
  );
  const jumlahSelesai = $derived(items.filter((x) => x && x.selesai).length);

  // Subtask yang sedang menunggu balasan server. Tidak reaktif: hanya mencegah klik ganda.
  const sedangDikirim = new SvelteSet();

  async function centang(st, cb) {
    if (sedangDikirim.has(st.id)) {
      cb.checked = Boolean(st.selesai);
      return;
    }
    const nilaiLama = Boolean(st.selesai);
    const nilaiBaru = Boolean(cb.checked);
    sedangDikirim.add(st.id);
    st.selesai = nilaiBaru;
    if (nilaiBaru && typeof getRuntimeApi("UI").picuAnimasi === "function") getRuntimeApi("UI").picuAnimasi(cb, "is-pop", 260);
    try {
      const res = await api(`/api/projects/${proyekShell.id}/tasks/${t.id}/subtasks`, {
        method: "PATCH",
        body: { subtask_id: st.id, selesai: nilaiBaru },
      });
      const srv = res.tugas && Array.isArray(res.tugas.subtasks)
        ? res.tugas.subtasks.find((x) => x && String(x.id) === String(st.id))
        : null;
      if (srv) {
        st.selesai = Boolean(srv.selesai);
        cb.checked = st.selesai;
      }
    } catch (err) {
      cb.checked = nilaiLama;
      st.selesai = nilaiLama;
      getRuntimeApi("UI").toast(err.message || "Gagal memperbarui subtask.", "error");
    } finally {
      sedangDikirim.delete(st.id);
    }
  }
</script>

{#if items.length}
  <div class="task-subtask-card" role="region" aria-label="Checklist subtask tugas">
    <div class="task-guide-head">
      <span class="task-guide-title"><Ikon nama="check-square" /><strong>Checklist subtask</strong></span>
      <span class="task-guide-count tnum">{jumlahSelesai}/{items.length} selesai</span>
    </div>
    <ul class="task-subtask-list">
      {#each items as st (st.id)}
        <li class="task-subtask-item">
          <label class="task-subtask-label">
            <input
              type="checkbox"
              class="task-subtask-cb"
              checked={Boolean(st.selesai)}
              disabled={!bolehCentang}
              aria-label={"Subtask: " + st.teks}
              onchange={(e) => centang(st, e.currentTarget)}
            />
            <span class={"task-subtask-text" + (st.selesai ? " is-done" : "")}>{st.teks}</span>
          </label>
        </li>
      {/each}
    </ul>
  </div>
{/if}
