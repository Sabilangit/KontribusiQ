const express = require("express");
const session = require("express-session");
const { Timestamp } = require("firebase-admin/firestore");

function clone(val) {
  if (val === undefined || val === null || typeof val !== "object") return val;
  if (val instanceof Date) return new Date(val.getTime());
  if (typeof val.toMillis === "function") return Timestamp.fromMillis(val.toMillis());
  if (Array.isArray(val)) return val.map(clone);
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v !== undefined) out[k] = clone(v);
  }
  return out;
}

function matchFilter(doc, [field, op, value]) {
  const actual = doc[field];
  if (op === "==") return actual === value;
  if (op === ">=") return actual !== undefined && actual !== null && actual >= value;
  if (op === "<=") return actual !== undefined && actual !== null && actual <= value;
  if (op === ">") return actual !== undefined && actual !== null && actual > value;
  if (op === "<") return actual !== undefined && actual !== null && actual < value;
  if (op === "in") return Array.isArray(value) && value.includes(actual);
  throw new Error(`Unsupported filter op: ${op}`);
}

function compareValues(a, b) {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) < String(b) ? -1 : 1;
}

function createMockStore(initial = {}) {
  const data = new Map();
  const reads = {};
  for (const [col, entries] of Object.entries(initial)) {
    const m = new Map();
    for (const [k, v] of Object.entries(entries)) m.set(String(k), clone(v));
    data.set(col, m);
  }

  function colMap(name) {
    if (!data.has(name)) data.set(name, new Map());
    return data.get(name);
  }

  function countRead(name, n = 1) {
    reads[name] = (reads[name] || 0) + n;
  }

  let txQueue = Promise.resolve();

  const store = {
    reads,
    _data: data,
    validId(raw) {
      if (typeof raw === "number") return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
      if (typeof raw === "string" && /^[1-9]\d*$/.test(raw.trim())) {
        const n = Number(raw.trim());
        return Number.isSafeInteger(n) && n > 0 ? n : null;
      }
      return null;
    },
    now() {
      return new Date().toISOString().replace("T", " ").slice(0, 19);
    },
    todayDate() {
      return new Date().toISOString().slice(0, 10);
    },
    memberKey(projectId, userId) {
      return `${projectId}_${userId}`;
    },
    ref(name, id) {
      return { name, id: String(id) };
    },
    collection(name) {
      function evalQuery({ filters = [], orders = [], startAfterVal = undefined, limitNum = null, selectFields = null } = {}) {
        let rows = [...colMap(name).values()].filter((d) => filters.every((f) => matchFilter(d, f))).map(clone);
        if (orders.length) {
          rows.sort((a, b) => {
            for (const [field, dir] of orders) {
              const cmp = compareValues(a[field], b[field]);
              if (cmp !== 0) return dir === "desc" ? -cmp : cmp;
            }
            return 0;
          });
        }
        if (startAfterVal !== undefined && orders.length) {
          const [field, dir] = orders[0];
          rows = rows.filter((d) => {
            const cmp = compareValues(d[field], startAfterVal);
            return dir === "desc" ? cmp < 0 : cmp > 0;
          });
        }
        if (limitNum !== null) rows = rows.slice(0, limitNum);
        if (selectFields) {
          rows = rows.map((d) => Object.fromEntries(selectFields.filter((f) => f in d).map((f) => [f, d[f]])));
        }
        return rows;
      }

      function makeQuery(state = { filters: [], orders: [], startAfterVal: undefined, limitNum: null }) {
        return {
          _isQuery: true,
          _eval() {
            countRead(name);
            const rows = evalQuery(state);
            return {
              empty: rows.length === 0,
              size: rows.length,
              docs: rows.map((d) => ({
                id: String(d.id ?? ""),
                exists: true,
                data: () => clone(d),
              })),
            };
          },
          doc(id) {
            return store.ref(name, id);
          },
          where(field, op, value) {
            return makeQuery({ ...state, filters: [...state.filters, [field, op, value]] });
          },
          orderBy(field, dir = "asc") {
            return makeQuery({ ...state, orders: [...state.orders, [field, String(dir).toLowerCase()]] });
          },
          startAfter(val) {
            const raw = val && typeof val === "object" && typeof val.data === "function" ? val.data()[state.orders[0]?.[0]] : val;
            return makeQuery({ ...state, startAfterVal: raw });
          },
          limit(n) {
            return makeQuery({ ...state, limitNum: n });
          },
          select(...fields) {
            return makeQuery({ ...state, selectFields: fields.flat() });
          },
          count() {
            return {
              async get() {
                countRead(name);
                const rows = evalQuery({ ...state, limitNum: null, startAfterVal: undefined });
                return { data: () => ({ count: rows.length }) };
              },
            };
          },
          async get() {
            return this._eval();
          },
        };
      }

      return makeQuery();
    },
    async get(name, id) {
      countRead(name);
      const val = colMap(name).get(String(id));
      return val ? clone(val) : null;
    },
    async getMany(name, ids, { select } = {}) {
      const unique = [...new Set(ids.map(store.validId).filter(Boolean))];
      const out = new Map();
      if (!unique.length) return out;
      countRead(name, unique.length);
      const m = colMap(name);
      for (const id of unique) {
        const val = m.get(String(id));
        if (val) {
          const salinan = clone(val);
          out.set(id, select ? Object.fromEntries(select.filter((f) => f in salinan).map((f) => [f, salinan[f]])) : salinan);
        }
      }
      return out;
    },
    async list(name, filters = [], order = [], { limit, select, startAfter } = {}) {
      countRead(name);
      let rows = [...colMap(name).values()].filter((d) => filters.every((f) => matchFilter(d, f))).map(clone);
      for (const [field, dir] of [...order].reverse()) {
        rows.sort((a, b) => (dir === "desc" ? -1 : 1) * compareValues(a[field], b[field]));
      }
      if (startAfter !== undefined && order.length) {
        const [field, dir] = order[0];
        rows = rows.filter((d) => {
          const cmp = compareValues(d[field], startAfter);
          return dir === "desc" ? cmp < 0 : cmp > 0;
        });
      }
      if (Number.isInteger(limit) && limit > 0) rows = rows.slice(0, limit);
      if (select) {
        rows = rows.map((d) => Object.fromEntries(select.filter((f) => f in d).map((f) => [f, d[f]])));
      }
      return rows;
    },
    async listIn(name, field, values, { select } = {}) {
      const unique = [...new Set(values.filter((v) => v !== undefined && v !== null))];
      if (!unique.length) return [];
      countRead(name);
      const rows = [...colMap(name).values()].filter((d) => unique.includes(d[field])).map(clone);
      if (!select) return rows;
      return rows.map((d) => Object.fromEntries(select.filter((f) => f in d).map((f) => [f, d[f]])));
    },
    async find(name, filters = []) {
      const rows = await store.list(name, filters);
      return rows[0] || null;
    },
    async nextId(name) {
      return store.transaction(async (tx) => {
        const cRef = store.ref("_meta", `counter_${name}`);
        const snap = await tx.get(cRef);
        const id = (snap.exists ? snap.data().value : 0) + 1;
        tx.set(cRef, { value: id });
        return id;
      });
    },
    async create(name, record, id) {
      const newId = id === undefined ? await store.nextId(name) : store.validId(id);
      if (!newId) throw new Error(`ID tidak valid untuk ${name}: ${id}`);
      const value = { ...clone(record), id: newId };
      if (colMap(name).has(String(newId))) throw new Error(`ALREADY_EXISTS: ${name}/${newId}`);
      colMap(name).set(String(newId), clone(value));
      return clone(value);
    },
    async createUnique(name, record, field) {
      const rawUnique = record && record[field];
      if (rawUnique === undefined || rawUnique === null || String(rawUnique).trim() === "") {
        throw new Error(`Nilai field unik "${field}" untuk ${name} wajib diisi.`);
      }
      const uniqueId = Buffer.from(String(rawUnique)).toString("base64url");
      return store.transaction(async (tx) => {
        const uRef = store.ref(`_unique_${name}`, uniqueId);
        const cRef = store.ref("_meta", `counter_${name}`);
        const [uSnap, cSnap] = await Promise.all([tx.get(uRef), tx.get(cRef)]);
        if (uSnap.exists) return null;
        const id = (cSnap.exists ? cSnap.data().value : 0) + 1;
        const value = { ...clone(record), id };
        tx.set(cRef, { value: id });
        tx.create(store.ref(name, id), value);
        tx.create(uRef, { id });
        return clone(value);
      });
    },
    async createMany(records) {
      return store.transaction(async (tx) => {
        const needsAutoId = (r) => r.id === undefined && r.key === undefined;
        const names = [...new Set(records.filter(needsAutoId).map((r) => r.name))];
        const next = new Map();
        for (const name of names) {
          const snap = await tx.get(store.ref("_meta", `counter_${name}`));
          next.set(name, (snap.exists ? snap.data().value : 0) + 1);
        }
        const created = records.map((r) => {
          let id = null;
          if (r.id !== undefined) {
            id = store.validId(r.id);
            if (!id) throw new Error(`Invalid id in createMany(${r.name}): ${r.id}`);
          } else if (r.key === undefined) {
            id = next.get(r.name);
            next.set(r.name, id + 1);
          }
          const docKey = r.key !== undefined ? String(r.key).trim() : String(id);
          if (!docKey) throw new Error(`Invalid key in createMany(${r.name})`);
          const value = r.idField === false || id === null ? clone(r.data) : { ...clone(r.data), id };
          return { ...r, id, docKey, value };
        });
        for (const name of names) {
          tx.set(store.ref("_meta", `counter_${name}`), { value: next.get(name) - 1 });
        }
        for (const r of created) {
          tx.create(store.ref(r.name, r.docKey), r.value);
        }
        return created.map((r) => clone(r.value));
      });
    },
    async createIfMissing(name, key, record) {
      return store.transaction(async (tx) => {
        const r = store.ref(name, key);
        const snap = await tx.get(r);
        if (snap.exists) return false;
        tx.create(r, clone(record));
        return true;
      });
    },
    async update(name, id, patch) {
      const m = colMap(name);
      const existing = m.get(String(id));
      if (!existing) throw new Error(`NOT_FOUND: ${name}/${id}`);
      const next = { ...existing, ...clone(patch) };
      m.set(String(id), next);
      return clone(next);
    },
    async put(name, key, record) {
      colMap(name).set(String(key), clone(record));
      return clone(record);
    },
    async remove(name, id) {
      colMap(name).delete(String(id));
    },
    async getMember(projectId, userId) {
      return store.get("project_members", store.memberKey(projectId, userId));
    },
    async transaction(callback) {
      const run = txQueue.then(async () => {
        const writes = [];
        let wrote = false;
        const tx = {
          async get(r) {
            if (wrote) throw new Error("Firestore transaction requires all reads before writes");
            if (r && r._isQuery) return r._eval();
            countRead(r.name);
            const val = colMap(r.name).get(String(r.id));
            return { exists: Boolean(val), data: () => (val ? clone(val) : undefined) };
          },
          set(r, val) {
            wrote = true;
            writes.push(() => colMap(r.name).set(String(r.id), clone(val)));
          },
          create(r, val) {
            wrote = true;
            writes.push(() => {
              if (colMap(r.name).has(String(r.id))) throw new Error(`ALREADY_EXISTS: ${r.name}/${r.id}`);
              colMap(r.name).set(String(r.id), clone(val));
            });
          },
          update(r, patch) {
            wrote = true;
            writes.push(() => {
              const cur = colMap(r.name).get(String(r.id));
              if (!cur) throw new Error(`NOT_FOUND: ${r.name}/${r.id}`);
              colMap(r.name).set(String(r.id), { ...cur, ...clone(patch) });
            });
          },
          delete(r) {
            wrote = true;
            writes.push(() => colMap(r.name).delete(String(r.id)));
          },
        };
        const result = await callback(tx);
        for (const fn of writes) fn();
        return result;
      });
      txQueue = run.catch(() => {});
      return run;
    },
  };
  return store;
}

function createMemoryApp(configure) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));
  app.use((req, res, next) => {
    if (req.body === undefined || req.body === null) req.body = {};
    next();
  });
  app.use(
    session({
      secret: "test-session-secret-0123456789abcdef0123456789",
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: "lax", path: "/" },
    })
  );
  configure(app);
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Bad JSON" });
    res.status(500).json({ error: err.message });
  });
  return app;
}

async function listen(t, app) {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

function createAgent(baseUrl) {
  let cookie = "";
  return async function req(path, { method = "GET", body, headers = {} } = {}) {
    const h = { ...headers };
    if (!("origin" in h)) h.origin = baseUrl;
    else if (h.origin === null || h.origin === undefined) delete h.origin;
    if (cookie) h.cookie = cookie;
    let payload = body;
    if (body && typeof body === "object" && !(body instanceof FormData) && !Buffer.isBuffer(body)) {
      h["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers: h, body: payload, redirect: "manual" });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    return res;
  };
}

module.exports = { createMockStore, createMemoryApp, listen, createAgent };
