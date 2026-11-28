const session = require("express-session");
const { firestore: defaultDatabase } = require("./firebase");
const { Timestamp } = require("firebase-admin/firestore");

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 8;
const DEFAULT_CACHE_TTL_MS = 30 * 1000;
const MAX_CACHE_ENTRIES = 500;

function isExpired(data, nowMs = Date.now()) {
  return Boolean(data && data.expiresAt && typeof data.expiresAt.toMillis === "function" && data.expiresAt.toMillis() <= nowMs);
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
    this.cacheTtlMs = Math.max(0, Number(cacheTtlMs) || 0);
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
    if (!validSessionId(id)) return callback(null, null);
    const cached = this._cacheGet(id);
    if (cached) {
      return process.nextTick(() => callback(null, cached));
    }
    const docRef = this.sessions.doc(id);
    docRef
      .get()
      .then(async (snapshot) => {
        if (!snapshot.exists) return callback(null, null);
        const data = snapshot.data();
        if (!isExpired(data)) {
          const expiresAtMs =
            data && data.expiresAt && typeof data.expiresAt.toMillis === "function"
              ? data.expiresAt.toMillis()
              : Date.now() + DEFAULT_SESSION_TTL_MS;
          this._cacheSet(id, data.session, expiresAtMs);
          return callback(null, data.session);
        }
        this.cache.delete(id);
        const refreshed = await this.database.runTransaction(async (tx) => {
          const fresh = await tx.get(docRef);
          if (!fresh.exists) return null;
          const freshData = fresh.data();
          if (isExpired(freshData)) {
            tx.delete(docRef);
            return null;
          }
          return freshData.session;
        });
        callback(null, refreshed);
      })
      .catch(callback);
  }

  set(id, value, callback) {
    if (!validSessionId(id)) return callback && callback(new Error("Session ID tidak valid."));
    const cookie = value && value.cookie;
    const origMs = cookie && Number(cookie.originalMaxAge);
    const fallbackMs = Number.isFinite(origMs) && origMs > 0 ? origMs : DEFAULT_SESSION_TTL_MS;
    const rawExpires = cookie && cookie.expires ? new Date(cookie.expires) : new Date(Date.now() + fallbackMs);
    const expires = Number.isNaN(rawExpires.getTime()) ? new Date(Date.now() + fallbackMs) : rawExpires;
    const serialized = cloneSession(value);
    this.sessions
      .doc(id)
      .set({
        userId: value && value.userId ? value.userId : null,
        session: serialized,
        expiresAt: Timestamp.fromDate(expires),
      })
      .then(() => {
        this._cacheSet(id, serialized, expires.getTime());
        if (callback) callback(null);
      })
      .catch((error) => callback && callback(error));
  }

  destroy(id, callback) {
    if (!validSessionId(id)) return callback && callback(null);
    this.cache.delete(id);
    this.sessions
      .doc(id)
      .delete()
      .then(() => callback && callback(null))
      .catch((error) => callback && callback(error));
  }

  touch(id, value, callback) {
    this.set(id, value, callback);
  }
}

module.exports = FirestoreSessionStore;
