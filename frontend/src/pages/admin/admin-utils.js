export function buildUsersUrl({ filter, query, cursor = null, pageSize = 50 }) {
  const params = new URLSearchParams();
  params.set("limit", String(pageSize));
  if (filter !== "semua") params.set("role", filter);
  if (query.length >= 2) params.set("q", query);
  if (cursor) params.set("cursor", String(cursor));
  return `/api/admin/users?${params.toString()}`;
}

// Keputusan debounce pencarian admin: 1 karakter cukup difilter lokal dari
// data yang sudah dimuat, kecuali turun dari >= 2 karakter (hasil server
// untuk kata kunci lama harus diganti, mis. menghapus "ab" menjadi "a").
// previousQuery wajib nilai sebelum perubahan, bukan state yang sudah
// diperbarui bind:value sebelum oninput berjalan.
export function shouldReloadSearch(previousQuery, nextQuery) {
  const previous = String(previousQuery || "").trim().toLowerCase();
  const next = String(nextQuery || "").trim().toLowerCase();
  return !(next.length === 1 && previous.length < 2);
}

export function filterLoadedUsers(users, query) {
  if (query.length !== 1) return users;
  const normalized = query.toLowerCase();
  return users.filter((user) =>
    String(user.nama || "").toLowerCase().includes(normalized)
    || String(user.email || "").toLowerCase().includes(normalized)
  );
}

export function appendUniqueUsers(existingUsers, nextUsers) {
  const seenIds = new Set(existingUsers.map((user) => user.id));
  const appended = [];
  for (const user of nextUsers) {
    if (seenIds.has(user.id)) continue;
    seenIds.add(user.id);
    appended.push(user);
  }
  return [...existingUsers, ...appended];
}

export function getTotalScope(counts, filter, loadedCount) {
  if (!counts) return loadedCount;
  if (filter === "semua") return counts.total ?? counts.semua ?? loadedCount;
  return counts[filter] ?? loadedCount;
}

export function validateDosen(data) {
  const errors = {};
  if (!data.nama.trim()) errors.nama = "Nama lengkap wajib diisi.";
  if (!data.email.trim()) errors.email = "Email wajib diisi.";
  else if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) errors.email = "Format email belum benar.";
  if (!data.password) errors.password = "Password awal wajib diisi.";
  else if (data.password.length < 8) errors.password = "Password minimal 8 karakter.";
  return errors;
}

export function buildLeaderTransfers(projects, selections) {
  const transfers = [];
  for (const project of projects) {
    const candidateId = Number(selections[project.id]);
    if (!candidateId) return { transfers: [], missingProject: project };
    transfers.push({ project_id: project.id, new_leader_id: candidateId });
  }
  return { transfers, missingProject: null };
}

export function prepareBlockedChange(user, url, body, info, successMessage) {
  const projects = Array.isArray(info.blocked_projects) ? info.blocked_projects : [];
  return {
    change: {
      user,
      url,
      body,
      projects,
      error: info.error || "Proyek perlu dialihkan sebelum perubahan dilakukan.",
      successMessage,
    },
    selections: Object.fromEntries(
      projects
        .filter((project) => project.candidates?.length)
        .map((project) => [project.id, String(project.candidates[0].id)])
    ),
  };
}
