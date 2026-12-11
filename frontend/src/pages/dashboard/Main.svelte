<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import AdminDashboard from "./AdminDashboard.svelte";
  import LecturerDashboard from "./LecturerDashboard.svelte";
  import StudentDashboard from "./StudentDashboard.svelte";

  let dashboardView = $state("loading");
  let dashboardUser = $state(null);
  let loadError = $state("");

  onMount(() => {
    let active = true;

    void (async () => {
      try {
        const user = await getRuntimeApi("Topbar").pasang({ aktif: "dashboard" });
        if (!active) return;
        getOptionalRuntimeApi("Tour")?.otomatis?.(user);
        dashboardUser = user;
        dashboardView = user.role === "admin" ? "admin" : user.role === "dosen" ? "lecturer" : "student";
      } catch (error) {
        if (active) {
          loadError = `Dashboard gagal dimuat: ${error.message || "Terjadi kesalahan."}`;
          dashboardView = "error";
        }
      }
    })();

    return () => { active = false; };
  });
</script>

{#if dashboardView === "loading"}
  <div role="status">Memuat dashboard…</div>
{:else if dashboardView === "error"}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle" /></svg>
    <p>{loadError}</p>
    <a class="btn btn-secondary btn-sm" href="/dashboard.html">Coba lagi</a>
  </div>
{:else if dashboardView === "admin"}
  <AdminDashboard />
{:else if dashboardView === "lecturer"}
  <LecturerDashboard />
{:else}
  <StudentDashboard user={dashboardUser} />
{/if}
