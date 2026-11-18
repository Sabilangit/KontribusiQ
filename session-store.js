const session = require("express-session");
const { firestore: database } = require("./firebase");
const { Timestamp } = require("firebase-admin/firestore");

const sessions = database.collection("_sessions");

class FirestoreSessionStore extends session.Store {
  get(id, callback) {
    sessions
      .doc(id)
      .get()
      .then(async (snapshot) => {
        if (!snapshot.exists) return callback(null, null);
        const data = snapshot.data();
        if (data.expiresAt && data.expiresAt.toMillis() <= Date.now()) {
          await snapshot.ref.delete();
          return callback(null, null);
        }
        callback(null, data.session);
      })
      .catch(callback);
  }

  set(id, value, callback) {
    const expires = value.cookie && value.cookie.expires ? new Date(value.cookie.expires) : null;
    sessions
      .doc(id)
      .set({
        session: JSON.parse(JSON.stringify(value)),
        expiresAt: expires ? Timestamp.fromDate(expires) : null,
      })
      .then(() => callback && callback(null))
      .catch((error) => callback && callback(error));
  }

  destroy(id, callback) {
    sessions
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
