import { get, writable } from "svelte/store";

const apis = writable({});

export function registerRuntimeApi(name, api) {
  apis.update((current) => ({ ...current, [name]: api }));
}

export function getOptionalRuntimeApi(name) {
  return get(apis)[name] ?? null;
}

export function getRuntimeApi(name) {
  const api = getOptionalRuntimeApi(name);
  if (!api) throw new Error(`Layanan ${name} belum tersedia.`);
  return api;
}
