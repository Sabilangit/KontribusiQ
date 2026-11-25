const session = require("express-session");
const { firestore: defaultDatabase } = require("./firebase");
const { Timestamp } = require("firebase-admin/firestore");

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 8;

function isExpired(data, nowMs = Date.now()) {
  return Boolean(data && data.expiresAt && typeof data.expiresAt.toMillis === "function" && data.expiresAt.toMillis() <= nowMs);
}

function validSessionId(id) {
  return typeof id === "string" && id.trim() !== "" && !id.includes("/");
}

class FirestoreSessionStore extends session.Store {
  constructor(database = defaultDatabase) {
    super();
    this.database = database;
    this.sessions = database.collection("_sessions");
  }

  get(id, callback) {
    if (!validSessionId(id)) return callback(null, null);
    const docRef = this.sessions.doc(id);
    docRef
      .get()
      .then(async (snapshot) => {
        if (!snapshot.exists) return callback(null, null);
        const data = snapshot.data();
        if (!isExpired(data)) {
          return callback(null, data.session);
        }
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
    this.sessions
      .doc(id)
      .set({
        userId: value && value.userId ? value.userId : null,
        session: JSON.parse(JSON.stringify(value)),
        expiresAt: Timestamp.fromDate(expires),
      })
      .then(() => callback && callback(null))
      .catch((error) => callback && callback(error));
  }

  destroy(id, callback) {
    if (!validSessionId(id)) return callback && callback(null);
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
