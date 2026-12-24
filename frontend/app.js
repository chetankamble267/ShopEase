const $ = (s) => document.querySelector(s),
  main = $("main"),
  admin = location.pathname.endsWith("admin.html");
const e = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (n) =>
  Number(n).toLocaleString("en-IN", { style: "currency", currency: "INR" });
let user = {},
  token,
  products = [],
  categories = [],
  orders = [],
  customers = [],
  cart = [],
  wishlist = [],
  addresses = [],
  key,
  popular = [],
  timer,
  busy = false;
const product = (id) => products.find((p) => p.id == id),
  liked = (id) => wishlist.some((i) => i.product_id == id);
function toast(msg) {
  let n = $("#notice");
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (n.hidden = true), 4500);
}
async function api(path, body, method = body ? "POST" : "GET", request) {
  const form = body instanceof URLSearchParams;
  const r = await fetch(
    (window.SHOP_API || "http://localhost:8080/api/") + path,
    {
      method,
      credentials: "include",
      headers: {
        ...(token ? { "X-CSRF-TOKEN": token } : {}),
        ...(request ? { "Idempotency-Key": request } : {}),
        ...(!form && body ? { "Content-Type": "application/json" } : {}),
      },
      body: form ? body : JSON.stringify(body),
    },
  );
  const data = await r.json().catch(() => null);
  if (r.status === 401 && path !== "login") {
    location.reload();
    throw Error("Session expired. Sign in again.");
  }
  if (!r.ok)
    throw Error(
      data?.message ||
        (r.status === 401
          ? "Check login details or sign in again"
          : r.status === 403
            ? "Access denied. Refresh and try again."
            : "Request failed. Check your connection."),
    );
  return data;
}
async function load(session) {
  ({ token, user } = session ?? (await api("session")));
  if (admin && user.role !== "ADMIN") {
    customers = orders = products = categories = [];
    if (user.id) {
      location.replace("index.html");
      return false;
    }
    return true;
  }
  let catalog;
  if (admin) ({ catalog, customers, orders } = await api("admin"));
  else {
    const [store, accountData] = await Promise.all([
      api("catalog"),
      user.id ? api("account") : {},
    ]);
    catalog = store;
    ({
      cart = [],
      orders = [],
      wishlist = [],
      addresses = [],
      summary = {},
    } = accountData);
  }
  ({ products, categories, key, popular } = catalog);
  return true;
}

let summary = {},
  slide = 0,
  selected = 0,
  quantity = 1,
  lastQuery = "";
const route = () => location.hash.slice(1).split("/");
const icon = (name) => `<i class="bi bi-${name}" aria-hidden="true"></i>`;
const btn = (act, label, id = "", style = "", title = "") =>
  `<button type="button" class="${style}" data-act="${act}" data-id="${e(id)}" ${title ? `aria-label="${e(title)}" title="${e(title)}"` : ""}>${label}</button>`;
const ib = (act, name, title, id = "", style = "ghost") =>
  btn(act, icon(name), id, style, title);
const brand = `<a href="#" class="brand">${icon("bag-check-fill")}Shop<span>Ease</span></a>`;
const cat = (p) => categories.find((c) => c.id === p?.categoryId)?.name || "";
const link = (to, label, style = "") =>
  `<a href="#${to}" class="${style}">${label}</a>`;
const catLinks = () =>
  categories.map((c) => link("browse/" + c.id, e(c.name))).join("");
const media = (url) => String(url || "");
const img = (url, alt = "Product") =>
  `<img src="${e(media(url) || "media/unavailable.svg")}" alt="${e(alt)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='media/unavailable.svg'">`;
const empty = (msg) =>
  `<div class="panel empty">${icon("bag")}<h3>${msg}</h3>${link("browse", "Explore products", "cta")}</div>`;
const tag = (v, style = "") =>
  `<span class="tag ${style || (["PAID", "DELIVERED", "Active", "Published", "CONFIRMED"].includes(v) ? "green" : ["FAILED", "CANCELLED", "Disabled"].includes(v) ? "red" : "")}">${e(v).replaceAll("_", " ")}</span>`;
const date = (v) =>
  new Date(
    typeof v === "number" ? v : String(v).replace(" ", "T"),
  ).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const options = (id) =>
  categories
    .map(
      (c) =>
        `<option value="${c.id}" ${c.id == id ? "selected" : ""}>${e(c.name)}</option>`,
    )
    .join("");
function nav() {
  const account = user.id
    ? `<details><summary>${icon("person-circle")} ${e(user.name.split(" ")[0])}</summary><div class="menu">${admin ? "" : link("profile", "My account") + link("orders", "My orders")}${btn("logout", "Sign out", "", "lite")}</div></details>`
    : link("login", icon("person") + " Sign in");
  $("header").innerHTML =
    `<div class="container bar">${brand}${admin ? '<strong>Admin</strong><a href="index.html">Storefront ↗</a>' : `<form id="search"><input name="q" type="search" aria-label="Search products" placeholder="Search products, categories and more" value="${e(lastQuery)}"><button aria-label="Search">${icon("search")}</button></form>`}${account}${
      admin
        ? ""
        : [
            ["wish", "heart", "Wishlist", wishlist.length],
            ["cart", "bag", "Bag", cart.reduce((n, v) => n + v.qty, 0)],
          ]
            .map(([to, i, label, n]) =>
              link(
                to,
                `${icon(i)}<span>${label}</span><b aria-label="${n} ${label}">${n}</b>`,
                "count",
              ),
            )
            .join("")
    }</div>`;
  $("#strip").innerHTML = admin
    ? ""
    : `<a href="#deals">${icon("tag")} Explore current deals &nbsp; →</a>`;
  $("#departments").innerHTML = admin
    ? ""
    : `<div class="container">${link("browse", icon("grid") + " All products")}${catLinks()}${link("deals", "Deals", "sale")}</div>`;
  $("footer").innerHTML = admin
    ? ""
    : `<div class="container foot"><section>${brand}<p>Everyday essentials for work, home and the road.</p></section><section><b>Shop</b>${catLinks()}</section><section><b>My ShopEase</b>${link("profile", "Account")}${link("orders", "Orders")}${link("wish", "Wishlist")}${link("cart", "Shopping bag")}</section><section><b>Store information</b><p>Prices in INR · India<br>Demo catalog with AI-generated product views.</p><a href="admin.html">Admin sign in ↗</a></section></div>`;
}
const off = (p) => Math.round((1 - p.price / p.mrp) * 100);
const price = (p) =>
  `<div class="price"><strong>${money(p.price)}</strong> ${p.mrp > p.price ? `<del>${money(p.mrp)}</del> <em>${off(p)}% off</em>` : ""}</div>`;
const heart = (p) =>
  ib(
    "wish",
    liked(p.id) ? "heart-fill" : "heart",
    liked(p.id) ? "Remove from wishlist" : "Save to wishlist",
    p.id,
    "heart",
  );
function cards(list, move = false) {
  return list.length
    ? `<div class="tiles">${list
        .map(
          (
            p,
          ) => `<article><a href="#item/${p.id}"><div class="picture">${img(p.images[0], p.name)}</div><small>${e(cat(p))}</small><h3>${e(p.name)}</h3>${price(p)}</a>${heart(p)}
 <div class="bar"><small>${p.stock ? `${p.stock} in stock` : "Sold out"}</small>${p.stock ? btn(move ? "move" : "add", icon("bag-plus") + (move ? " Move to bag" : " Add"), p.id, "lite") : ""}</div></article>`,
        )
        .join("")}</div>`
    : empty("No matches found");
}
const promos = [
  [
    "sound",
    "Audio",
    "Find your sound.",
    "Over-ear headphones in five distinct colours.",
  ],
  [
    "carry",
    "Bags",
    "Ready to roam.",
    "Daypacks for your next change of scene.",
  ],
  [
    "time",
    "Watches",
    "Make time yours.",
    "Explore the field watch collection.",
  ],
];
function banner() {
  const [src, name, title, caption] = promos[slide],
    id = categories.find((c) => c.name === name)?.id;
  return `<section class="hero ${src}"><div class="hero-art">${img("media/" + src + ".svg", name)}</div><section><small>THE ${name.toUpperCase()} EDIT &nbsp; / &nbsp; 0${slide + 1}</small><h1>${title}</h1><p>${caption}</p>${link("browse/" + (id || ""), "Shop " + (id ? name : "all") + " " + icon("arrow-right"), "cta")}
 <div class="controls">${ib("slide", "arrow-left", "Previous banner", -1)}${promos.map((_, i) => ib("jump", slide === i ? "circle-fill" : "circle", "Banner " + (i + 1), i, "dot")).join("")}${ib("slide", "arrow-right", "Next banner", 1)}</div></section></section>`;
}
const deals = () =>
  products.filter((p) => p.price < p.mrp).sort((a, b) => off(b) - off(a));
const sellers = () => popular.map((x) => product(x.product_id)).filter(Boolean);
const newest = () => [...products].sort((a, b) => b.id - a.id);
const heading = (title, to = "browse") =>
  `<div class="bar section">${`<h2>${title}</h2>`}${link(to, "View all " + icon("arrow-right"))}</div>`;
function home() {
  const groups = categories.map((c, i) => {
    const all = products.filter((p) => p.categoryId === c.id);
    return [c, all[i % all.length]];
  });
  const row = (title, items, to) =>
    items.length ? heading(title, to) + cards(items.slice(0, 4)) : "";
  return `<div id="banner">${banner()}</div>${heading("Shop by category")}<div class="cats">${groups.map(([c, p]) => link("browse/" + c.id, `${img(p?.images[0], c.name)}${e(c.name)}`)).join("")}</div>
 ${row("Featured picks", groups.map((a) => a[1]).filter(Boolean))}${row("Best sellers", sellers(), "best")}
 <div class="pair promos">${promos
   .slice(1)
   .map(([src, name, title]) =>
     link(
       "browse/" + (categories.find((c) => c.name === name)?.id || ""),
       `${img("media/" + src + ".svg", name)}<div>${e(name)}<h2>${title}</h2>Shop now →</div>`,
     ),
   )
   .join("")}</div>
 ${row("Trending colours", sellers().length ? sellers() : products.filter((_, i) => i % 7 === 3))}${row("Top deals", deals(), "deals")}${row("New arrivals", newest(), "new")}`;
}
function browse(page, id, q) {
  try {
    lastQuery = decodeURIComponent(q || "");
  } catch {
    lastQuery = q || "";
  }
  $("#search input").value = lastQuery;
  const title =
    { deals: "Deals", best: "Best sellers", new: "New arrivals" }[page] ||
    "All products";
  main.innerHTML = `<p class="crumb">${link("", "Home")} / ${title}</p><h1>${e(lastQuery ? `Results for “${lastQuery}”` : title)}</h1>
 <form id="filters"><aside><div class="bar"><h3>Filters</h3>${ib("drawer", "x-lg", "Close filters", "", "mobile")}</div><label>Category<select name="cat"><option value="">All categories</option>${options(id)}</select></label><label>Minimum price<input type="number" min="0" name="min" placeholder="₹0"></label><label>Maximum price<input type="number" min="0" name="max" placeholder="Any"></label><label><input type="checkbox" name="stock"> In stock only</label>${btn("reset", "Clear filters", "", "lite")}<button class="mobile">Show results</button></aside>
 <section><div class="bar">${btn("drawer", icon("sliders") + " Filters", "", "mobile")}<b id="number"></b><select name="sort" aria-label="Sort by"><option>Recommended</option><option>Lowest price</option><option>Highest price</option><option>Name</option><option>Newest</option></select></div><div id="results"></div></section></form>`;
  $("#filters").oninput = () => results(1);
  results(1);
}
function pages(size, current, act = "page") {
  return `<nav class="pages">${Array.from({ length: Math.ceil(size / 8) }, (_, i) => btn(act, i + 1, i + 1, current === i + 1 ? "" : "lite")).join("")}</nav>`;
}
function results(page) {
  const {
    cat: c,
    min,
    max,
    stock,
    sort,
  } = Object.fromEntries(new FormData($("#filters")));
  const source =
    { best: sellers, new: newest, deals }[route()[0]]?.() || products;
  let list = source.filter(
    (p) =>
      (!c || p.categoryId == c) &&
      (!stock || p.stock) &&
      (!max || p.price <= +max) &&
      p.price >= +min &&
      [p.name, cat(p), p.description]
        .join(" ")
        .toLowerCase()
        .includes(lastQuery.toLowerCase().trim()),
  );
  if (sort !== "Recommended")
    list.sort((a, b) =>
      sort === "Newest"
        ? b.id - a.id
        : sort === "Name"
          ? a.name.localeCompare(b.name)
          : (a.price - b.price) * (sort === "Lowest price" ? 1 : -1),
    );
  $("#number").textContent = list.length + " products";
  $("#results").innerHTML =
    cards(list.slice((page - 1) * 8, page * 8)) + pages(list.length, page);
}
function details(p) {
  if (!p) return empty("Product unavailable");
  const related = products.filter(
    (t) => t.categoryId === p.categoryId && t.id !== p.id,
  );
  return `<p class="crumb">${link("", "Home")} / ${link("browse/" + p.categoryId, e(cat(p)))} / ${e(p.name)}</p><div class="pair detail"><div>${btn("zoom", img(p.images[selected], p.name) + icon("zoom-in"), p.id, "picture zoom", "Enlarge photo")}<div>${p.images.map((v, i) => btn("photo", img(v), i, "thumb " + (i === selected ? "chosen" : ""), "View " + (i + 1))).join("")}</div></div><section><small>${e(cat(p))} · Item #${p.id} ${p.images[0]?.startsWith("img/") ? "· AI-generated images" : ""}</small><h1>${e(p.name)}</h1>${price(p)}<p>${e(p.description)}</p>${tag(p.stock ? p.stock + " available" : "Sold out", p.stock ? "green" : "red")}
 ${p.stock ? `<div class="step">${ib("qty", "dash", "Less", -1)}<output>${quantity}</output>${ib("qty", "plus", "More", 1)}</div><div class="actions">${btn("add", "Add to bag", p.id)}${btn("buy", "Buy now", p.id, "coral")}</div><small>Buy now takes your entire bag to checkout.</small>` : ""}<p>${btn("wish", icon(liked(p.id) ? "heart-fill" : "heart") + " " + (liked(p.id) ? "Remove from wishlist" : "Save to wishlist"), p.id, "lite")}</p></section></div>${related.length ? heading("Related products", "browse/" + p.categoryId) + cards(related.slice(0, 4)) : ""}`;
}

const field = (name, label, type = "text", value = "") =>
  `<label>${label}<span class="inputbox"><input required name="${name}" type="${type}" value="${e(value)}" ${type === "password" ? 'minlength="10" maxlength="72"' : type === "number" ? `min="0" step="${name === "stock" ? 1 : 0.01}"` : ""}>${type === "password" ? ib("reveal", "eye", "Show password") : ""}</span><small class="error"></small></label>`;
const form = (id, fields, title = "Save changes") =>
  `<form id="${id}" class="panel stack">${fields}<button>${title}</button></form>`;
function login(reg) {
  const title = admin
    ? "Admin sign in"
    : reg
      ? "Create your account"
      : "Welcome back";
  return `<div class="auth"><section><small>${admin ? "STORE MANAGEMENT" : "YOUR SHOPEASE"}</small><h1>${title}</h1>${form(reg ? "register" : "login", (reg ? field("name", "Full name") : "") + field("email", "Email address", "email") + field("password", "Password", "password") + (reg ? "<small>Use at least 10 characters.</small>" : ""), reg ? "Create account" : "Sign in")}${admin ? '<a href="index.html">Return to store</a>' : reg ? link("login", "Already registered? Sign in") : link("register", "New here? Create account")}</section>${img("media/carry.svg", "Travel collection")}</div>`;
}
function addressBook(checkout = false) {
  return (
    addresses
      .map(
        (a, i) =>
          `<div class="address"><label>${checkout ? `<input type="radio" name="address" value="${a.id}" ${i === 0 ? "checked" : ""}>` : ""}${e(a.address)}</label><div>${ib("editAddress", "pencil", "Edit address", a.id)}${checkout ? "" : ib("removeAddress", "trash", "Delete address", a.id)}</div></div>`,
      )
      .join("") + btn("newAddress", "+ Add delivery address", "", "lite")
  );
}
function account(page, id) {
  const links = [
    ["profile", "person", "Profile"],
    ["addresses", "geo-alt", "Addresses"],
    ["orders", "box-seam", "My orders"],
    ["wish", "heart", "Wishlist"],
    ["password", "shield-lock", "Change password"],
  ];
  const body =
    page === "wish"
      ? cards(
          products.filter((v) => liked(v.id)),
          true,
        ) +
        wishlist
          .filter((i) => !product(i.product_id))
          .map((i) => btn("wish", "Remove unavailable item", i.product_id))
          .join("")
      : page === "profile"
        ? form(
            "profile",
            `<small>${e(user.email)}</small>` +
              field("name", "Display name", "text", user.name),
          )
        : page === "password"
          ? form(
              "password",
              field("old", "Current password", "password") +
                field("password", "New password", "password"),
            )
          : page === "addresses"
            ? addressBook()
            : page === "orders"
              ? orders
                  .map(
                    (o) =>
                      `<a class="panel line" href="#order/${o.id}">${img(product(o.items[0]?.product_id)?.images[0])}<div><b>Order #${o.id}</b><p>${date(o.created)} · ${o.items.length} items</p>${tag(o.status)} ${tag(o.state)}</div><strong>${money(o.total)} →</strong></a>`,
                  )
                  .join("") || empty("No orders yet")
              : order(orders.find((o) => o.id == id));
  return `<div class="workspace"><aside><h3>${e(user.name)}</h3>${links.map(([p, i, t]) => link(p, icon(i) + " " + t, page === p ? "active" : "")).join("")}${btn("logout", "Sign out", "", "lite")}</aside><section><h1>${links.find((l) => l[0] === page)?.[2] || "Order details"}</h1>${body}</section></div>`;
}
function bag(checkout) {
  if (!cart.length) return empty("Your bag is empty");
  const invalid = cart.some((i) => !i.active || i.stock < i.qty);
  const entries = cart
    .map(
      (
        i,
      ) => `<div class="line panel">${img(product(i.product_id)?.images[0], i.name)}<div><h3>${e(i.name)}</h3>${money(i.price)} × ${i.qty} ${!i.active || i.stock < i.qty ? tag("Unavailable", "red") : ""}
 ${checkout ? "" : `<div class="step">${ib("minus", "dash", "Decrease quantity", i.product_id)}${i.qty}${ib("add", "plus", "Increase quantity", i.product_id)}</div>${btn("save", "Move to wishlist", i.product_id, "ghost")}${ib("remove", "trash", "Remove item", i.product_id)}`}</div><strong>${money(i.subtotal)}</strong></div>`,
    )
    .join("");
  return `<h1>${checkout ? "Checkout" : "Shopping bag"}</h1><p class="crumb">${link("cart", "01 Bag")} → 02 Delivery & payment → 03 Confirmation</p>
 <form class="checkout" id="${checkout ? "checkout" : "bag"}"><section>${
   checkout
     ? `<section class="panel"><h2>Delivery address</h2>${addressBook(true)}</section>
 <section class="panel"><h2>Payment</h2><label class="address"><input type="radio" name="method" value="COD" checked>Cash on delivery</label><label class="address"><input type="radio" name="method" value="Razorpay Test" ${key ? "" : "disabled"}>Razorpay Test ${key ? "" : "· Currently unavailable"}</label></section><h2>Review items</h2>`
     : ""
 }${entries}${link("browse", "← Continue shopping")}</section>
 <aside class="panel"><h2>Order summary</h2><p class="bar">MRP subtotal <b>${money(summary.listPrice)}</b></p><p class="bar">Product discounts <em>− ${money(summary.discount)}</em></p><p class="bar">Delivery <b>No extra charge</b></p><hr><h3 class="bar">Total <strong>${money(summary.total)}</strong></h3>${invalid ? link("cart", "Check item availability") : checkout ? (addresses.length ? '<button class="coral">Place order →</button>' : "Add an address to continue") : link("checkout", "Checkout →", "cta coral")}</aside></form>`;
}
const stages = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];
function order(o) {
  if (!o) return empty("Order unavailable");
  const i = stages.indexOf(o.status);
  return `<section class="panel invoice"><div class="bar">${brand}<b>Order #${o.id} · ${date(o.created)}</b></div>
 <h2>${i < 0 ? "Order cancelled" : i === 0 ? "Awaiting payment" : i === 1 ? "Order confirmed" : o.status}</h2>
 ${i > 0 ? `<ol class="track">${["Order confirmed", "Processing", "Shipped", "Delivered"].map((v, n) => `<li class="${i > n ? "done" : ""}">${icon(i > n ? "check-circle-fill" : "circle")} ${v}</li>`).join("")}</ol>` : ""}
 <h3>Delivery details</h3><p>${e(o.name)} · ${e(o.email)}<br>${e(o.address)}</p>
 ${table(
   ["Item", "Qty", "Unit price", "Amount"],
   o.items.map((a) => [
     img(product(a.product_id)?.images[0]) + e(a.name),
     a.qty,
     money(a.price),
     money(a.qty * a.price),
   ]),
 )}
 <div class="bar"><div>${tag(o.status)} ${o.method} ${tag(o.state)}</div><h3>Total ${money(o.total)}</h3></div>
 <div class="actions">${i >= 0 && i < 2 && o.state !== "PAID" ? btn("cancel", "Cancel order", o.id, "lite") : ""}${admin && i > 0 && i < 4 ? btn("advance", "Mark " + stages[i + 1], o.id) : ""}
 ${!admin && i === 0 && key && !(o.state === "PENDING" && o.receipt) ? btn("pay", o.state === "FAILED" ? "Retry payment" : "Pay now", o.id) : ""}${i > 0 ? btn("print", icon("printer") + " Print invoice", "", "lite") : ""}</div>
 <p>${e(o.channel || o.method)} · ${e(o.receipt || "No payment ID yet")} · ${o.payment_at ? date(o.payment_at) : "No payment date yet"}</p>
 ${o.gateway && key && (i === 0 || i === -1) ? btn("sync", "Check payment status", o.id, "lite") : ""}
 ${i === 0 ? "<p>Stock is reserved. Retry on this order or cancel the order to release it.</p>" : ""}</section>`;
}
function table(head, rows) {
  return `<div class="scroll"><table class="table align-middle"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${head.length}">No records found</td></tr>`}</tbody></table></div>`;
}

const orderRows = (list) =>
  table(
    ["Order", "Customer", "Status", "Payment", "Total"],
    list.map((o) => [
      link("order/" + o.id, `#${o.id} →`) + `<small>${date(o.created)}</small>`,
      e(o.name),
      tag(o.status),
      o.method + " " + tag(o.state),
      money(o.total),
    ]),
  );
function dashboard() {
  const paid = orders.filter((o) => o.state === "PAID"),
    revenue = (list) => list.reduce((s, o) => s + Number(o.total), 0);
  const low = products.filter((p) => p.stock <= 5);
  const metrics = {
    Revenue: money(revenue(paid)),
    Orders: orders.length,
    Customers: customers.length,
    Products: products.length,
    Categories: categories.length,
    Pending: orders.filter((o) => o.status === "PENDING").length,
  };
  const distribution = Object.fromEntries(
    [...stages, "CANCELLED"].map((s) => [
      s,
      orders.filter((o) => o.status === s).length,
    ]),
  );
  const months = {};
  const now = new Date();
  for (let i = 0; i < 6; i++)
    months[
      new Date(now.getFullYear(), now.getMonth() - i, 1).toLocaleDateString(
        "en-IN",
        { month: "short", year: "numeric" },
      )
    ] = 0;
  for (const o of paid) {
    const m = new Date(o.created).toLocaleDateString("en-IN", {
      month: "short",
      year: "numeric",
    });
    if (Object.hasOwn(months, m)) months[m] += Number(o.total);
  }
  const chart = (title, data, fmt = String) =>
    `<section class="panel"><h3>${title}</h3>${
      Object.entries(data)
        .slice(0, 6)
        .map(
          ([k, v]) =>
            `<div class="bar"><small>${k}</small><b>${fmt(v)}</b></div><progress aria-label="${k}" value="${v}" max="${Math.max(1, ...Object.values(data))}"></progress>`,
        )
        .join("") || "<p>No paid orders yet</p>"
    }</section>`;
  return `<div class="metrics">${Object.entries(metrics)
    .map(
      ([name, v]) => `<article><small>${name}</small><h3>${v}</h3></article>`,
    )
    .join("")}</div>
 <div class="pair">${chart("Paid revenue by order month", months, money)}${chart("Order distribution", distribution)}</div>
 <section class="panel">${heading("Recent orders", "orders")}${orderRows(orders.slice(0, 5))}</section>
 <div class="pair">${chart("Inventory · units", { Published: products.filter((p) => p.active).reduce((n, p) => n + p.stock, 0), Hidden: products.filter((p) => !p.active).reduce((n, p) => n + p.stock, 0) })}
 <section class="panel"><h3>Low stock · ${low.length}</h3>${low.map((p) => link("edit/" + p.id, e(p.name) + tag(p.stock + " left", "red"), "bar")).join("") || "No alerts"}</section></div>`;
}
function manage(page = 1) {
  const [view, id] = route(),
    q = $("#lookup").value.toLowerCase().trim(),
    f = $("#state").value;
  let list, html;
  const slice = () => list.slice((page - 1) * 8, page * 8);
  const match = (...a) => a.join(" ").toLowerCase().includes(q);
  if (view === "products") {
    list = products.filter(
      (p) =>
        match(p.name, cat(p), p.id) &&
        (!f ||
          (f === "Low stock"
            ? p.stock <= 5
            : p.active === (f === "Published"))),
    );
    html = table(
      ["Product", "Price", "Stock", "Status", "Actions"],
      slice().map((p) => [
        img(p.images[0]) + e(p.name),
        money(p.price),
        p.stock,
        tag(p.active ? "Published" : "Hidden"),
        link("edit/" + p.id, "Edit") +
          ib("deleteProduct", "trash", "Delete product", p.id),
      ]),
    );
  } else if (view === "categories") {
    const count = (c) => products.filter((p) => p.categoryId === c.id).length;
    list = categories.filter(
      (c) => match(c.name) && (!f || count(c) > 0 === (f === "In use")),
    );
    html = table(
      ["Category", "Products", "Actions"],
      slice().map((c) => [
        e(c.name),
        count(c),
        btn("rename", "Edit", c.id, "lite") +
          ib("drop", "trash", "Delete category", c.id),
      ]),
    );
  } else if (view === "customers") {
    list = customers.filter(
      (c) => match(c.name, c.email) && (!f || !!c.enabled === (f === "Active")),
    );
    html = table(
      ["Customer", "Access", "Actions"],
      slice().map((c) => [
        link("customer/" + c.id, e(c.name)) + `<small>${e(c.email)}</small>`,
        tag(c.enabled ? "Active" : "Disabled"),
        link("customer/" + c.id, "View orders") +
          btn("toggle", c.enabled ? "Disable" : "Enable", c.id, "lite"),
      ]),
    );
  } else {
    list = orders.filter(
      (o) =>
        (view !== "customer" || o.user_id == id) &&
        match(
          o.name,
          o.email,
          o.id,
          o.method,
          o.status,
          o.state,
          o.receipt,
          o.channel,
        ) &&
        (!f || [o.status, o.state].includes(f)),
    );
    html =
      view === "payments"
        ? table(
            [
              "Order",
              "Payment ID",
              "Method",
              "Amount",
              "Payment date",
              "Status",
            ],
            slice().map((o) => [
              link("order/" + o.id, "#" + o.id),
              e(o.receipt || "—"),
              e(o.channel || o.method),
              money(o.total),
              o.payment_at ? date(o.payment_at) : "—",
              tag(o.state),
            ]),
          )
        : orderRows(slice());
  }
  $("#records").innerHTML =
    `<small>${list.length} records</small>${html}${pages(list.length, page, "adminpage")}`;
}
function studio(page, id) {
  if (user.role !== "ADMIN")
    return user.id
      ? '<section class="panel">Administrator access required. Sign out to switch accounts.</section>'
      : login(false);
  const menu = [
    ["dashboard", "grid"],
    ["products", "box"],
    ["categories", "tags"],
    ["customers", "people"],
    ["orders", "receipt"],
    ["payments", "credit-card"],
  ];
  let body = "";
  if (page === "edit") {
    const p = product(id) || {};
    body = form(
      "product",
      field("name", "Product name", "text", p.name) +
        field("description", "Description", "text", p.description) +
        `<label>Category<select required name="categoryId">${options(p.categoryId)}</select></label>` +
        field("price", "Price", "number", p.price) +
        field("mrp", "MRP", "number", p.mrp) +
        field("stock", "Stock", "number", p.stock) +
        field(
          "images",
          "Images · comma-separated HTTPS URLs or img/1.svg to img/30.svg",
          "text",
          p.images?.join(","),
        ) +
        `<div id="preview"></div><label><input type="checkbox" name="active" ${p.active !== false ? "checked" : ""}> Published</label>`,
    );
  } else if (page === "order") body = order(orders.find((o) => o.id == id));
  else if (
    [
      "products",
      "customers",
      "categories",
      "orders",
      "payments",
      "customer",
    ].includes(page)
  ) {
    const choices = {
      products: ["Published", "Hidden", "Low stock"],
      categories: ["In use", "Empty"],
      customers: ["Active", "Disabled"],
      payments: [...new Set(orders.map((o) => o.state))],
    }[page] || [...stages, "CANCELLED"];
    const c = customers.find((c) => c.id == id);
    body =
      (page === "customer"
        ? `<h3>${e(c?.name)}</h3><p>${e(c?.email)}</p>`
        : page === "products"
          ? link("edit", "+ New product", "cta")
          : page === "categories"
            ? form("category", field("name", "New category"), "Add category")
            : page === "payments"
              ? "<p>COD is recorded on delivery. Online payments require gateway verification.</p>"
              : "") +
      `<section class="panel"><div class="bar"><input type="search" id="lookup" aria-label="Search records" placeholder="Search records"><select id="state" aria-label="Filter records"><option value="">All statuses</option>${choices.map((x) => `<option>${x}</option>`).join("")}</select></div><div id="records"></div></section>`;
  } else body = dashboard();
  return `<div class="workspace studio"><aside>${ib("collapse", "layout-sidebar", "Toggle sidebar")}${menu.map(([v, i]) => link(v, `${icon(i)}<span>${v}</span>`, v === page ? "active" : "")).join("")}</aside><section><h1>${e(page === "edit" ? (id ? "Edit product" : "New product") : page || "Dashboard")}</h1>${body}</section></div>`;
}
function render() {
  if (!["browse", "best", "deals", "new"].includes(route()[0])) lastQuery = "";
  nav();
  const [p, id, q] = route();
  if (admin) {
    main.innerHTML = studio(p, id);
    if ($("#lookup")) {
      $("#lookup").oninput = $("#state").onchange = () => manage();
      manage();
    }
    if ($("#preview")) {
      const input = $("#product").elements.images;
      input.oninput = () =>
        ($("#preview").innerHTML = input.value
          .split(",")
          .map((v) => v.trim())
          .filter((v) => /^(img\/\d+b?\.svg$|https:\/\/)/.test(v))
          .slice(0, 8)
          .map((v) => img(v))
          .join(""));
      input.oninput();
    }
  } else if (["browse", "deals", "new", "best"].includes(p)) browse(p, id, q);
  else if (p === "item") main.innerHTML = details(product(id));
  else if (!p) main.innerHTML = home();
  else if (!user.id) {
    main.innerHTML = login(p === "register");
  } else
    main.innerHTML = ["cart", "checkout"].includes(p)
      ? bag(p === "checkout")
      : ["login", "register"].includes(p)
        ? home()
        : account(p, id);
  document.title =
    "ShopEase · " + (p || (admin ? "Admin" : "Everyday essentials"));
  scrollTo(0, 0);
}

async function task(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  try {
    await fn();
  } catch (err) {
    toast(err.message);
    if (!main.innerHTML || $(".skeleton"))
      main.innerHTML = btn("retry", "Retry");
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
}
async function refresh(page, msg, session) {
  if (!(await load(session))) return;
  if (page !== undefined) location.hash = page;
  render();
  if (msg) toast(msg);
}
// Other tabs share the HttpOnly session cookie. Never send credentials or roles.
const sessionEvents = window.BroadcastChannel
  ? new BroadcastChannel("shopease-session")
  : null;
if (sessionEvents) {
  sessionEvents.onmessage = () => {
    if (admin || user.id) location.reload();
  };
}
async function routeAfterLogin() {
  // Spring Security rotates the session and CSRF token on login.
  const session = await api("session");
  const role = session.user.role;
  if (role !== "ADMIN" && role !== "CUSTOMER")
    throw Error("Unable to verify your session. Reload and sign in again.");
  sessionEvents?.postMessage("changed");
  if ((role === "ADMIN") !== admin) {
    location.replace(role === "ADMIN" ? "admin.html" : "index.html");
    return;
  }
  history.replaceState(null, "", location.pathname);
  await refresh(undefined, "Signed in", session);
}
let paymentOpen = false;
let checkoutRequest;

async function syncPayment(id, dismissed = false) {
  const prefix = admin ? "admin/" : "";
  await api(prefix + "orders/" + id + "/payment?dismissed=" + dismissed, {});
  await refresh("order/" + id);
  const order = orders.find((o) => o.id === id);
  const notices = {
    PAID: "Payment verified. Order confirmed.",
    FAILED: "Payment failed. Retry this order or cancel it.",
    DISMISSED:
      "Checkout cancelled. Your order is unpaid. Retry or cancel the order.",
    REFUND_REQUIRED: "Late payment received. Contact the store for a refund.",
    CANCELLED: "Order cancelled.",
  };
  if (order.state !== "PENDING" || order.receipt || dismissed)
    toast(
      notices[order.state] || "Payment pending. Check status before retrying.",
    );
  return order;
}
async function pay(o) {
  if (paymentOpen || !key.startsWith("rzp_test_") || o.status !== "PENDING")
    return;
  paymentOpen = true;
  try {
    if (!window.Razorpay)
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = resolve;
        script.onerror = () =>
          reject(Error("Checkout unavailable. Retry from Orders."));
        document.head.append(script);
      });

    let settled = false;
    const finish = async (event, result) => {
      if (settled) return;
      settled = true;
      try {
        if (event === "success") {
          await api("verify", {
            gateway: o.gateway,
            payment: result.razorpay_payment_id,
            signature: result.razorpay_signature,
          });
          await refresh("order/" + o.id);
          toast(
            orders.find((row) => row.id === o.id)?.state === "PAID"
              ? "Payment verified. Order confirmed."
              : "Payment pending. Check status before retrying.",
          );
        } else {
          const current = await syncPayment(o.id, event === "dismiss");
          if (event === "failed" && current.state !== "PAID")
            toast("Payment failed. Check status before retrying this order.");
        }
      } catch (error) {
        toast(
          "Could not verify payment. Check status in Orders before retrying.",
        );
      } finally {
        paymentOpen = false;
      }
    };
    const checkout = new Razorpay({
      key,
      order_id: o.gateway,
      currency: "INR",
      amount: Math.round(o.total * 100),
      name: "ShopEase",
      description: "Test order #" + o.id,
      retry: { enabled: false },
      theme: { color: "#cc3e21" },
      handler: (r) => finish("success", r),
      modal: { ondismiss: () => finish("dismiss") },
    });
    checkout.on("payment.failed", () => {
      finish("failed");
      checkout.close();
    });
    checkout.open();
  } catch (err) {
    paymentOpen = false;
    throw err;
  }
}
document.addEventListener("submit", (ev) => {
  ev.preventDefault();
  task(async () => {
    const f = ev.target,
      b = Object.fromEntries(new FormData(f)),
      id = Number(route()[1]);
    switch (f.id) {
      case "search":
        location.hash = "browse//" + encodeURIComponent(b.q);
        return;
      case "filters":
        f.classList.remove("open");
        return results(1);
      case "register":
        await api("register", b);
        return refresh("login", "Account created");
      case "login":
        await api(
          "login",
          new URLSearchParams({ username: b.email, password: b.password }),
        );
        return routeAfterLogin();
      case "profile":
      case "password":
        await api("profile", b, "PUT");
        break;
      case "address":
        await api("addresses", b);
        break;
      case "category":
        await api("admin/categories", b);
        break;
      case "product":
        await api("admin/products", {
          ...b,
          id: id || null,
          categoryId: +b.categoryId,
          price: +b.price,
          mrp: +b.mrp,
          stock: +b.stock,
          images: b.images.split(",").map((v) => v.trim()),
          active: !!b.active,
        });
        return refresh("products", "Saved");
      case "checkout": {
        const online = b.method === "Razorpay Test";
        const purchase = JSON.stringify([user.id,b.address,online,cart.map(i=>[i.product_id,i.qty,i.price])]);
        if (checkoutRequest?.purchase !== purchase)
          checkoutRequest = {purchase, key:crypto.randomUUID()};
        const result = await api(
          "checkout/" + b.address,
          { online },
          "POST",
          checkoutRequest.key,
        );
        checkoutRequest = undefined;
        await refresh(
          "order/" + result.id,
          online ? "Awaiting payment" : "Order confirmed",
        );
        if (online) await pay(orders.find((o) => o.id == result.id));
        return;
      }
    }
    await refresh(undefined, "Saved");
  });
});
document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  task(async () => {
    const a = el.dataset.act,
      id = +el.dataset.id;
    if (a === "retry") return refresh();
    if (a === "page") {
      results(id);
      scrollTo(0, 0);
      return;
    }

    if (a === "slide" || a === "jump") {
      slide = a === "jump" ? id : (slide + id + 3) % 3;
      $("#banner").innerHTML = banner();
      return;
    }
    if (a === "drawer") {
      const open = $("#filters").classList.toggle("open");
      $("#filters " + (open ? "aside button" : "section button")).focus();
      return;
    }
    if (a === "reset") {
      if (location.hash.includes("/")) location.hash = route()[0];
      else browse(route()[0], "", "");
      return;
    }
    if (a === "adminpage") return manage(id);
    if (a === "collapse") {
      document
        .querySelectorAll(".studio aside a")
        .forEach((a) => a.setAttribute("aria-label", a.textContent));
      $(".studio").classList.toggle("compact");
      return;
    }
    if (a === "reveal") {
      const input = el.previousElementSibling;
      input.type = input.type === "password" ? "text" : "password";
      el.setAttribute(
        "aria-label",
        input.type === "password" ? "Show password" : "Hide password",
      );
      el.innerHTML = icon(input.type === "password" ? "eye" : "eye-slash");
      return;
    }
    if (a === "photo") {
      selected = id;
      main.innerHTML = details(product(route()[1]));
      return;
    }
    if (a === "zoom") {
      $("#zoom div").innerHTML = img(product(id).images[selected]);
      $("#zoom").showModal();
      return;
    }
    if (a === "qty") {
      quantity = Math.max(
        1,
        Math.min(99, product(route()[1]).stock, quantity + id),
      );
      $("output").textContent = quantity;
      return;
    }

    if (!user.id) {
      location.hash = "login";
      return;
    }
    if (
      [
        "drop",
        "cancel",
        "deleteProduct",
        "removeAddress",
        "remove",
        "advance",
      ].includes(a) &&
      !confirm("Confirm this change?")
    )
      return;
    const o = orders.find((o) => o.id === id);
    switch (a) {
      case "logout":
        await api("logout", {});
        sessionEvents?.postMessage("changed");
        history.replaceState(null, "", location.pathname);
        location.reload();
        return;
      case "save":
        await api("cart/" + id + "/save", {});
        break;
      case "newAddress": {
        const address = prompt("Recipient, street, city, PIN and phone");
        if (!address) return;
        await api("addresses", { address });
        break;
      }
      case "buy":
      case "add":
      case "minus":
      case "remove":
      case "move": {
        const n = cart.find((i) => i.product_id === id)?.qty || 0;
        await api(
          "cart/" + id,
          {
            qty:
              a === "remove"
                ? 0
                : n +
                  (a === "minus"
                    ? -1
                    : route()[0] === "item" && Number(route()[1]) === id
                      ? quantity
                      : 1),
            move: a === "move",
          },
          "PUT",
        );
        if (a === "buy") {
          quantity = 1;
          return refresh("checkout");
        }
        break;
      }
      case "wish":
        await api("wishlist/" + id, null, liked(id) ? "DELETE" : "PUT");
        break;
      case "editAddress": {
        const address = prompt(
          "Delivery address",
          addresses.find((x) => x.id === id).address,
        );
        if (!address) return;
        await api("addresses/" + id, { address }, "PUT");
        break;
      }
      case "removeAddress":
        await api("addresses/" + id, null, "DELETE");
        break;
      case "cancel":
        if (!admin) {
          await api("orders/" + id + "/cancel", {});
          break;
        }
      case "advance":
        await api(
          "admin/orders/" + id,
          {
            status:
              a === "cancel"
                ? "CANCELLED"
                : stages[stages.indexOf(o.status) + 1],
          },
          "PUT",
        );
        break;
      case "print":
        return print();
      case "sync":
        return syncPayment(id);
      case "pay": {
        if (paymentOpen) return;
        const current = await syncPayment(id);
        if (current.state === "PENDING" && current.receipt) return;
        if (current.status === "PENDING") return pay(current);
        return;
      }
      case "toggle":
        if (!confirm("Change account access?")) return;
        await api(
          "admin/customers/" + id,
          { enabled: !customers.find((c) => c.id === id).enabled },
          "PUT",
        );
        break;
      case "rename": {
        const name = prompt(
          "Category name",
          categories.find((c) => c.id === id).name,
        );
        if (!name) return;
        await api("admin/categories/" + id, { name }, "PUT");
        break;
      }
      case "drop":
      case "deleteProduct":
        await api(
          "admin/" + (a === "drop" ? "categories" : "products") + "/" + id,
          null,
          "DELETE",
        );
        break;
    }
    await refresh(undefined, "Updated");
  });
});
window.onhashchange = () => {
  quantity = 1;
  selected = 0;
  render();
};
document.addEventListener(
  "invalid",
  (ev) => {
    const label = ev.target.closest("label")?.querySelector(".error");
    if (label) label.textContent = ev.target.validationMessage;
  },
  true,
);
document.addEventListener("input", (ev) => {
  const label = ev.target.closest("label")?.querySelector(".error");
  if (label) label.textContent = "";
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    $("details")?.removeAttribute("open");
    $("#filters")?.classList.remove("open");
  }
});
// Back/forward navigation can restore an old dashboard without a new request.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
task(() => refresh());
