const session = require("express-session");
const { firestore: defaultDatabase } = require("./firebase");
const { Timestamp } = require("firebase-admin/firestore");

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 8;
const DEFAULT_CACHE_TTL_MS = 0;
// Batas atas cache sesi: SESSION_CACHE_TTL_MS yang kelewat besar (salah
// konfigurasi) tidak boleh memperpanjang jeda revokasi logout lintas-instance
// tanpa batas.
const MAX_CACHE_TTL_MS = 15000;
const MAX_CACHE_ENTRIES = 500;

function isExpired(data, nowMs = Date.now()) {
  if (!data || !data.expiresAt || typeof data.expiresAt.toMillis !== "function") return true;
  return data.expiresAt.toMillis() <= nowMs;
}

function isNotFoundError(error) {
  if (!error) return false;
  return error.code === 5 || error.code === "not-found" || error.code === "NOT_FOUND";
}

function invokeCallback(callback, ...args) {
  if (typeof callback === "function") {
    process.nextTick(() => callback(...args));
  }
}

function validSessionId(id) {
  return typeof id === "string" && id.trim() !== "" && !id.includes("/");
}

function cloneSession(value) {
  return value ? JSON.parse(JSON.stringify(value)) : value;
}

class FirestoreSessionStore extends session.Store {
  constructor(database = defaultDatabase, { cacheTtlMs = DEFAULT_CACHE_TTL_MS } = {}) {
    super();
    this.database = database;
    this.sessions = database.collection("_sessions");
    this.cacheTtlMs = Math.min(MAX_CACHE_TTL_MS, Math.max(0, Number(cacheTtlMs) || 0));
    this.cache = new Map();
  }

  _cacheSet(id, sessionValue, expiresAtMs) {
    if (this.cacheTtlMs <= 0) return;
    if (this.cache.size >= MAX_CACHE_ENTRIES && !this.cache.has(id)) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(id, {
      session: cloneSession(sessionValue),
      expiresAtMs,
      cachedUntil: Date.now() + this.cacheTtlMs,
    });
  }

  _cacheGet(id) {
    if (this.cacheTtlMs <= 0) return null;
    const entry = this.cache.get(id);
    if (!entry) return null;
    const nowMs = Date.now();
    if (nowMs >= entry.cachedUntil || (entry.expiresAtMs && nowMs >= entry.expiresAtMs)) {
      this.cache.delete(id);
      return null;
    }
    return cloneSession(entry.session);
  }

  get(id, callback) {
    if (!validSessionId(id)) return invokeCallback(callback, null, null);
    const cached = this._cacheGet(id);
    if (cached) {
      return invokeCallback(callback, null, cached);
    }
    const docRef = this.sessions.doc(id);
    docRef
      .get()
      .then(async (snapshot) => {
        if (!snapshot.exists) return null;
        const data = snapshot.data();
        if (!isExpired(data)) {
          const expiresAtMs = data.expiresAt.toMillis();
          this._cacheSet(id, data.session, expiresAtMs);
          return data.session;
        }
        this.cache.delete(id);
        return this.database.runTransaction(async (tx) => {
          const fresh = await tx.get(docRef);
          if (!fresh.exists) return null;
          const freshData = fresh.data();
          if (isExpired(freshData)) {
            tx.delete(docRef);
            return null;
          }
          return freshData.session;
        });
      })
      .then(
        (result) => invokeCallback(callback, null, result),
        (error) => invokeCallback(callback, error)
      );
  }

  _computeExpires(value) {
    const cookie = value && value.cookie;
    const origMs = cookie && Number(cookie.originalMaxAge);
    const fallbackMs = Number.isFinite(origMs) && origMs > 0 ? origMs : DEFAULT_SESSION_TTL_MS;
    const rawExpires = cookie && cookie.expires ? new Date(cookie.expires) : new Date(Date.now() + fallbackMs);
    return Number.isNaN(rawExpires.getTime()) ? new Date(Date.now() + fallbackMs) : rawExpires;
  }

  set(id, value, callback) {
    if (!validSessionId(id)) return invokeCallback(callback, new Error("Session ID tidak valid."));
    const expires = this._computeExpires(value);
    const serialized = cloneSession(value);
    this.sessions
      .doc(id)
      .set({
        userId: value && value.userId ? value.userId : null,
        session: serialized,
        expiresAt: Timestamp.fromDate(expires),
      })
      .then(
        () => {
          this._cacheSet(id, serialized, expires.getTime());
          invokeCallback(callback, null);
        },
        (error) => invokeCallback(callback, error)
      );
  }

  destroy(id, callback) {
    if (!validSessionId(id)) return invokeCallback(callback, null);
    this.cache.delete(id);
    this.sessions
      .doc(id)
      .delete()
      .then(
        () => invokeCallback(callback, null),
        (error) => invokeCallback(callback, error)
      );
  }

  touch(id, value, callback) {
    if (!validSessionId(id)) return invokeCallback(callback, null);
    const expires = this._computeExpires(value);
    const serialized = cloneSession(value);
    this.sessions
      .doc(id)
      .update({
        expiresAt: Timestamp.fromDate(expires),
      })
      .then(
        () => {
          this._cacheSet(id, serialized, expires.getTime());
          invokeCallback(callback, null);
        },
        (error) => {
          if (isNotFoundError(error)) {
            this.cache.delete(id);
            return invokeCallback(callback, null);
          }
          invokeCallback(callback, error);
        }
      );
  }
}

module.exports = FirestoreSessionStore;
module.exports.MAX_CACHE_TTL_MS = MAX_CACHE_TTL_MS;
