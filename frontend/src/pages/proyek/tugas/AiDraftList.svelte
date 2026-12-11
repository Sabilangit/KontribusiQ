<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { proyekShell } from "../shell.svelte.js";
  import { formatRentangTanggal, inisial, kelompokkanTahapRoadmap, parsePrasyaratTeks } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import AiMapTask from "./AiMapTask.svelte";
  import MiniLinimasaDraft from "./MiniLinimasaDraft.svelte";
  import { SvelteMap } from "svelte/reactivity";

  // Daftar pratinjau tugas AI/template dalam tiga mode: Roadmap, Peta kerja, dan Edit detail.
  // drafts dibinding ke dialog induk, jadi perubahan di mode Edit langsung terbaca di mode lain.
  let { drafts = $bindable([]), view, anggotaList, bisaPecah = false, onPecah } = $props();

  const namaMap = $derived(new Map(anggotaList.map((a) => [a.id, a.nama])));
  const avatarTone = (nama) => (typeof getRuntimeApi("UI").avatarTone === "function" ? getRuntimeApi("UI").avatarTone(nama) : "");

  // Mode Roadmap: tugas terpilih dikelompokkan per tahap. _draftIdx menunjuk posisi asli di daftar draft.
  const terpilihRoadmap = $derived(
    drafts
      .map((d, idx) => ({ ...d, _draftIdx: idx, pic_nama: namaMap.get(d.pic_id) || "Anggota" }))
      .filter((d) => d.checked)
  );
  const modelRoadmap = $derived(
    terpilihRoadmap.length
      ? kelompokkanTahapRoadmap(terpilihRoadmap, { hariIni: proyekShell.hariIni, namaMap })
      : null
  );

  // Mode Peta kerja: tugas terpilih dikelompokkan per anggota, diurutkan menurut tahap lalu deadline.
  const kelompokPeta = $derived.by(() => {
    const perAnggota = new SvelteMap(anggotaList.map((a) => [a.id, { nama: a.nama, items: [] }]));
    drafts.forEach((d, idx) => {
      if (!d.checked) return;
      const bucket = perAnggota.get(d.pic_id) || { nama: "Anggota", items: [] };
      bucket.items.push({ d, idx });
      perAnggota.set(d.pic_id, bucket);
    });
    const hasil = [];
    for (const grup of perAnggota.values()) {
      if (!grup.items.length) continue;
      const items = [...grup.items].sort((a, b) =>
        (Number(a.d.urutan_tahap) || 999) - (Number(b.d.urutan_tahap) || 999) ||
        String(a.d.deadline || "9999").localeCompare(String(b.d.deadline || "9999"))
      );
      const totalBobot = items.reduce((acc, x) => acc + (Number(x.d.bobot) || 0), 0);
      hasil.push({ nama: grup.nama, items, totalBobot });
    }
    return hasil;
  });

  // Mode Edit detail: nilai prasyarat mengikuti ketikan pengguna, bukan hasil parse, agar kursor tidak melompat.
  function prasyaratTampil(d) {
    if (d.prasyarat_raw !== undefined) return d.prasyarat_raw;
    return Array.isArray(d.prasyarat_tahap) ? d.prasyarat_tahap.join(", ") : "";
  }

  function ubahPrasyarat(d, nilai) {
    d.prasyarat_raw = nilai;
    const parsed = parsePrasyaratTeks(nilai);
    if (parsed !== null) d.prasyarat_tahap = parsed;
  }

  // Urutan tahap yang tidak valid (mis. 1.5) dibiarkan, jadi nilai sebelumnya tetap dipakai.
  function ubahUrutan(d, nilai) {
    const n = Number(nilai);
    d.urutan_tahap = nilai.trim() === "" ? null : (Number.isInteger(n) ? n : d.urutan_tahap);
  }
</script>

{#if view === "roadmap"}
  {#if !modelRoadmap}
    <p class="ai-status-note">Belum ada tugas yang dipilih. Beralih ke Edit detail untuk mencentang tugas.</p>
  {:else}
    <div class="rm-wrap">
      <MiniLinimasaDraft model={modelRoadmap} />
      <ol class="rm-timeline is-compact">
        {#each modelRoadmap.stages as st, idx (st.key)}
          <li class="rm-stage" id={"rm-draft-stage-" + st.key}>
            <div class="rm-rail" aria-hidden="true">
              <span class="rm-node-dot is-draft">{st.urutan ? String(st.urutan) : "•"}</span>
              {#if idx < modelRoadmap.stages.length - 1}<span class="rm-node-line"></span>{/if}
            </div>
            <section class="rm-stage-card is-draft">
              <div class="rm-stage-head">
                <div class="rm-stage-title-wrap">
                  {#if st.urutan}<span class="rm-stage-num">Tahap {st.urutan}</span>{/if}
                  <h3>{st.nama}</h3>
                </div>
                <span class="rm-stage-count tnum">{st.tasks.length} tugas · bobot {st.totalBobot}</span>
              </div>
              <div class="rm-stage-meta">
                <span class="rm-stage-date tnum">
                  <Ikon nama="calendar" />{formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}
                </span>
                {#if st.pics?.length}
                  <div class="rm-pic-group">
                    {#each st.pics as p, pi (pi)}
                      <span class="rm-pic-chip">
                        <span class={("avatar avatar-xs " + avatarTone(p.nama)).trim()} aria-hidden="true">{inisial(p.nama || "?")}</span>
                        {p.nama}
                      </span>
                    {/each}
                  </div>
                {/if}
              </div>
              {#if !st.isUnstaged}
                <div class="rm-dep-row">
                  {#if st.prasyarat.length}
                    <span class="rm-dep-chip"><Ikon nama="git-branch" />Setelah Tahap {st.prasyarat.join(" & ")}</span>
                  {:else}
                    <span class="rm-dep-chip is-start">Tahap awal</span>
                  {/if}
                  {#if st.paralelDengan.length}
                    <span class="rm-dep-chip is-parallel"><Ikon nama="layers" />Paralel dgn Tahap {st.paralelDengan.join(", ")}</span>
                  {/if}
                </div>
              {/if}
              <div class="ai-member-tasks">
                {#each st.tasks as d (d._draftIdx)}
                  <AiMapTask {d} picNama={d.pic_nama}
                    onPecah={bisaPecah ? (btn) => onPecah(d._draftIdx, btn) : null} />
                {/each}
              </div>
            </section>
          </li>
        {/each}
      </ol>
    </div>
  {/if}
{:else if view === "peta"}
  {#if !kelompokPeta.length}
    <p class="ai-status-note">Belum ada tugas yang dipilih. Beralih ke Edit detail untuk mencentang tugas.</p>
  {:else}
    <div class="ai-map-grid">
      {#each kelompokPeta as grup, gi (gi)}
        <section class="ai-member-card">
          <div class="ai-member-card-head">
            <strong>{grup.nama}</strong>
            <span>{grup.items.length} tugas · bobot {grup.totalBobot}</span>
          </div>
          <div class="ai-member-tasks">
            {#each grup.items as { d, idx } (idx)}
              <AiMapTask {d} mode="peta" onPecah={bisaPecah ? (btn) => onPecah(idx, btn) : null} />
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {/if}
{:else}
  {#each drafts as d, idx (d._draftIdx ?? idx)}
    <div class={"ai-draft-item" + (d.checked ? "" : " is-unchecked")}>
      <div class="ai-draft-top">
        <input type="checkbox" class="ai-draft-check" aria-label={"Pilih tugas " + (idx + 1)} bind:checked={d.checked} />
        <input type="text" class="input ai-draft-title" maxlength="150" aria-label={"Judul tugas " + (idx + 1)} bind:value={d.judul} />
      </div>
      <div class="ai-draft-stage-row">
        <label class="ai-mini-field">
          <span>Urutan</span>
          <input type="number" class="input" min="1" max="15" inputmode="numeric" placeholder="Tahap #" title="Urutan tahap (1–15)"
            aria-label={"Urutan tahap tugas " + (idx + 1)}
            value={d.urutan_tahap ? String(d.urutan_tahap) : ""}
            oninput={(e) => ubahUrutan(d, e.currentTarget.value)} />
        </label>
        <label class="ai-mini-field">
          <span>Tahap</span>
          <input type="text" class="input" maxlength="60" placeholder="Nama tahap (mis. Riset)" title="Nama tahap roadmap"
            aria-label={"Nama tahap tugas " + (idx + 1)} bind:value={d.tahap} />
        </label>
        <label class="ai-mini-field">
          <span>Prasyarat</span>
          <input type="text" class="input" maxlength="30" placeholder="Prasyarat (mis. 1)" title="Nomor tahap prasyarat, pisahkan koma"
            aria-label={"Prasyarat tahap tugas " + (idx + 1)}
            value={prasyaratTampil(d)}
            oninput={(e) => ubahPrasyarat(d, e.currentTarget.value)} />
        </label>
      </div>
      <textarea class="input ai-draft-desc" rows="3" maxlength="1800" placeholder="Langkah kerja, target selesai, dan saran bukti..."
        aria-label={"Deskripsi tugas " + (idx + 1)} bind:value={d.deskripsi}></textarea>
      <div class="ai-draft-meta-4">
        <label class="ai-mini-field">
          <span>PIC</span>
          <select class="input" aria-label={"PIC tugas " + (idx + 1)} value={String(d.pic_id)}
            onchange={(e) => { d.pic_id = Number(e.currentTarget.value); }}>
            {#each anggotaList as a (a.id)}
              <option value={String(a.id)}>{a.nama}</option>
            {/each}
          </select>
        </label>
        <label class="ai-mini-field">
          <span>Bobot</span>
          <input type="number" class="input" min="1" max="10" inputmode="numeric" aria-label={"Bobot tugas " + (idx + 1)} title="Bobot 1–10"
            bind:value={d.bobot} />
        </label>
        <label class="ai-mini-field">
          <span>Mulai</span>
          <input type="date" class="input" title="Tanggal mulai" aria-label={"Tanggal mulai tugas " + (idx + 1)} bind:value={d.tanggal_mulai} />
        </label>
        <label class="ai-mini-field">
          <span>Deadline</span>
          <input type="date" class="input" title="Deadline" aria-label={"Deadline tugas " + (idx + 1)} bind:value={d.deadline} />
        </label>
      </div>
      {#if bisaPecah}
        <div class="ai-draft-foot-row">
          <button type="button" class="btn btn-quiet btn-sm" onclick={(e) => onPecah(idx, e.currentTarget)}>Pecah lagi (AI)</button>
        </div>
      {/if}
    </div>
  {/each}
{/if}
