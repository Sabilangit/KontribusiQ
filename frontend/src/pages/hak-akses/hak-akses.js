(async () => {
  const u = await Topbar.pasang({ aktif: "hak-akses", konteks: ["Administrasi", "Hak Akses"] });
  if (u.role !== "admin") location.href = "/dashboard.html";
})();
