process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const express = require("express");
const { Readable } = require("node:stream");
const test = require("node:test");
const progressRouter = require("./progress");

test("screenshot bytes require login and project access and are proxied, not redirected", async (t) => {
  let downloadCount = 0;
  const app = express();
  const router = progressRouter.createRouter({
    requireLogin(req, res, next) {
      if (!req.header("x-user-id")) return res.status(401).json({ error: "Login diperlukan." });
      req.user = { id: Number(req.header("x-user-id")), role: "anggota" };
      next();
    },
    get: async (collection, id) => {
      if (collection === "projects" && id === 1) return { id: 1 };
      if (collection === "tasks" && id === 2) return { id: 2, project_id: 1 };
      if (collection === "progress_logs" && id === 5) {
        return { id: 5, task_id: 2, bukti_file: "progress/private-id", bukti_format: "png" };
      }
      return null;
    },
    getMember: async (projectId, userId) => (projectId === 1 && userId === 7 ? { peran_proyek: "anggota" } : null),
    storage: {
      async download(publicId, format) {
        downloadCount++;
        assert.equal(publicId, "progress/private-id");
        assert.equal(format, "png");
        return { stream: Readable.from([Buffer.from("screenshot bytes")]) };
      },
    },
  });
  app.use("/projects/:projectId/tasks/:taskId/progress", router);
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}/projects/1/tasks/2/progress/5/file`;

  const anonymous = await fetch(url);
  assert.equal(anonymous.status, 401);
  assert.equal(downloadCount, 0);

  const outsider = await fetch(url, { headers: { "x-user-id": "8" } });
  assert.equal(outsider.status, 404);
  assert.equal(downloadCount, 0);

  const member = await fetch(url, { headers: { "x-user-id": "7" } });
  assert.equal(member.status, 200);
  assert.equal(member.headers.get("location"), null);
  assert.equal(member.headers.get("content-type"), "image/png");
  assert.equal(member.headers.get("cache-control"), "private, no-store");
  assert.equal(await member.text(), "screenshot bytes");
  assert.equal(downloadCount, 1);
});
