<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import { bukaDialogTugas, muatUtama } from "../aksi-tugas.svelte.js";
  import { tugasUi, bukaDetail } from "./tugas-state.svelte.js";
  import {
    STATUS_TUGAS,
    formatTanggal,
    formatTanggalPendek,
    labelTahap,
    ringkasDeskripsiTugas,
    terlambat,
  } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import Progres from "./Progres.svelte";

  let { t } = $props();

  const arsip = $derived(proyekShell.project?.status === "arsip");
  const ketua = $derived(proyekShell.project?.peran_proyek === "ketua" && !arsip);
  const adalahPic = $derived(
    !arsip && proyekShell.action !== "resources" && proyekShell.user?.role === "mahasiswa" && proyekShell.user?.id === t.pic_id
  );
  const jumlahKomentar = $derived(Number(t.komentar_count) || 0);
  const late = $derived(terlambat(t, proyekShell.hariIni));
  const status = $derived(STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai);
  const subtasks = $derived(Array.isArray(t.subtasks) ? t.subtasks : []);
  const subtaskSelesai = $derived(subtasks.filter((x) => x && x.selesai).length);
  const tahap = $derived(labelTahap(t));
  const deskripsi = $derived(ringkasDeskripsiTugas(t.deskripsi));
  const bisaHapus = $derived(ketua && t.status === "belum_dimulai" && (Number(t.persen) || 0) === 0);
  const menuTerbuka = $derived(tugasUi.menu === t.id);

  let tombolMenu = $state(null);
  let naikKeAtas = $state(false);
  let hapusSibuk = $state(false);

  // Item menu: Progres, Diskusi, dan Riwayat membuka dialog detail. Ubah dan Hapus hanya untuk ketua.
  const aksi = $derived.by(() => {
    const daftar = [
      { kunci: "progres", label: adalahPic ? "Lapor Progres" : "Progres", ikon: "clock", aria: "Progres tugas " + t.judul },
      { kunci: "diskusi", label: jumlahKomentar > 0 ? `Diskusi (${jumlahKomentar})` : "Diskusi", ikon: "message-square", aria: "Diskusi tugas " + t.judul },
      { kunci: "riwayat", label: "Riwayat", ikon: "history", aria: "Riwayat tugas " + t.judul },
    ];
    if (ketua) daftar.push({ kunci: "ubah", label: "Ubah tugas", ikon: "settings", aria: "Ubah tugas " + t.judul });
    if (bisaHapus) daftar.push({ kunci: "hapus", label: "Hapus tugas", ikon: "x", aria: "Hapus tugas " + t.judul, bahaya: true });
    return daftar;
  });

  function bukaDariBaris(event) {
    if (event.target.closest("a, button, select, input, textarea, [role='menu']")) return;
    if (window.getSelection()?.toString()) return;
    bukaDetail(t.id, "progres", event.currentTarget);
  }

  function barisKeydown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    bukaDetail(t.id, "progres", event.currentTarget);
  }

  function toggleMenu() {
    if (menuTerbuka) {
      tugasUi.menu = null;
      return;
    }
    const rect = tombolMenu.getBoundingClientRect();
    naikKeAtas = window.innerHeight - rect.bottom < 190;
    tugasUi.menu = t.id;
  }

  async function jalankan(kunci) {
    tugasUi.menu = null;
    if (kunci === "ubah") {
      bukaDialogTugas(t);
      return;
    }
    if (kunci === "hapus") {
      await hapusTugas();
      return;
    }
    bukaDetail(t.id, kunci, tombolMenu);
  }

  async function hapusTugas() {
    const ok = await getRuntimeApi("UI").konfirmasi({
      judul: "Hapus tugas ini?",
      pesan: `Tugas "${t.judul}" akan dihapus permanen beserta riwayat dan diskusinya.`,
      labelYa: "Ya, hapus tugas",
      bahaya: true,
    });
    if (!ok) return;
    hapusSibuk = true;
    try {
      await api(`/api/projects/${proyekShell.id}/tasks/${t.id}`, { method: "DELETE" });
      getRuntimeApi("UI").toast(`Tugas "${t.judul}" dihapus.`, "success");
      await muatUtama();
    } catch (err) {
      getRuntimeApi("UI").toast(err.message || "Gagal menghapus tugas.", "error");
      hapusSibuk = false;
    }
  }
</script>

<tr id={"task-row-" + t.id} class="row-link" tabindex="0" aria-label={"Buka detail tugas " + t.judul} onclick={bukaDariBaris} onkeydown={barisKeydown}>
  <th scope="row" class="cell-nama">
    {#if tahap}<span class="ai-tahap-badge task-stage-pill">{tahap}</span>{/if}
    <button type="button" class="task-title-btn" onclick={(e) => bukaDetail(t.id, "progres", e.currentTarget)}>
      <strong>{t.judul}</strong>
    </button>
    {#if subtasks.length}
      <span class="task-subtask-pill tnum" id={"subtask-pill-" + t.id}>Checklist {subtaskSelesai}/{subtasks.length}</span>
    {/if}
    {#if deskripsi}<small class="desk">{deskripsi}</small>{/if}
  </th>
  <td data-label="PIC">{t.pic_nama}</td>
  <td data-label="Bobot">{String(t.bobot)}</td>
  <td data-label="Deadline">
    <span class={"due" + (late ? " late" : "")}>
      {#if late}<Ikon nama="alert-triangle" />Terlambat · {formatTanggal(t.deadline)}{:else}{formatTanggal(t.deadline)}{/if}
    </span>
    {#if t.tanggal_mulai}<small class="task-start-sub">Mulai {formatTanggalPendek(t.tanggal_mulai)}</small>{/if}
  </td>
  <td data-label="Progres"><Progres persen={t.persen} nama={t.judul} /></td>
  <td data-label="Status">
    <span class={("badge " + status.kelas).trim()}>{#if status.ikon}<Ikon nama={status.ikon} />{/if}{status.label}</span>
  </td>
  <td class="aksi-sel" aria-label={"Aksi untuk " + t.judul}>
    <div class="proj-task-row-actions">
      <button type="button"
        class={"btn btn-xs task-quick-btn " + (adalahPic ? "btn-primary task-quick-progres" : "btn-secondary")}
        aria-label={(adalahPic ? "Lapor progres tugas " : "Lihat progres tugas ") + t.judul}
        onclick={(e) => bukaDetail(t.id, "progres", e.currentTarget)}>
        <Ikon nama="clock" /><span>{adalahPic ? "Lapor progres" : "Progres"}</span>
      </button>
      <button type="button"
        class={"btn btn-secondary btn-xs task-quick-btn task-quick-diskusi" + (jumlahKomentar > 0 ? " has-comments" : "")}
        aria-label={`Diskusi tugas ${t.judul}${jumlahKomentar > 0 ? ` (${jumlahKomentar} komentar)` : ""}`}
        title={jumlahKomentar > 0 ? `Diskusi (${jumlahKomentar} komentar)` : "Buka diskusi tugas"}
        onclick={(e) => bukaDetail(t.id, "diskusi", e.currentTarget)}>
        <Ikon nama="message-square" />
        {#if jumlahKomentar > 0}<span class="task-comment-badge tnum">{jumlahKomentar}</span>{/if}
      </button>
      <div class="action-menu proj-task-action-menu">
        <button type="button" class="task-action-trigger" id={"task-action-trigger-" + t.id}
          aria-haspopup="menu" aria-expanded={String(menuTerbuka)}
          aria-controls={"task-actions-" + t.id} aria-label={"Aksi tugas " + t.judul}
          bind:this={tombolMenu} onclick={toggleMenu}>
          <Ikon nama="more-vertical" />
        </button>
        <div class={"action-menu-pop" + (naikKeAtas ? " is-up" : "")} id={"task-actions-" + t.id}
          role="menu" aria-labelledby={"task-action-trigger-" + t.id} hidden={!menuTerbuka}>
          {#each aksi as item (item.kunci)}
            <button type="button" role="menuitem"
              class={"action-menu-item" + (item.bahaya ? " is-danger" : "")}
              aria-label={item.aria}
              disabled={item.kunci === "hapus" && hapusSibuk}
              onclick={() => jalankan(item.kunci)}>
              <Ikon nama={item.ikon} /><span class="action-menu-lbl">{item.label}</span>
            </button>
          {/each}
        </div>
      </div>
    </div>
  </td>
</tr>
