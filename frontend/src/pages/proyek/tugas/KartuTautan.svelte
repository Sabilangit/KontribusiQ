<script>
  import { analisisTautanBukti } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";

  let { rawUrl, serverMeta = null } = $props();

  const aktif = $derived(Boolean(rawUrl) && /^https?:\/\//i.test(rawUrl));
  const meta = $derived(aktif ? analisisTautanBukti(rawUrl, serverMeta) : null);
  const label = $derived((meta && meta.label) || "Tautan Bukti");
  const judul = $derived((meta && meta.title) || rawUrl);
  const provider = $derived((meta && meta.provider) || "web");
  const ikon = $derived(
    provider === "github" || provider === "gitlab"
      ? "git-branch"
      : provider === "figma" || provider === "canva"
        ? "layers"
        : "file-text"
  );
</script>

{#if aktif}
  <a class={"proof-link-card is-" + provider} href={rawUrl} target="_blank" rel="noopener noreferrer">
    <span class="proof-link-icon" aria-hidden="true"><Ikon nama={ikon} /></span>
    <span class="proof-link-body">
      <span class="proof-link-meta">
        <span class="proof-link-provider">{label}</span>
        {#if meta?.host}<span class="proof-link-host">{meta.host}</span>{/if}
      </span>
      <strong class="proof-link-title">{judul}</strong>
    </span>
    <Ikon nama="arrow-right" />
  </a>
{/if}
