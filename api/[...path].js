const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const dataFile = path.join("/tmp", "marco-shop.json");
const secretFile = path.join("/tmp", "marco-shop-secret");
const seedProducts = [
  ["Wireless Headphones", "Electronics", "Comfortable over-ear audio with clear sound and a rechargeable battery.", 2499, 24, "https://picsum.photos/seed/headphones/600/600"],
  ["Smart Watch", "Electronics", "A lightweight everyday watch for notifications, activity, and time.", 3999, 18, "https://picsum.photos/seed/watch/600/600"],
  ["Portable Speaker", "Electronics", "Compact wireless speaker with balanced sound for home or travel.", 1899, 30, "https://picsum.photos/seed/speaker/600/600"],
  ["Classic Backpack", "Accessories", "Durable daily backpack with padded storage and clean styling.", 1299, 20, "https://picsum.photos/seed/backpack/600/600"],
  ["Sunglasses", "Accessories", "Lightweight sunglasses with UV protection and a modern frame.", 799, 35, "https://picsum.photos/seed/sunglasses/600/600"],
  ["Ceramic Mug", "Home", "A simple glazed ceramic mug for coffee, tea, or a quiet morning.", 499, 50, "https://picsum.photos/seed/mug/600/600"],
  ["Desk Lamp", "Home", "Minimal adjustable desk lamp for focused work or reading.", 1599, 15, "https://picsum.photos/seed/lamp/600/600"],
  ["Cotton T-Shirt", "Fashion", "Soft breathable cotton T-shirt made for everyday wear.", 699, 40, "https://picsum.photos/seed/tshirt/600/600"],
  ["Running Shoes", "Fashion", "Comfortable lightweight shoes for walks, workouts, and weekends.", 2999, 22, "https://picsum.photos/seed/shoes/600/600"],
  ["Notebook Set", "Stationery", "Three ruled notebooks with sturdy covers and smooth pages.", 349, 60, "https://picsum.photos/seed/notebook/600/600"],
  ["Desk Organizer", "Stationery", "Compact organizer for pens, notes, and everyday desk essentials.", 899, 27, "https://picsum.photos/seed/organizer/600/600"],
  ["Indoor Plant", "Home", "Easy-care decorative plant to brighten desks and shelves.", 599, 16, "https://picsum.photos/seed/plant/600/600"]
].map(([name, category, description, price, stock, image], index) => ({ id: index + 1, name, category, description, price, stock, image }));

function loadState() {
  try { return JSON.parse(fs.readFileSync(dataFile, "utf8")); }
  catch {
    const initial = { products: seedProducts, users: [], orders: [], nextUserId: 1, nextOrderId: 1 };
    saveState(initial);
    return initial;
  }
}
function saveState(state) {
  const temp = `${dataFile}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(state));
  fs.renameSync(temp, dataFile);
}
function getSecret() {
  try { return fs.readFileSync(secretFile, "utf8"); }
  catch {
    const secret = crypto.randomBytes(32).toString("hex");
    try { fs.writeFileSync(secretFile, secret, { flag: "wx" }); } catch {}
    try { return fs.readFileSync(secretFile, "utf8"); } catch { return secret; }
  }
}
const secret = getSecret();
const sign = payload => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
};
const verify = token => {
  if (typeof token !== "string") return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = crypto.createHmac("sha256", secret).update(body).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try { const user = JSON.parse(Buffer.from(body, "base64url").toString()); return user.exp > Date.now() ? user : null; } catch { return null; }
};
const emailOk = value => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const cleanText = (value, min, max) => typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
const passwordHash = (password, salt = crypto.randomBytes(16).toString("hex")) =>
  `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
const passwordMatches = (password, encoded) => {
  const [salt, hash] = String(encoded).split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
};
const makeToken = user => sign({ id: user.id, role: user.role, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(body === null ? "" : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => { raw += chunk; if (raw.length > 20000) reject(Object.assign(new Error("Request too large."), { status: 413 })); });
    req.on("end", () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(Object.assign(new Error("Invalid JSON."), { status: 400 })); } });
    req.on("error", reject);
  });
}
function getUser(req) {
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  return verify(token);
}

module.exports = async function handler(req, res) {
  try {
    const url = new URL(req.url, "http://localhost");
    const pathName = url.pathname.replace(/^\/api\/?/, "/");
    const method = req.method || "GET";
    const state = loadState();
    if (pathName === "/health" && method === "GET") return send(res, 200, { status: "ok" });
    if (pathName === "/products" && method === "GET") {
      const search = (url.searchParams.get("search") || "").trim().slice(0, 80).toLowerCase();
      const category = (url.searchParams.get("category") || "").trim().slice(0, 40);
      const sort = url.searchParams.get("sort");
      let rows = state.products.filter(p => (!category || p.category === category) && (!search || `${p.name} ${p.description}`.toLowerCase().includes(search)));
      rows = rows.slice().sort(sort === "price_asc" ? (a, b) => a.price - b.price : sort === "price_desc" ? (a, b) => b.price - a.price : (a, b) => b.id - a.id);
      return send(res, 200, rows);
    }
    const productMatch = pathName.match(/^\/products\/(\d+)$/);
    if (productMatch && method === "GET") {
      const product = state.products.find(p => p.id === Number(productMatch[1]));
      return product ? send(res, 200, product) : send(res, 404, { error: "Product not found." });
    }
    if (pathName === "/auth/signup" && method === "POST") {
      const body = await readBody(req);
      if (!cleanText(body.name, 2, 80) || !emailOk(body.email) || typeof body.password !== "string" || body.password.length < 8)
        return send(res, 400, { error: "Enter a valid name, email, and password of at least 8 characters." });
      const email = body.email.trim().toLowerCase();
      if (state.users.some(user => user.email === email)) return send(res, 409, { error: "An account with this email already exists." });
      const user = { id: state.nextUserId++, name: body.name.trim(), email, passwordHash: passwordHash(body.password), role: "customer" };
      state.users.push(user); saveState(state);
      return send(res, 201, { token: makeToken(user), user: { id: user.id, name: user.name, role: user.role } });
    }
    if (pathName === "/auth/login" && method === "POST") {
      const body = await readBody(req);
      const user = state.users.find(entry => entry.email === String(body.email || "").trim().toLowerCase());
      if (!emailOk(body.email) || typeof body.password !== "string" || !user || !passwordMatches(body.password, user.passwordHash))
        return send(res, 401, { error: "Invalid email or password." });
      return send(res, 200, { token: makeToken(user), user: { id: user.id, name: user.name, role: user.role } });
    }
    const user = getUser(req);
    if (pathName === "/orders" && method === "POST") {
      if (!user) return send(res, 401, { error: "Please log in." });
      const body = await readBody(req);
      if (!cleanText(body.name, 2, 80) || !/^[6-9]\d{9}$/.test(body.phone || "") || !cleanText(body.address, 10, 300))
        return send(res, 400, { error: "Check name, phone number, and address." });
      if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) return send(res, 400, { error: "Your cart is empty or invalid." });
      let total = 0;
      const items = [];
      for (const item of body.items) {
        const product = state.products.find(p => p.id === Number(item.productId));
        if (!product || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > product.stock)
          return send(res, 400, { error: `Invalid cart item${product ? `: ${product.name}` : ""}.` });
        total += product.price * item.quantity;
        items.push({ name: product.name, price: product.price, quantity: item.quantity, productId: product.id });
      }
      const order = { id: state.nextOrderId++, userId: user.id, name: body.name.trim(), phone: body.phone, address: body.address.trim(), total, payment_method: "Cash on Delivery", status: "Placed", created_at: new Date().toISOString(), items };
      state.orders.push(order);
      for (const item of body.items) state.products.find(p => p.id === Number(item.productId)).stock -= item.quantity;
      saveState(state);
      return send(res, 201, { id: order.id, total, status: order.status });
    }
    if (pathName === "/orders" && method === "GET") {
      if (!user) return send(res, 401, { error: "Please log in." });
      return send(res, 200, state.orders.filter(order => order.userId === user.id).reverse());
    }
    if (pathName.startsWith("/admin/")) {
      if (!user) return send(res, 401, { error: "Please log in." });
      return send(res, 403, { error: "Admin access is not configured for this temporary deployment." });
    }
    return send(res, 404, { error: "API route not found." });
  } catch (error) {
    console.error(error);
    return send(res, error.status || 500, { error: error.status ? error.message : "Something went wrong. Please try again." });
  }
};
