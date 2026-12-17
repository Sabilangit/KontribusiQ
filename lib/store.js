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

// Opsi query: limit/startAfter untuk pagination di Firestore (bukan potong di
// memori), select untuk proyeksi field (dokumen besar seperti users tidak
// ikut membawa password_hash/avatar ke jalur baca admin/laporan).
async function list(name, filters = [], order = [], { limit, select, startAfter } = {}) {
  let query = collection(name);
  for (const [field, operator, value] of filters) {
    query = query.where(field, operator, value);
  }
  for (const [field, direction] of order) {
    query = query.orderBy(field, direction);
  }
  if (startAfter !== undefined) query = query.startAfter(startAfter);
  if (Array.isArray(select) && select.length) query = query.select(...select);
  if (Number.isInteger(limit) && limit > 0) query = query.limit(limit);
  const result = await query.get();
  return result.docs.map((doc) => doc.data());
}

async function find(name, filters = []) {
  let query = collection(name);
  for (const [field, operator, value] of filters) {
    query = query.where(field, operator, value);
  }
  const result = await query.limit(1).get();
  return result.docs.length ? result.docs[0].data() : null;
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

function validKey(raw) {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str || str === "." || str === ".." || str.includes("/")) return null;
  if (Buffer.byteLength(str, "utf8") > 1500) return null;
  return str;
}

async function create(name, data, id) {
  const newId = id === undefined ? await nextId(name) : validId(id);
  if (!newId) throw new Error(`ID tidak valid untuk ${name}: ${id}`);
  const value = { ...data, id: newId };
  await collection(name).doc(String(newId)).create(value);
  return value;
}

async function createUnique(name, data, field) {
  const rawUnique = data && data[field];
  if (rawUnique === undefined || rawUnique === null || String(rawUnique).trim() === "") {
    throw new Error(`Nilai field unik "${field}" untuk ${name} wajib diisi.`);
  }
  const uniqueId = Buffer.from(String(rawUnique)).toString("base64url");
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
  if (!Array.isArray(records) || !records.length) return [];
  const needsAutoId = (record) => record.id === undefined && record.key === undefined;
  const uniqueCounterCount = new Set(records.filter(needsAutoId).map((record) => record.name)).size;
  if (records.length + uniqueCounterCount > 500) {
    throw new Error("createMany melebihi batas maksimal 500 operasi transaksi Firestore.");
  }
  return db.runTransaction(async (transaction) => {
    const names = [...new Set(records.filter(needsAutoId).map((record) => record.name))];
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
      let id = null;
      if (record.id !== undefined) {
        id = validId(record.id);
        if (!id) throw new Error(`ID tidak valid pada createMany(${record.name}): ${record.id}`);
      } else if (record.key === undefined) {
        id = next.get(record.name);
        next.set(record.name, id + 1);
      }

      const docKey = record.key !== undefined ? validKey(record.key) : String(id);
      if (!docKey) throw new Error(`Key dokumen tidak valid pada createMany(${record.name}).`);

      const value = record.idField === false || id === null ? record.data : { ...record.data, id };
      return { ...record, id, docKey, value };
    });

    for (const [name, counter] of counters) {
      transaction.set(counter.ref, { value: next.get(name) - 1 });
    }
    for (const record of created) {
      transaction.create(collection(record.name).doc(record.docKey), record.value);
    }
    return created.map(({ value }) => value);
  });
}

async function set(name, id, data) {
  const numericId = validId(id);
  if (!numericId) throw new Error(`ID tidak valid untuk set(${name}): ${id}`);
  const value = { ...data, id: numericId };
  await collection(name).doc(String(numericId)).set(value);
  return value;
}

async function put(name, key, data) {
  const docKey = validKey(key);
  if (!docKey) throw new Error(`Key tidak valid untuk put(${name}).`);
  await collection(name).doc(docKey).set(data);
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
  const docKey = validKey(id);
  if (!docKey) throw new Error(`Key tidak valid untuk update(${name}).`);
  await collection(name).doc(docKey).update(data);
  return get(name, docKey);
}

function validId(raw) {
  if (typeof raw === "number") return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  if (typeof raw === "string" && /^[1-9]\d*$/.test(raw.trim())) {
    const n = Number(raw.trim());
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return null;
}

async function getMany(name, ids, { select } = {}) {
  const unique = [...new Set(ids.map(validId).filter(Boolean))];
  const map = new Map();
  if (!unique.length) return map;
  for (let offset = 0; offset < unique.length; offset += 100) {
    const refs = unique.slice(offset, offset + 100).map((id) => ref(name, id));
    const snapshots =
      Array.isArray(select) && select.length
        ? await db.getAll(...refs, { fieldMask: select })
        : await db.getAll(...refs);
    for (const snap of snapshots) {
      if (snap.exists) {
        const data = snap.data();
        map.set(data.id !== undefined ? data.id : Number(snap.id), data);
      }
    }
  }
  return map;
}

async function listIn(name, field, values, { select } = {}) {
  const unique = [...new Set(values.filter((v) => v !== undefined && v !== null))];
  if (!unique.length) return [];
  const chunks = [];
  for (let offset = 0; offset < unique.length; offset += 30) {
    chunks.push(unique.slice(offset, offset + 30));
  }
  const results = await Promise.all(
    chunks.map((chunk) => {
      let query = collection(name).where(field, "in", chunk);
      if (Array.isArray(select) && select.length) query = query.select(...select);
      return query.get();
    })
  );
  return results.flatMap((snap) => snap.docs.map((doc) => doc.data()));
}

async function remove(name, id) {
  const docKey = validKey(id);
  if (!docKey) throw new Error(`Key tidak valid untuk remove(${name}).`);
  await collection(name).doc(docKey).delete();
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

let warnedInvalidTz = false;
function formatDateInTz(dateObj, tz = process.env.APP_TIMEZONE || "UTC") {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dateObj);
  } catch {
    if (!warnedInvalidTz) {
      warnedInvalidTz = true;
      console.warn(`APP_TIMEZONE tidak valid ("${tz}"); menggunakan UTC.`);
    }
    return dateObj.toISOString().slice(0, 10);
  }
}

function todayDate(tz = process.env.APP_TIMEZONE || "UTC") {
  return formatDateInTz(new Date(), tz);
}

function dateInTimezone(utcTimestamp, tz = process.env.APP_TIMEZONE || "UTC") {
  if (!utcTimestamp) return null;
  const raw = String(utcTimestamp).trim();
  if (!raw) return null;
  const hasTzOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const iso = (raw.includes("T") ? raw : raw.replace(" ", "T")) + (hasTzOffset ? "" : "Z");
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return raw.slice(0, 10);
  return formatDateInTz(new Date(ms), tz);
}

module.exports = {
  db, collection, get, getMany, list, listIn, find, nextId, create, createUnique, createMany, set, put, createIfMissing, update, remove,
  transaction, ref, now, todayDate, dateInTimezone, validId,
  memberKey, getMember,
};
