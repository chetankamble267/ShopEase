// Writes test records. Use a dedicated seeded QA instance only.
if (
  process.env.SHOPEASE_DISPOSABLE_QA !== "yes" ||
  !process.env.DEV_ADMIN_EMAIL ||
  !process.env.DEV_ADMIN_PASSWORD
) {
  throw Error("See README for the isolated QA setup");
}
const { chromium } = require("playwright-core"),
  assert = require("assert");
const url = "http://localhost:5500/",
  log = console.log;
const temp = {
  email: process.env.DEV_ADMIN_EMAIL,
  password: process.env.DEV_ADMIN_PASSWORD,
};
async function test(browser) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  p.setDefaultTimeout(5500);
  await p.addInitScript(() => (window.SHOP_API = "http://localhost:8091/api/"));
  p.on("pageerror", (err) => log("ERROR", err.name));
  p.on("console", (m) => {
    if (m.type() === "error") log("console", m.type());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) log("HTTP", r.status(), new URL(r.url()).pathname);
  });
  let prompt = "Demo address, Pune 411001";
  p.on("dialog", (d) => d.accept(d.type() === "prompt" ? prompt : undefined));
  const idle = async () => {
    await p.waitForFunction(
      () =>
        typeof busy !== "undefined" &&
        !busy &&
        !document.querySelector(".skeleton"),
    );
    await p.waitForTimeout(120);
  };
  const go = async (hash) => {
    await p.evaluate((h) => (location.hash = h), hash);
    await idle();
  };
  const click = async (s) => {
    await p.locator(s).first().click();
    await idle();
  };
  const fill = async (f, data) => {
    for (const [k, v] of Object.entries(data))
      await p.fill(`#${f} [name=${k}]`, String(v));
    await click(`#${f} button:not([type=button])`);
  };

  const audit = async (label) => {
    await p.evaluate(() =>
      Promise.all([...document.images].map((i) => i.decode().catch(() => {}))),
    );
    const issues = await p.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      [...document.images].filter(
        (i) => !i.naturalWidth || i.src.endsWith("unavailable.svg"),
      ).length,
      [...document.links].some((l) => l.getAttribute("href") === "undefined"),
    ]);
    assert(!issues.some(Boolean), label + issues);
  };
  const widths = async (name, save = true) => {
    for (const width of [360, 390, 768, 1024, 1440, 1920]) {
      await p.setViewportSize({ width, height: 940 });
      await audit(name + width);
    }
    await p.setViewportSize({ width: 1440, height: 950 });
  };
  await p.goto(url);
  await idle();

  log("home", await p.locator("h1").allTextContents());
  await widths("home");
  await click('[data-act=slide][data-id="1"]');
  await click('[data-act=slide][data-id="1"]');
  await go("browse");
  await widths("catalog");
  await p.selectOption("[name=cat]", { label: "Audio" });
  await idle();
  log("filtered", await p.locator("#number").innerText());
  await fill("search", { q: "daypack" });
  log("search", await p.locator("#number").innerText());
  await go("item/11");
  await widths("product");
  await click('[data-act=photo][data-id="1"]');
  await click(".zoom");
  await p.keyboard.press("Escape");
  await go("register");
  await widths("register");
  await go("");
  const checkImages = await p.evaluate(async () => {
    let count = 0;
    for (const product of products) {
      for (const src of product.images) {
        const i = new Image();
        i.src = media(src);
        await i.decode();
        count++;
      }
    }
    return count;
  });
  log("decoded", checkImages);
  assert(checkImages >= 60);
  const routes = await p.evaluate(() =>
    Array.from(
      new Set(
        [...document.querySelectorAll('a[href^="#"]')]
          .map((a) => a.hash)
          .filter((x) => x && x !== "#content"),
      ),
    ),
  );
  for (const h of routes) {
    await go(h);
    assert(
      await p
        .locator("main")
        .innerText()
        .then((t) => t.length > 0),
    );
  }
  log("links", routes.length);
  await go("");
  await widths("home");
  await p.setViewportSize({ width: 360, height: 870 });
  assert(
    await p.evaluate(() =>
      Array.from(document.querySelectorAll("#departments a")).every(
        (a, i, l) =>
          !i ||
          a.getBoundingClientRect().left >=
            l[i - 1].getBoundingClientRect().right,
      ),
    ),
  );
  await go("browse");
  await click("section [data-act=drawer]");
  await p.fill("[name=min]", "900");
  await p.check("[name=stock]");
  await click("#filters aside button:not([type])");
  log("price/stock results", await p.locator("#number").innerText());
  await p.selectOption("[name=sort]", { label: "Highest price" });
  await click('[data-act=page][data-id="2"]');

  await go("browse//%");
  assert(await p.locator(".empty").count());
  await go("browse//" + encodeURIComponent("Sample <b> & text"));
  assert.equal(await p.locator("h1 b").count(), 0);
  await go("browse");
  await click("section [data-act=drawer]");
  await click("[data-act=reset]");
  await go("register");
  const email = "shop-" + Date.now() + "@example.invalid",
    password = require("crypto").randomUUID();
  const buyer = email;
  await p.setViewportSize({ width: 1440, height: 950 });
  await go("register");
  await fill("register", { name: "Demo shopper", email, password });
  const old = (await p.context().cookies()).find(
    (c) => c.name === "JSESSIONID",
  );
  await fill("login", { email, password });
  const fresh = (await p.context().cookies()).find(
    (c) => c.name === "JSESSIONID",
  );
  assert(old && fresh && fresh.httpOnly && old.value !== fresh.value);
  log("Session rotation OK");
  assert(await p.evaluate(() => user.role === "CUSTOMER"));
  log("login OK");
  await go("item/11");
  await click("[data-act=wish]");
  await go("wish");
  await widths("wishlist");
  await click("[data-act=move]");
  await go("cart");
  await click("[data-act=add]");
  await widths("bag");
  log(
    "quantity",
    await p.evaluate(() => cart[0].qty),
    "subtotal",
    await p.evaluate(() => summary.total),
  );
  await click("[data-act=minus]");
  await click("[data-act=save]");
  await go("wish");
  await click("[data-act=move]");
  await go("profile");
  await widths("profile", false);
  await fill("profile", { name: "Demo buyer" });
  await go("addresses");
  await click("[data-act=newAddress]");
  prompt = "Sample Street, Pune 411001";
  await click("[data-act=editAddress]");
  await widths("addresses", false);
  await go("checkout");
  await widths("checkout");
  await click("#checkout .coral");
  assert(await p.evaluate(() => orders[0].status === "CONFIRMED"));
  await widths("confirmation", false);
  await p.emulateMedia({ media: "print" });
  await audit("invoice");
  assert((await p.pdf({ format: "A4" })).length > 0);
  await p.emulateMedia({ media: "screen" });
  await go("orders");
  await widths("history", false);
  await click("a.line");
  await click("[data-act=cancel]");
  assert(await p.evaluate(() => orders[0].status === "CANCELLED"));
  log("invoice history cancellation OK");
  await go("item/11");
  await click("[data-act=buy]");
  await click("#checkout .coral");
  assert(await p.evaluate(() => orders[0].status === "CONFIRMED"));
  assert.equal(
    await p.evaluate(
      async () =>
        (await fetch(window.SHOP_API + "admin", { credentials: "include" }))
          .status,
    ),
    403,
  );

  await go("cart");
  assert(await p.locator(".empty").count());
  await go("password");
  await fill("password", { old: password, password: password + "a" });
  await click("header summary");
  await click("header [data-act=logout]");
  await p.waitForSelector('header a[href="#login"]');
  await go("login");
  await fill("login", { email, password: password + "a" });
  assert(await p.evaluate(() => user.role === "CUSTOMER"));
  log("password change OK");
  await go("item/12");
  await click('[data-act=qty][data-id="1"]');
  await click("[data-act=add]");
  await go("cart");
  await click("[data-act=remove]");
  await go("addresses");
  await click("[data-act=removeAddress]");
  await p.goto(url + "admin.html");
  await p.waitForSelector("#banner");
  await click("header summary");
  await click("header [data-act=logout]");
  await p.waitForSelector('header a[href="#login"]');
  await p.goto(url + "admin.html");
  await idle();
  await fill("login", temp);
  assert(await p.evaluate(() => user.role === "ADMIN"));
  const name = "QA-" + Date.now();
  await go("categories");
  await fill("category", { name });
  let cid = await p.evaluate(
    (n) => categories.find((c) => c.name === n).id,
    name,
  );
  await p.fill("#lookup", name);
  prompt = name + " new";
  await click('[data-act=rename][data-id="' + cid + '"]');
  assert(
    await p.evaluate(
      ([id, v]) => categories.some((c) => c.id === id && c.name === v),
      [cid, prompt],
    ),
  );
  await go("edit");
  await p.selectOption("[name=categoryId]", String(cid));
  await fill("product", {
    name,
    description: "Catalog check",
    price: 100,
    mrp: 150,
    stock: 7,
    images: "img/1.svg,img/2.svg",
  });
  const pid = await p.evaluate(
    (n) => products.find((t) => t.name === n).id,
    name,
  );
  await go("edit/" + pid);
  await p.uncheck("[name=active]");
  await fill("product", { stock: 2, images: "img/3.svg" });
  assert(
    await p.evaluate(
      (id) =>
        !product(id).active &&
        product(id).stock === 2 &&
        product(id).images[0] === "img/3.svg",
      pid,
    ),
  );
  await p.fill("#lookup", name);
  await click('[data-act=deleteProduct][data-id="' + pid + '"]');
  await go("categories");
  await p.fill("#lookup", name);
  await click('[data-act=drop][data-id="' + cid + '"]');
  assert(
    await p.evaluate(
      ([id, cid]) => !product(id) && !categories.some((c) => c.id === cid),
      [pid, cid],
    ),
  );
  log("catalog CRUD OK");
  await go("customers");
  const uid = await p.evaluate(
    (email) => customers.find((c) => c.email === email).id,
    buyer,
  );
  for (const enabled of [false, true]) {
    await p.fill("#lookup", buyer);
    await click('[data-act=toggle][data-id="' + uid + '"]');
    assert.equal(
      await p.evaluate(
        (id) => !!customers.find((c) => c.id === id).enabled,
        uid,
      ),
      enabled,
    );
  }
  await go("customer/" + uid);
  const oid = await p.evaluate(
    (email) =>
      orders.find((o) => o.email === email && o.status === "CONFIRMED").id,
    buyer,
  );
  await click('[href="#order/' + oid + '"]');
  for (const stage of ["PROCESSING", "SHIPPED", "DELIVERED"]) {
    await click("[data-act=advance]");
    assert.equal(
      await p.evaluate((id) => orders.find((o) => o.id === id).status, oid),
      stage,
    );
  }
  assert(
    await p.evaluate(
      (id) => orders.find((o) => o.id === id).state === "PAID",
      oid,
    ),
  );
  log("management/fulfilment OK");
  for (const view of [
    "products",
    "edit/1",
    "customers",
    "categories",
    "payments",
    "orders",
    "dashboard",
  ]) {
    await go(view);
    await widths(view, false);
  }
  await go("products");
  await click('[data-act=adminpage][data-id="2"]');
  await p.selectOption("#state", "Low stock");
  await go("orders");
  for (const status of [
    "PENDING",
    "CONFIRMED",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
    "CANCELLED",
  ]) {
    await p.selectOption("#state", status);
    assert(
      await p.evaluate(
        (status) =>
          document.querySelectorAll("tbody a").length ===
          Math.min(8, orders.filter((o) => o.status === status).length),
        status,
      ),
    );
  }
  await go("dashboard");
  await click("[data-act=collapse]");
  await click("[data-act=collapse]");
  assert.equal(await p.locator(".metrics article").count(), 6);
  assert(
    await p.evaluate(
      () =>
        document.querySelector(".metrics h3").textContent ===
        money(
          orders
            .filter((o) => o.state === "PAID")
            .reduce((s, o) => s + o.total, 0),
        ),
    ),
  );
  log("admin pagination, statuses and revenue passed");
  await p.evaluate(() => (document.querySelector("#notice").hidden = true));
  await widths("dashboard");
  await click("summary");
  await click("[data-act=logout]");
  await p.waitForSelector("#login");
  await p.goto(url + "index.html#login");
  await idle();
  await click("[data-act=reveal]");
  assert.equal(
    await p.locator("input[name=password]").getAttribute("type"),
    "text",
  );
  await click("[data-act=reveal]");
  await p.route(
    "**/api/catalog",
    async (r) => {
      await p.waitForTimeout(1200);
      await r.fulfill({
        status: 503,
        body: "{}",
        headers: {
          "access-control-allow-origin": url.slice(0, -1),
          "access-control-allow-credentials": "true",
        },
      });
    },
    { times: 1 },
  );
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForSelector(".skeleton");
  await p.waitForSelector("[data-act=retry]");
  await click("[data-act=retry]");
  await p.waitForSelector("#login");
  log("logout, password visibility, loading, simulated 503 and recovery OK");
}
chromium.launch({ channel: "chrome", headless: true }).then(async (b) => {
  try {
    await test(b);
  } catch (e) {
    console.log(
      "FAILED",
      e.name,
      e.stack
        .split("\n")
        .filter((l) => l.includes("browser.cjs:"))
        .at(-1),
    );
    process.exitCode = 1;
  } finally {
    await b.close();
  }
});
