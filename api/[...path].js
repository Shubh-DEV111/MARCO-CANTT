const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const dataFile = path.join("/tmp", "marco-shop.json");
const secretFile = path.join("/tmp", "marco-shop-secret");
const seedProducts = [
  ["Amber Coast — Original Painting", "Original Paintings", "A one-of-a-kind acrylic seascape painted on canvas, with warm evening light and a protective varnish.", 8499, 1, "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=900&q=85"],
  ["Quiet Garden — Original Painting", "Original Paintings", "An original botanical canvas in layered greens, ready to bring a calm note to your wall.", 6999, 1, "https://images.unsplash.com/photo-1541961017774-22349e4a1262?auto=format&fit=crop&w=900&q=85"],
  ["Monsoon Blue — Original Painting", "Original Paintings", "Expressive blue waves and rain clouds, hand-painted as a single original work.", 9250, 1, "https://images.unsplash.com/photo-1577083552431-6e5fd01aa342?auto=format&fit=crop&w=900&q=85"],
  ["Desert Light — Original Painting", "Original Paintings", "Soft terracotta dunes and a glowing sun in a small, original canvas painting.", 7499, 1, "https://images.unsplash.com/photo-1578301978693-85fa9c0320b9?auto=format&fit=crop&w=900&q=85"],
  ["Botanical Art Print Trio", "Art Prints", "Three archival-quality botanical prints, supplied unframed for easy styling.", 1199, 20, "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=85"],
  ["Watercolor Travel Set", "Art Supplies", "A portable set of vivid watercolor pans with a mixing palette for painting anywhere.", 1299, 18, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"],
  ["Acrylic Paint Collection", "Art Supplies", "Twelve richly pigmented acrylic colors for canvas, paper, and mixed-media projects.", 1799, 14, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"],
  ["Artist Brush Set", "Art Supplies", "A versatile selection of soft and firm brushes for detail, washes, and broad strokes.", 899, 25, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"],
  ["Mixed Media Sketchbook", "Art Supplies", "A sturdy, heavyweight sketchbook made for pencil, ink, and light watercolor work.", 549, 32, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"],
  ["Cotton Canvas Panels", "Art Supplies", "A pack of three primed cotton canvas panels, ready for acrylic or oil paint.", 799, 21, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"],
  ["Wooden Mixing Palette", "Art Supplies", "A lightweight reusable palette with generous space to mix your favorite colors.", 399, 28, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"],
  ["Tabletop Studio Easel", "Art Supplies", "A compact wooden tabletop easel to display finished work or hold a small canvas while you paint.", 1499, 9, "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85"]
].map(([name, category, description, price, stock, image], index) => ({ id: index + 1, name, category, description, price, stock, image }));
const legacyProductNames = new Set(["Wireless Headphones", "Smart Watch", "Portable Speaker", "Classic Backpack", "Sunglasses", "Ceramic Mug", "Desk Lamp", "Cotton T-Shirt", "Running Shoes", "Notebook Set", "Desk Organizer", "Indoor Plant"]);

function loadState() {
  try {
    const state = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (state.products?.length === legacyProductNames.size && state.products.every(product => legacyProductNames.has(product.name))) {
      state.products = seedProducts;
      saveState(state);
    }
    return state;
  } catch {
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
