const test = require("node:test");
const assert = require("node:assert/strict");
const { createMailer } = require("./mailer");

test("mailer returns unconfigured when neither SMTP nor HTTP email API is set", async () => {
  const mailer = createMailer({ env: {} });
  assert.equal(mailer.isEmailConfigured(), false);
  const res = await mailer.sendEmail({
    to: "user@kampus.ac.id",
    subject: "Tes",
    text: "Halo",
    html: "<p>Halo</p>",
  });
  assert.deepEqual(res, { sent: false, reason: "unconfigured" });
});

test("mailer sends via Gmail SMTP defaults and strips spaces from App Password", async () => {
  let transportOpts = null;
  let sentPayload = null;
  const mailer = createMailer({
    env: {
      SMTP_USER: "kontribusiq.app@gmail.com",
      SMTP_PASS: "abcd efgh ijkl mnop",
    },
    createTransportImpl(opts) {
      transportOpts = opts;
      return {
        async sendMail(payload) {
          sentPayload = payload;
        },
      };
    },
  });

  assert.equal(mailer.isEmailConfigured(), true);
  const res = await mailer.sendEmail({
    to: "mhs@kampus.ac.id",
    subject: "Reset Password",
    text: "Link reset",
    html: "<p>Link reset</p>",
  });

  assert.deepEqual(res, { sent: true, provider: "smtp" });
  assert.equal(transportOpts.host, "smtp.gmail.com");
  assert.equal(transportOpts.port, 465);
  assert.equal(transportOpts.secure, true);
  assert.deepEqual(transportOpts.auth, {
    user: "kontribusiq.app@gmail.com",
    pass: "abcdefghijklmnop",
  });
  assert.equal(sentPayload.from, "KontribusiQ <kontribusiq.app@gmail.com>");
  assert.equal(sentPayload.to, "mhs@kampus.ac.id");
});

test("mailer falls back to HTTP email API when EMAIL_API_URL and EMAIL_API_KEY are set", async () => {
  let calledUrl = null;
  let calledInit = null;
  const mailer = createMailer({
    env: {
      EMAIL_API_URL: "https://api.resend.com/emails",
      EMAIL_API_KEY: "re_test_123",
      EMAIL_FROM: "KontribusiQ <noreply@kontribusiq.id>",
    },
    async fetchImpl(url, init) {
      calledUrl = url;
      calledInit = init;
      return { ok: true, status: 200 };
    },
  });

  assert.equal(mailer.isEmailConfigured(), true);
  const res = await mailer.sendEmail({
    to: "dosen@kampus.ac.id",
    subject: "Verifikasi",
    text: "Halo",
    html: "<p>Halo</p>",
  });

  assert.deepEqual(res, { sent: true, provider: "http" });
  assert.equal(calledUrl, "https://api.resend.com/emails");
  assert.equal(calledInit.headers.Authorization, "Bearer re_test_123");
  const parsed = JSON.parse(calledInit.body);
  assert.equal(parsed.from, "KontribusiQ <noreply@kontribusiq.id>");
  assert.equal(parsed.to, "dosen@kampus.ac.id");
});
