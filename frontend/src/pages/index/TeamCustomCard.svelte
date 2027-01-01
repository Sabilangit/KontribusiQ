<script>
  import { tick } from "svelte";
  import { fade } from "svelte/transition";
  import { attachLanyard } from "./lanyard.js";
  import { CUSTOM_ROLES, initialsFromName, exportCustomCardPng } from "./team-card-export.js";

  let {
    phase = "closed",
    moving = true,
    reduce = false,
    onclose,
    onprint,
    onedit,
    oncue,
  } = $props();

  const strapLine = "M50 100 C50 76 50 42 50 14 V-500";
  let nameInput = $state("");
  let selectedRoleId = $state("lead");
  let flipped = $state(false);
  let exporting = $state(false);
  let exportDone = $state(false);
  let inputEl = $state();
  let customLanyard;

  const role = $derived(CUSTOM_ROLES.find((r) => r.id === selectedRoleId) ?? CUSTOM_ROLES[0]);
  const cleanName = $derived(nameInput.trim());
  const initials = $derived(initialsFromName(cleanName || "KQ"));
  const demoHref = $derived(
    `demo?nama=${encodeURIComponent(cleanName || "Anggota Tim")}&peran=${encodeURIComponent(role.id)}`,
  );
  const printDate = $derived(
    new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date()),
  );

  function bindCustomLanyard(node) {
    customLanyard = attachLanyard(
      node,
      () => flipCard(),
      null,
      (cue, rate) => oncue?.(cue, rate),
    );
    $effect(() => customLanyard?.enable(moving && phase === "ready"));
    return {
      destroy() {
        customLanyard?.destroy();
        customLanyard = undefined;
      },
    };
  }

  function flipCard() {
    flipped = !flipped;
    oncue?.("flip");
    customLanyard?.nudge(flipped ? -1 : 1, 3);
  }

  function submitPrint(event) {
    event.preventDefault();
    if (!cleanName) return;
    flipped = false;
    exportDone = false;
    onprint?.({ name: cleanName, roleId: role.id });
  }

  async function downloadPng() {
    if (exporting) return;
    exporting = true;
    exportDone = false;
    try {
      await exportCustomCardPng({ name: cleanName, roleId: role.id });
      exportDone = true;
      oncue?.("lock");
    } finally {
      exporting = false;
    }
  }

  function onKeydown(event) {
    if (event.key === "Escape" && phase !== "closed") {
      event.preventDefault();
      onclose?.();
    }
  }

  $effect(() => {
    if (phase === "form") {
      tick().then(() => inputEl?.focus({ preventScroll: true }));
    }
    if (phase === "ready") {
      flipped = false;
      const timer = setTimeout(() => {
        if (moving) customLanyard?.nudge(.65, 3);
      }, 120);
      return () => clearTimeout(timer);
    }
  });
</script>

<svelte:window onkeydown={onKeydown} />

{#if phase === "form"}
  <div class="press-maker-backdrop" transition:fade|global={{ duration: moving ? 180 : 0 }} role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose?.(); }}>
    <div class="press-maker-sheet" role="dialog" aria-modal="true" aria-labelledby="custom-pass-title">
      <form class="press-maker-form" onsubmit={submitPrint}>
        <div class="press-maker-head">
          <div>
            <span class="press-maker-kicker">Edisi #05 · Cetak Malam</span>
            <h3 id="custom-pass-title">Cetak Kartu KontribusiQ Kamu</h3>
          </div>
          <button type="button" class="press-maker-close" aria-label="Tutup formulir cetak" onclick={() => onclose?.()}>×</button>
        </div>

        <label class="press-maker-field" for="custom-pass-name">
          <span>Nama di kartu</span>
          <input
            id="custom-pass-name"
            bind:this={inputEl}
            bind:value={nameInput}
            type="text"
            maxlength="28"
            autocomplete="name"
            placeholder="Mis. Alya Rahma"
            required
          />
        </label>

        <fieldset class="press-maker-roles">
          <legend>Pilih peran di proyek kelompok</legend>
          <div class="press-maker-role-grid">
            {#each CUSTOM_ROLES as item (item.id)}
              <button
                type="button"
                class="press-role-chip"
                data-role={item.id}
                aria-pressed={selectedRoleId === item.id}
                onclick={() => { selectedRoleId = item.id; }}
              >
                <span class="press-role-swatch" aria-hidden="true"></span>
                <span>{item.short}</span>
              </button>
            {/each}
          </div>
        </fieldset>

        <div class="press-maker-actions">
          <button type="submit" class="press-maker-submit" disabled={!cleanName}>
            Mulai cetak #05
          </button>
          <button type="button" class="press-maker-cancel" onclick={() => onclose?.()}>Batal</button>
        </div>
      </form>
    </div>
  </div>
{:else if phase === "ready"}
  <div class="press-result-overlay" transition:fade|global={{ duration: moving ? 180 : 0 }} role="dialog" aria-modal="true" aria-labelledby="custom-pass-ready-title">
    <div class="press-result-stage">
      <button
        type="button"
        class="team-rig custom-pass-rig"
        data-role={role.id}
        class:is-flipped={flipped}
        aria-label={flipped ? `Lihat bagian depan kartu ${cleanName}` : `Balik kartu ${cleanName}`}
        use:bindCustomLanyard
      >
        <svg class="team-ribbon" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <linearGradient id="tali-tamu-weave" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0.6" y2="1.2" spreadMethod="repeat">
              <stop stop-color="#1946bf" />
              <stop offset=".48" stop-color="#306aff" />
              <stop offset="1" stop-color="#1845bc" />
            </linearGradient>
          </defs>
          <path d={strapLine} stroke="#163b92" stroke-width="12" fill="none" />
          <path d={strapLine} stroke="#a9c8ff" stroke-width="10" stroke-dasharray="1.3 1" fill="none" />
          <path id="tali-tamu" d={strapLine} stroke="url(#tali-tamu-weave)" stroke-width="9" fill="none" />
          <text dy="2.4"><textPath href="#tali-tamu" startOffset="9">KontribusiQ　 KontribusiQ　 KontribusiQ</textPath></text>
        </svg>
        <span class="team-swing" aria-hidden="true">
          <span class="team-clasp"></span>
          <span class="team-tilt">
            <span class="team-flip">
              <span class="team-pass">
                <span class="team-print custom-pass-print">
                  <span class="team-slot"></span>
                  <img class="team-mark" src="/logo.svg" alt="" width="28" height="28" draggable="false" />
                  <span class="team-number">05</span>
                  <svg class="custom-pass-motif" viewBox="0 0 200 200" fill="none" aria-hidden="true">
                    {#if role.id === "lead"}
                      <path d="M24 20v160M68 20v160M112 20v160M156 20v160M20 44h160M20 92h160M20 140h160" stroke="currentColor" stroke-width="1.2" opacity=".32" />
                      <path d="M46 136A58 58 0 1 1 154 114" stroke="currentColor" stroke-width="2.4" opacity=".4" />
                    {:else if role.id === "eng"}
                      <path d="M18 68h44l14 14M182 142h-46l-14-14M44 86l-18 18 18 18M156 86l18 18-18 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".38" />
                      <circle cx="76" cy="82" r="3.5" fill="currentColor" opacity=".45" />
                      <circle cx="122" cy="128" r="3.5" fill="currentColor" opacity=".45" />
                    {:else if role.id === "visual"}
                      <circle cx="100" cy="106" r="42" stroke="currentColor" stroke-width="1.5" opacity=".34" />
                      <circle cx="100" cy="106" r="68" stroke="currentColor" stroke-width="1.5" opacity=".26" />
                      <path d="M16 148C64 62 136 156 184 68" stroke="currentColor" stroke-width="2.2" opacity=".38" />
                    {:else}
                      <path d="M22 144Q100 44 178 130" stroke="currentColor" stroke-width="2.2" stroke-dasharray="6 6" opacity=".42" />
                      <circle cx="22" cy="144" r="5" stroke="currentColor" stroke-width="2" opacity=".45" />
                      <circle cx="100" cy="96" r="7" stroke="currentColor" stroke-width="2" opacity=".45" />
                      <circle cx="178" cy="130" r="5" stroke="currentColor" stroke-width="2" opacity=".45" />
                    {/if}
                  </svg>
                  <span class="team-face custom-pass-monogram">{initials}</span>
                  <span class="custom-pass-edition">CETAK MALAM · #05</span>
                </span>
                <span class="team-seal">
                  <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
                    {#if role.id === "lead"}
                      <path d="M7 27V6c6-5 11 5 19 0v13c-8 5-13-5-19 0" />
                    {:else if role.id === "eng"}
                      <path d="m10 9-7 7 7 7m12-14 7 7-7 7M19 5 13 27" />
                    {:else if role.id === "visual"}
                      <path d="m5 5 16 4 3 11-4 4-11-3L5 5l9 9m5 11 6-6 3 3-6 6z" />
                      <circle cx="16" cy="16" r="2.4" />
                    {:else}
                      <path d="m6 5 21 10-9 3-3 9zM19 6l1-3m4 6 3-2M6 20l-3 1" />
                    {/if}
                  </svg>
                </span>
                <span class="team-caption">
                  <span class="team-credit">{cleanName}</span>
                  <span class="team-credit-role">{role.label}</span>
                </span>
              </span>

              <span class="team-pass team-back custom-pass-back">
                <span class="team-slot"></span>
                <span class="custom-back-kicker">KONTRIBUSIQ · PASS #05</span>
                <span class="custom-back-name">{cleanName}</span>
                <span class="custom-back-motto">{role.motto}</span>
                <span class="custom-back-split">
                  <span><b>40%</b>Tugas</span>
                  <span><b>20%</b>Waktu</span>
                  <span><b>40%</b>Rekan</span>
                </span>
                <span class="custom-back-foot">Dicetak {printDate}</span>
              </span>
            </span>
          </span>
        </span>
      </button>

      <div class="press-result-copy">
        <span class="press-maker-kicker">Kartu #05 siap dipakai</span>
        <h3 id="custom-pass-ready-title">Halo, {cleanName}.</h3>
        <p>{reduce ? "Kartu edisi Cetak Malam kamu sudah siap disimpan atau dicoba langsung di Demo." : "Tarik atau klik kartu di kiri untuk mengayun dan membaliknya."}</p>
        <div class="press-result-actions">
          <button type="button" class="press-maker-submit" onclick={downloadPng} disabled={exporting}>
            {exporting ? "Menyiapkan PNG..." : exportDone ? "PNG tersimpan ✓" : "Unduh kartu (PNG)"}
          </button>
          <a class="press-result-demo" href={demoHref}>Coba di Demo →</a>
        </div>
        <div class="press-result-secondary">
          <button type="button" class="team-action" onclick={flipCard}>{flipped ? "Lihat depan" : "Balik kartu"}</button>
          <button type="button" class="team-action" onclick={() => onedit?.()}>Cetak ulang</button>
          <button type="button" class="team-action" onclick={() => onclose?.()}>Kembali ke mesin</button>
        </div>
      </div>
    </div>
  </div>
{/if}
