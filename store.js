const { firestore } = require("./firebase");

const db = firestore;
const meta = db.collection("_meta");

function collection(name) {
  return db.collection(name);
}

function snapshotValue(snapshot) {
  return snapshot.exists ? snapshot.data() : null;
}

async function get(name, id) {
  return snapshotValue(await collection(name).doc(String(id)).get());
}

async function list(name, filters = [], order = []) {
  let query = collection(name);
  for (const [field, operator, value] of filters) {
    query = query.where(field, operator, value);
  }
  for (const [field, direction] of order) {
    query = query.orderBy(field, direction);
  }
  const result = await query.get();
  return result.docs.map((doc) => doc.data());
}

async function find(name, filters = []) {
  const result = await list(name, filters);
  return result[0] || null;
}

async function nextId(name) {
  const ref = meta.doc(`counter_${name}`);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const id = (snapshot.exists ? snapshot.data().value : 0) + 1;
    transaction.set(ref, { value: id });
    return id;
  });
}

async function create(name, data, id) {
  const newId = id === undefined ? await nextId(name) : Number(id);
  const value = { ...data, id: newId };
  await collection(name).doc(String(newId)).create(value);
  return value;
}

async function createUnique(name, data, field) {
  const uniqueId = Buffer.from(String(data[field])).toString("base64url");
  const uniqueRef = collection(`_unique_${name}`).doc(uniqueId);
  const counterRef = meta.doc(`counter_${name}`);
  return db.runTransaction(async (transaction) => {
    const [uniqueSnapshot, counterSnapshot] = await Promise.all([
      transaction.get(uniqueRef),
      transaction.get(counterRef),
    ]);
    if (uniqueSnapshot.exists) return null;
    const id = (counterSnapshot.exists ? counterSnapshot.data().value : 0) + 1;
    const value = { ...data, id };
    transaction.set(counterRef, { value: id });
    transaction.create(collection(name).doc(String(id)), value);
    transaction.create(uniqueRef, { id });
    return value;
  });
}

async function createMany(records) {
  return db.runTransaction(async (transaction) => {
    const names = [...new Set(records.filter((record) => record.id === undefined).map((record) => record.name))];
    const counters = new Map();
    for (const name of names) {
      const counterRef = meta.doc(`counter_${name}`);
      counters.set(name, { ref: counterRef, snapshot: await transaction.get(counterRef) });
    }

    const next = new Map();
    for (const [name, counter] of counters) {
      next.set(name, (counter.snapshot.exists ? counter.snapshot.data().value : 0) + 1);
    }

    const created = records.map((record) => {
      const id = record.id === undefined ? next.get(record.name) : Number(record.id);
      if (record.id === undefined) next.set(record.name, id + 1);
      return { ...record, id, value: record.idField === false ? record.data : { ...record.data, id } };
    });

    for (const [name, counter] of counters) {
      transaction.set(counter.ref, { value: next.get(name) - 1 });
    }
    for (const record of created) {
      transaction.set(
        collection(record.name).doc(String(record.key === undefined ? record.id : record.key)),
        record.value
      );
    }
    return created.map(({ value }) => value);
  });
}

async function set(name, id, data) {
  const value = { ...data, id: Number(id) };
  await collection(name).doc(String(id)).set(value);
  return value;
}

async function put(name, key, data) {
  await collection(name).doc(String(key)).set(data);
  return data;
}

async function createIfMissing(name, key, data) {
  const document = collection(name).doc(String(key));
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(document);
    if (snapshot.exists) return false;
    transaction.create(document, data);
    return true;
  });
}

async function update(name, id, data) {
  await collection(name).doc(String(id)).set(data, { merge: true });
  return get(name, id);
}

async function remove(name, id) {
  await collection(name).doc(String(id)).delete();
}

function memberKey(projectId, userId) {
  return `${projectId}_${userId}`;
}

async function getMember(projectId, userId) {
  return snapshotValue(
    await collection("project_members").doc(memberKey(projectId, userId)).get()
  );
}

async function transaction(callback) {
  return db.runTransaction(callback);
}

function ref(name, id) {
  return collection(name).doc(String(id));
}

function now() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

module.exports = {
  db, collection, get, list, find, nextId, create, createUnique, createMany, set, put, createIfMissing, update, remove,
  transaction, ref, now,
  memberKey, getMember,
};
