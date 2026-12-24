// Writes test records. Use a dedicated seeded QA instance only.
if (
  process.env.SHOPEASE_DISPOSABLE_QA !== "yes" ||
  !process.env.DEV_ADMIN_EMAIL ||
  !process.env.DEV_ADMIN_PASSWORD
) {
  throw Error("See README for the isolated QA setup");
}
const { request } = require("playwright-core"),
  assert = require("node:assert/strict"),
  { randomUUID } = require("crypto");
const root = "http://localhost:8091/api/";
const contexts = [];
async function actor(admin = false) {
  const c = await request.newContext({ baseURL: root });
  contexts.push(c);
  let s = await (await c.get("session")).json();
  const email = admin
      ? process.env.DEV_ADMIN_EMAIL
      : randomUUID() + "@example.invalid",
    password = admin ? process.env.DEV_ADMIN_PASSWORD : randomUUID();
  const headers = { "X-CSRF-TOKEN": s.token };
  if (!admin)
    assert.equal(
      (
        await c.post("register", {
          headers,
          data: { email, password, name: "O'Brien <sample> & Co" },
        })
      ).status(),
      201,
    );
  assert.equal(
    (
      await c.post("login", { headers, form: { username: email, password } })
    ).status(),
    204,
  );
  s = await (await c.get("session")).json();
  const send = (method, path, data = {}, more = {}) =>
    c.fetch(path, {
      method,
      data,
      headers: { "X-CSRF-TOKEN": s.token, ...more },
    });
  return {
    c,
    send,
    id: s.user.id,
    get: async (path) => (await c.get(path)).json(),
  };
}
async function run() {
  const admin = await actor(true),
    a = await actor(),
    b = await actor();
  const cat = (await admin.get("admin")).catalog.categories[0].id;
  const name = randomUUID();
  assert.equal(
    (
      await admin.send("POST", "admin/products", {
        name,
        categoryId: cat,
        price: 123.45,
        mrp: 160,
        stock: 1,
        active: true,
        images: ["img/2.svg"],
        description: "Last unit",
      })
    ).status(),
    200,
  );
  const product = async () =>
    (await admin.get("catalog")).products.find((p) => p.name === name);
  const pid = (await product()).id;
  for (const u of [a, b]) {
    assert.equal(
      (await u.send("POST", "addresses", { address: "Test address" })).status(),
      200,
    );
    u.dest = (await u.get("account")).addresses[0].id;
    assert.equal(
      (await u.send("PUT", "cart/" + pid, { qty: 1 })).status(),
      200,
    );
  }
  const place = (u, k) =>
    u.send(
      "POST",
      "checkout/" + u.dest,
      { online: false, total: 0 },
      { "Idempotency-Key": k },
    );
  const keys = [randomUUID(), randomUUID()];
  const attempts = await Promise.all([place(a, keys[0]), place(b, keys[1])]);
  const status = attempts.map((r) => r.status());
  console.log("concurrent stock=1", status);
  assert.deepEqual([...status].sort(), [200, 400]);
  const i = status.indexOf(200),
    win = [a, b][i],
    lose = [a, b][1 - i];
  const id = (await attempts[i].json()).id;
  assert.equal((await product()).stock, 0);
  assert.equal((await lose.get("account")).orders.length, 0);
  assert.equal((await lose.get("account")).cart.length, 1);
  assert.equal((await win.get("account")).orders[0].total, 123.45);
  assert.equal((await (await place(win, keys[i])).json()).id, id);
  assert.equal((await win.get("account")).orders.length, 1);
  assert.equal(
    (await lose.send("POST", "orders/" + id + "/cancel")).status(),
    404,
  );
  assert.equal(
    (await win.send("POST", "orders/" + id + "/cancel")).status(),
    200,
  );
  assert.equal(
    (await win.send("POST", "orders/" + id + "/cancel")).status(),
    400,
  );
  assert.equal((await product()).stock, 1);
  console.log("replay, ownership, server price, cancellation, stock PASS");
  assert.equal(
    (
      await admin.send("PUT", "admin/customers/" + lose.id, { enabled: false })
    ).status(),
    200,
  );
  assert.equal((await lose.c.get("account")).status(), 401);
  assert.equal(
    (
      await admin.send("PUT", "admin/customers/" + lose.id, { enabled: true })
    ).status(),
    200,
  );
  assert.equal((await lose.c.get("account")).status(), 401);
  console.log("disabled and re-enabled user session denied");
}
run()
  .catch((e) => {
    console.log(
      e.name,
      e.stack
        .split("\n")
        .filter((l) => l.includes("last-unit.cjs:"))
        .slice(-2),
    );
    process.exitCode = 1;
  })
  .finally(() => Promise.all(contexts.map((c) => c.dispose())));
