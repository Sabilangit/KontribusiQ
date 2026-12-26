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
    let tourStarted = false;
    let tourFallbackTimer = null;

    function jalankanTour(user) {
      if (!active || tourStarted) return;
      tourStarted = true;
      clearTimeout(tourFallbackTimer);
      getOptionalRuntimeApi("Tour")?.otomatis?.(user);
    }

    let onDashSiap = null;

    void (async () => {
      try {
        const user = await getRuntimeApi("Topbar").pasang({ aktif: "dashboard" });
        if (!active) return;
        dashboardUser = user;
        dashboardView = user.role === "admin" ? "admin" : user.role === "dosen" ? "lecturer" : "student";
        if (dashboardView === "student") {
          onDashSiap = () => setTimeout(() => jalankanTour(user), 180);
          window.addEventListener("kontribusiq:dash-siap", onDashSiap, { once: true });
          tourFallbackTimer = setTimeout(() => jalankanTour(user), 1400);
        } else {
          tourFallbackTimer = setTimeout(() => jalankanTour(user), 400);
        }
      } catch (error) {
        if (active) {
          loadError = `Dashboard gagal dimuat: ${error.message || "Terjadi kesalahan."}`;
          dashboardView = "error";
        }
      }
    })();

    return () => {
      active = false;
      clearTimeout(tourFallbackTimer);
      if (onDashSiap) window.removeEventListener("kontribusiq:dash-siap", onDashSiap);
    };
  });
</script>

{#if dashboardView === "loading"}
  <div role="status">Memuat dashboard…</div>
{:else if dashboardView === "error"}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle" /></svg>
    <p>{loadError}</p>
    <a class="btn btn-secondary btn-sm" href="/dashboard">Coba lagi</a>
  </div>
{:else if dashboardView === "admin"}
  <AdminDashboard />
{:else if dashboardView === "lecturer"}
  <LecturerDashboard />
{:else}
  <StudentDashboard user={dashboardUser} />
{/if}
