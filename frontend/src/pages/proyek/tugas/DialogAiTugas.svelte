<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onDestroy, onMount, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import { dialogAiTugas, muatUtama, tutupDialogAiTugas } from "../aksi-tugas.svelte.js";
  import { salinTeks } from "../aksi-util.js";
  import { aturTampilan } from "./tugas-state.svelte.js";
  import { MAKS_TUGAS_AI, susunDraft } from "./ai-plan-util.js";
  import { formatRingkasanWhatsapp } from "./roadmap-wa.js";
  import { formatTanggalPendek, parsePrasyaratTeks, selisihHariInklusif } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import AiDraftList from "./AiDraftList.svelte";

  let dlg = $state(null);

  let promptTeks = $state("");
  let aiDepth = $state("standar");
  let aiStyle = $state("tahap");
  let tanggalMulai = $state("");
  let templates = $state([]);
  let statusAi = $state("");
  let aiConfigured = $state(false);
  let templateSudahMuat = $state(false);
  let sibukGenerate = $state(false);
  let sibukSimpan = $state(false);

  let drafts = $state([]);
  let view = $state("roadmap");
  let sumber = $state("");
  let strategi = $state("");
  let pesan = $state("");

  const project = $derived(proyekShell.project);
  const anggotaList = $derived(
    proyekShell.anggota.length
      ? proyekShell.anggota
      : proyekShell.user ? [{ id: proyekShell.user.id, nama: proyekShell.user.nama }] : []
  );
  const terpilih = $derived(drafts.filter((d) => d.checked));
  const bisaPecah = $derived(aiConfigured && drafts.length < MAKS_TUGAS_AI);
  const judulPratinjau = $derived(`Pratinjau roadmap & tugas — ${sumber} (${drafts.length})`);
  const labelSimpan = $derived(
    terpilih.length > 0 ? `Simpan ${terpilih.length} tugas & tampilkan roadmap` : "Simpan tugas terpilih"
  );

  // Info rentang tanggal di samping tanggal mulai.
  const rentangInfo = $derived.by(() => {
    const mulai = tanggalMulai || proyekShell.hariIni;
    const dl = project?.deadline;
    if (!dl) return "Rentang otomatis 14 hari (deadline proyek belum diatur)";
    const durasi = selisihHariInklusif(mulai, dl);
    return durasi
      ? `s.d. ${formatTanggalPendek(dl)} (${durasi} hari)`
      : `Deadline proyek: ${formatTanggalPendek(dl)}`;
  });

  // Beban per anggota dari tugas yang terpilih, ditampilkan sebagai chip di atas daftar draft.
  const beban = $derived.by(() => {
    const map = new Map(anggotaList.map((a) => [a.id, { nama: a.nama, tugas: 0, bobot: 0 }]));
    for (const d of drafts) {
      if (!d.checked) continue;
      const hit = map.get(d.pic_id);
      if (hit) {
        hit.tugas += 1;
        hit.bobot += Number.isFinite(Number(d.bobot)) ? Math.max(0, Number(d.bobot)) : 0;
      }
    }
    return [...map.values()];
  });

  $effect(() => {
    const buka = dialogAiTugas.buka;
    void dialogAiTugas.sesi;
    if (!dlg) return;
    if (buka) untrack(() => bukaForm());
    else if (dlg.open) dlg.close();
  });

  onMount(() => getRuntimeApi("UI").pasangDialog(dlg));
  onDestroy(() => tutupDialogAiTugas());

  function bukaForm() {
    pesan = "";
    drafts = [];
    strategi = "";
    promptTeks = String(project?.deskripsi || project?.nama || "").trim().slice(0, 600);
    tanggalMulai = proyekShell.hariIni || new Date().toISOString().slice(0, 10);
    statusAi = "Memuat opsi...";
    templates = [];
    if (!dlg.open) dlg.showModal();
    muatTemplates().catch((err) => {
      statusAi = "";
      pesan = err.message;
    });
  }

  async function muatTemplates() {
    const qs = tanggalMulai ? `?tanggal_mulai=${encodeURIComponent(tanggalMulai)}` : "";
    const res = await api(`/api/projects/${proyekShell.id}/tasks/ai-templates${qs}`);
    aiConfigured = Boolean(res.ai_configured);
    templateSudahMuat = true;
    statusAi = aiConfigured
      ? "Asisten AI aktif (batas 12×/jam per akun)."
      : "Asisten AI belum dikonfigurasi di server — gunakan template lokal di bawah.";
    if (Array.isArray(res.templates)) templates = res.templates;
  }

  function isiDraft(listTugas, labelSumber, ringkasanAlur = "") {
    drafts = susunDraft(listTugas, anggotaList);
    sumber = labelSumber;
    strategi = String(ringkasanAlur || "").trim();
    view = "roadmap";
  }

  function pakaiTemplate(tpl) {
    pesan = "";
    if (!tpl.tasks || !tpl.tasks.length) {
      pesan = "Semua tugas dari template ini sudah ada di proyek.";
      return;
    }
    isiDraft(tpl.tasks, `Template ${tpl.nama}`, tpl.ringkasan_alur || "");
  }

  async function buatSaran() {
    pesan = "";
    sibukGenerate = true;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/tasks/ai-plan`, {
        method: "POST",
        body: {
          deskripsi: promptTeks.trim(),
          kedalaman: aiDepth,
          gaya: aiStyle,
          tanggal_mulai: tanggalMulai || "",
        },
      });
      isiDraft(res.tasks || [], "Saran AI", res.ringkasan_alur || "");
    } catch (err) {
      pesan = err.message;
    } finally {
      sibukGenerate = false;
    }
  }

  // Memecah satu draft menjadi beberapa subtugas lewat AI. Pengganti menempati posisi draft asli.
  async function pecahTugas(index, tombol) {
    const target = drafts[index];
    if (!target) return;
    if (drafts.length >= MAKS_TUGAS_AI) {
      pesan = "Jumlah pratinjau sudah mencapai batas maksimal 15 tugas.";
      return;
    }
    pesan = "";
    getRuntimeApi("UI").sibuk(tombol, true);
    try {
      const res = await api(`/api/projects/${proyekShell.id}/tasks/ai-split`, {
        method: "POST",
        body: {
          judul: target.judul,
          deskripsi: target.deskripsi,
          tahap: target.tahap,
          urutan_tahap: target.urutan_tahap,
          prasyarat_tahap: target.prasyarat_tahap,
          bobot: target.bobot ?? 0,
          tanggal_mulai: target.tanggal_mulai,
          deadline: target.deadline,
          existing_titles: drafts.filter((_, i) => i !== index).map((d) => d.judul),
        },
      });
      const subItems = Array.isArray(res.tasks) ? res.tasks : [];
      if (!subItems.length) return;
      const sisaSlot = Math.max(1, MAKS_TUGAS_AI - (drafts.length - 1));
      const pengganti = subItems.slice(0, sisaSlot).map((t, sIdx) => ({
        checked: true,
        urutan_tahap: t.urutan_tahap || target.urutan_tahap || 1,
        tahap: t.tahap || target.tahap || "",
        prasyarat_tahap: Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : (target.prasyarat_tahap || []),
        judul: t.judul || "",
        langkah: Array.isArray(t.langkah) ? t.langkah : [],
        target_selesai: t.target_selesai || "",
        saran_bukti: t.saran_bukti || "",
        deskripsi: t.deskripsi || "",
        bobot: Math.min(10, Math.max(1, Math.round(Number(t.bobot) || 4))),
        tanggal_mulai: t.tanggal_mulai || target.tanggal_mulai || "",
        deadline: t.deadline || target.deadline || "",
        pic_id: sIdx === 0 ? target.pic_id : anggotaList[(index + sIdx) % anggotaList.length].id,
      }));
      drafts.splice(index, 1, ...pengganti);
      getRuntimeApi("UI").toast(`Tugas dipecah menjadi ${pengganti.length} subtugas spesifik.`, "success");
    } catch (err) {
      pesan = err.message;
    } finally {
      getRuntimeApi("UI").sibuk(tombol, false);
    }
  }

  function salinWa() {
    const teks = formatRingkasanWhatsapp(terpilih, {
      project,
      anggota: proyekShell.anggota,
      user: proyekShell.user,
      hariIni: proyekShell.hariIni,
      ringkasanAlur: strategi,
    });
    salinTeks(teks, "Roadmap & pembagian tugas disalin untuk WhatsApp.");
  }

  async function simpanTerpilih() {
    pesan = "";
    if (!terpilih.length) return;
    const payload = [];
    for (let i = 0; i < terpilih.length; i++) {
      const item = terpilih[i];
      const judul = String(item.judul || "").trim();
      const bobot = Number(item.bobot);
      if (!judul) {
        pesan = `Tugas #${i + 1}: Judul wajib diisi.`;
        return;
      }
      if (!Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
        pesan = `Tugas #${i + 1}: Bobot harus bilangan bulat 1–10.`;
        return;
      }
      const mulaiStr = String(item.tanggal_mulai || "").trim();
      const dlStr = String(item.deadline || "").trim();
      if (mulaiStr && dlStr && mulaiStr > dlStr) {
        pesan = `Tugas #${i + 1}: Tanggal mulai tidak boleh melewati deadline.`;
        return;
      }
      const urutanNum = item.urutan_tahap ? Number(item.urutan_tahap) : null;
      if (urutanNum !== null && (!Number.isInteger(urutanNum) || urutanNum < 1 || urutanNum > 15)) {
        pesan = `Tugas #${i + 1}: Urutan tahap harus 1–15.`;
        return;
      }
      const parsedDeps = item.prasyarat_raw !== undefined
        ? parsePrasyaratTeks(item.prasyarat_raw)
        : parsePrasyaratTeks(item.prasyarat_tahap);
      if (parsedDeps === null) {
        pesan = `Tugas #${i + 1}: Format prasyarat tahap tidak valid.`;
        return;
      }
      if (urutanNum && parsedDeps.some((p) => p >= urutanNum)) {
        pesan = `Tugas #${i + 1}: Prasyarat tahap harus merujuk tahap sebelumnya.`;
        return;
      }
      const langkahSubtasks = Array.isArray(item.langkah)
        ? item.langkah
            .map((s, idx) => ({ id: `st-${idx + 1}`, teks: String(s || "").trim().slice(0, 160), selesai: false }))
            .filter((s) => s.teks)
            .slice(0, 20)
        : [];
      payload.push({
        judul,
        deskripsi: String(item.deskripsi || "").trim(),
        pic_id: Number(item.pic_id),
        bobot,
        deadline: dlStr,
        tahap: String(item.tahap || "").trim(),
        urutan_tahap: urutanNum,
        tanggal_mulai: mulaiStr,
        prasyarat_tahap: parsedDeps,
        subtasks: langkahSubtasks,
      });
    }

    sibukSimpan = true;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/tasks/batch`, {
        method: "POST",
        body: { tasks: payload, roadmap_ringkasan: strategi || "" },
      });
      tutupDialogAiTugas();
      aturTampilan("roadmap");
      getRuntimeApi("UI").toast(`${res.count || payload.length} tugas berhasil ditambahkan ke Roadmap.`, "success");
      await muatUtama();
    } catch (err) {
      pesan = err.message;
    } finally {
      sibukSimpan = false;
    }
  }
</script>

<dialog class="dialog ai-plan-dialog" id="dlgAiTugas" aria-labelledby="judulDlgAiTugas" aria-modal="true" bind:this={dlg}
  onclose={() => { if (dialogAiTugas.buka) tutupDialogAiTugas(); }}>
  <div class="dialog-head">
    <h2 id="judulDlgAiTugas">Bantu bagi tugas</h2>
    <button class="icon-btn" id="tutupAiTugas" type="button" aria-label="Tutup" onclick={() => tutupDialogAiTugas()}>
      <Ikon nama="x" />
    </button>
  </div>
  <div class="dialog-body">
    <div id="pesanAiTugas" role="alert">
      {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
    </div>

    <div class="ai-plan-box">
      <div class="field">
        <div class="ai-label-row">
          <label class="field-label" for="aiPromptInput">Rencana proyek (untuk Asisten AI)</label>
          <span class="ai-char-count tnum" id="aiPromptCount">{promptTeks.length}/600</span>
        </div>
        <textarea class="input" id="aiPromptInput" rows="3" maxlength="600"
          placeholder="Contoh: Membuat sistem reservasi ruang lab kampus dengan login mahasiswa, jadwal ruangan, form peminjaman, persetujuan admin, dan laporan PDF."
          bind:value={promptTeks}></textarea>
        <p class="field-hint">Jangan masukkan data pribadi/rahasia. AI menyusun langkah 1-2-3, target selesai, dan saran bukti yang bisa kamu edit sebelum disimpan.</p>
      </div>

      <div class="ai-options-grid">
        <div class="ai-opt-group">
          <span class="ai-opt-label">Kedalaman tugas</span>
          <div class="ai-chip-row" id="aiDepthChips" role="group" aria-label="Pilih kedalaman pembagian tugas">
            <button class="ai-chip-btn" type="button" aria-pressed={String(aiDepth === "ringkas")} onclick={() => (aiDepth = "ringkas")}>Ringkas (5–7)</button>
            <button class="ai-chip-btn" type="button" aria-pressed={String(aiDepth === "standar")} onclick={() => (aiDepth = "standar")}>Standar (8–11)</button>
            <button class="ai-chip-btn" type="button" aria-pressed={String(aiDepth === "detail")} onclick={() => (aiDepth = "detail")}>Detail (12–15)</button>
          </div>
        </div>
        <div class="ai-opt-group">
          <span class="ai-opt-label">Gaya pemecahan</span>
          <div class="ai-chip-row" id="aiStyleChips" role="group" aria-label="Pilih gaya pemecahan tugas">
            <button class="ai-chip-btn" type="button" aria-pressed={String(aiStyle === "tahap")} onclick={() => (aiStyle = "tahap")}>Per Tahap Waktu</button>
            <button class="ai-chip-btn" type="button" aria-pressed={String(aiStyle === "modul")} onclick={() => (aiStyle = "modul")}>Per Fitur / Modul</button>
          </div>
        </div>
        <div class="ai-opt-group ai-opt-schedule">
          <label class="ai-opt-label" for="aiStartDate">Tanggal mulai roadmap</label>
          <div class="ai-date-row">
            <input class="input input-sm" id="aiStartDate" type="date" aria-label="Tanggal mulai roadmap proyek"
              bind:value={tanggalMulai}
              onchange={() => muatTemplates().catch(() => {})} />
            <span class="ai-date-span" id="aiDateSpanNote">{rentangInfo}</span>
          </div>
        </div>
      </div>

      <div class="ai-gen-row">
        <button class="btn btn-primary btn-sm" id="btnGenerateAi" type="button"
          disabled={sibukGenerate || (templateSudahMuat && !aiConfigured)}
          aria-busy={sibukGenerate ? "true" : undefined} onclick={buatSaran}>Buat saran tugas &amp; roadmap (AI)</button>
        <span class="ai-status-note" id="aiStatusNote">{statusAi}</span>
      </div>
    </div>

    <div class="ai-tpl-section">
      <p class="ai-tpl-label">Atau pakai template lokal instan (tanpa kuota AI):</p>
      <div class="ai-tpl-btns" id="aiTemplateBtns">
        {#each templates as tpl (tpl.nama)}
          <button type="button" class="btn btn-secondary btn-sm" title={tpl.ringkas || ""} onclick={() => pakaiTemplate(tpl)}>{tpl.nama}</button>
        {/each}
      </div>
    </div>

    {#if drafts.length}
      <div class="ai-draft-section" id="aiDraftSection">
        <div class="ai-draft-head">
          <div>
            <strong id="aiDraftTitle">{judulPratinjau}</strong>
            <small>Setiap tahap bisa melibatkan beberapa PIC, dengan 1 PIC penanggung jawab per tugas agar skor tetap adil.</small>
          </div>
          <div class="ai-draft-toolbar">
            <div class="view-seg" role="group" aria-label="Mode pratinjau tugas">
              <button class="view-seg-btn" id="btnAiViewRoadmap" type="button" aria-pressed={String(view === "roadmap")} onclick={() => (view = "roadmap")}>Roadmap</button>
              <button class="view-seg-btn" id="btnAiViewPeta" type="button" aria-pressed={String(view === "peta")} onclick={() => (view = "peta")}>Peta kerja</button>
              <button class="view-seg-btn" id="btnAiViewEdit" type="button" aria-pressed={String(view === "edit")} onclick={() => (view = "edit")}>Edit detail</button>
            </div>
            <button class="btn btn-secondary btn-sm" id="btnSalinWaAi" type="button" disabled={terpilih.length === 0} onclick={salinWa}>Salin untuk WA</button>
          </div>
        </div>
        <p class="ai-strategy-note" id="aiStrategyNote" hidden={!strategi}>{strategi}</p>
        <div class="ai-load-summary" id="aiLoadSummary" aria-live="polite">
          {#each beban as b, bi (bi)}
            <span class="ai-load-chip"><strong>{b.nama}</strong>{b.tugas} tugas · bobot {b.bobot}</span>
          {/each}
        </div>
        <div class="ai-draft-list" id="aiDraftList">
          <AiDraftList bind:drafts {view} {anggotaList} {bisaPecah} onPecah={pecahTugas} />
        </div>
      </div>
    {/if}
  </div>
  <div class="dialog-foot">
    <button class="btn btn-secondary" id="batalAiTugas" type="button" onclick={() => tutupDialogAiTugas()}>Batal</button>
    <button class="btn btn-primary" id="simpanAiTugas" type="button"
      disabled={terpilih.length === 0 || sibukSimpan}
      aria-busy={sibukSimpan ? "true" : undefined} onclick={simpanTerpilih}>{labelSimpan}</button>
  </div>
</dialog>
