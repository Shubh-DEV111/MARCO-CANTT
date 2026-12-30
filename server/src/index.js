import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { initDb, db, run, get, all } from "./db.js";

const app = express();
const secret = process.env.JWT_SECRET || "development-only-change-this-secret";
app.use(cors());
app.use(express.json({ limit: "20kb" }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));

const cleanText = (value, min, max) => typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
const emailOk = value => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const auth = (req, res, next) => {
  const token = req.headers.authorization?.startsWith("Bearer ") && req.headers.authorization.slice(7);
  if (!token) return res.status(401).json({ error: "Please log in." });
  try { req.user = jwt.verify(token, secret); next(); }
  catch { res.status(401).json({ error: "Your session has expired." }); }
};
const adminOnly = (req, res, next) => req.user.role === "admin" ? next() : res.status(403).json({ error: "Admin access required." });
const publicProduct = row => ({ ...row, price: Number(row.price), stock: Number(row.stock) });

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.post("/api/auth/signup", async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!cleanText(name, 2, 80) || !emailOk(email) || typeof password !== "string" || password.length < 8)
      return res.status(400).json({ error: "Enter a valid name, email, and password of at least 8 characters." });
    const hash = await bcrypt.hash(password, 12);
    const result = await run("INSERT INTO users (name,email,password_hash) VALUES (?,?,?)", [name.trim(), email.trim().toLowerCase(), hash]);
    res.status(201).json({ token: jwt.sign({ id: result.id, role: "customer" }, secret, { expiresIn: "7d" }), user: { id: result.id, name: name.trim(), role: "customer" } });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT") return res.status(409).json({ error: "An account with this email already exists." });
    next(error);
  }
});
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!emailOk(email) || typeof password !== "string") return res.status(400).json({ error: "Enter a valid email and password." });
    const user = await get("SELECT * FROM users WHERE email = ?", [email.trim().toLowerCase()]);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: "Invalid email or password." });
    res.json({ token: jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: "7d" }), user: { id: user.id, name: user.name, role: user.role } });
  } catch (error) { next(error); }
});
app.get("/api/products", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 80) : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim().slice(0, 40) : "";
    const sort = ["price_asc", "price_desc"].includes(req.query.sort) ? req.query.sort : "newest";
    const where = [], params = [];
    if (search) { where.push("(name LIKE ? OR description LIKE ?)"); params.push(`%${search}%`, `%${search}%`); }
    if (category) { where.push("category = ?"); params.push(category); }
    const order = sort === "price_asc" ? "price ASC" : sort === "price_desc" ? "price DESC" : "id DESC";
    const rows = await all(`SELECT * FROM products${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY ${order}`, params);
    res.json(rows.map(publicProduct));
  } catch (error) { next(error); }
});
app.get("/api/products/:id", async (req, res, next) => {
  try {
    const product = await get("SELECT * FROM products WHERE id = ?", [Number(req.params.id)]);
    if (!product) return res.status(404).json({ error: "Product not found." });
    res.json(publicProduct(product));
  } catch (error) { next(error); }
});
app.post("/api/orders", auth, async (req, res, next) => {
  try {
    const { name, phone, address, items } = req.body;
    if (!cleanText(name, 2, 80) || !/^[6-9]\d{9}$/.test(phone || "") || !cleanText(address, 10, 300))
      return res.status(400).json({ error: "Check name, phone number, and address." });
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) return res.status(400).json({ error: "Your cart is empty or invalid." });
    const ids = items.map(item => Number(item.productId));
    if (ids.some(id => !Number.isInteger(id) || id <= 0) || items.some(item => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99))
      return res.status(400).json({ error: "Invalid cart item." });
    const products = await all(`SELECT * FROM products WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
    if (products.length !== new Set(ids).size) return res.status(400).json({ error: "A product in your cart no longer exists." });
    let total = 0;
    const checked = items.map(item => {
      const product = products.find(p => p.id === item.productId);
      if (!product || item.quantity > product.stock) throw Object.assign(new Error(`Insufficient stock for ${product?.name || "a product"}.`), { status: 400 });
      total += product.price * item.quantity;
      return { product, quantity: item.quantity };
    });
    await run("BEGIN");
    const order = await run("INSERT INTO orders (user_id,name,phone,address,total,payment_method) VALUES (?,?,?,?,?,?)",
      [req.user.id, name.trim(), phone, address.trim(), total, "Cash on Delivery"]);
    for (const item of checked) {
      await run("INSERT INTO order_items (order_id,product_id,name,price,quantity) VALUES (?,?,?,?,?)",
        [order.id, item.product.id, item.product.name, item.product.price, item.quantity]);
      await run("UPDATE products SET stock = stock - ? WHERE id = ?", [item.quantity, item.product.id]);
    }
    await run("COMMIT");
    res.status(201).json({ id: order.id, total, status: "Placed" });
  } catch (error) {
    try { await run("ROLLBACK"); } catch {}
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
});
app.get("/api/orders", auth, async (req, res, next) => {
  try {
    const orders = await all("SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC", [req.user.id]);
    for (const order of orders) order.items = await all("SELECT name,price,quantity FROM order_items WHERE order_id = ?", [order.id]);
    res.json(orders);
  } catch (error) { next(error); }
});
app.get("/api/admin/orders", auth, adminOnly, async (req, res, next) => {
  try {
    const orders = await all("SELECT o.*,u.email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC");
    for (const order of orders) order.items = await all("SELECT name,price,quantity FROM order_items WHERE order_id = ?", [order.id]);
    res.json(orders);
  } catch (error) { next(error); }
});
app.patch("/api/admin/orders/:id/status", auth, adminOnly, async (req, res, next) => {
  try {
    const statuses = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];
    if (!statuses.includes(req.body.status)) return res.status(400).json({ error: "Invalid order status." });
    const result = await run("UPDATE orders SET status = ? WHERE id = ?", [req.body.status, Number(req.params.id)]);
    if (!result.changes) return res.status(404).json({ error: "Order not found." });
    res.json({ status: req.body.status });
  } catch (error) { next(error); }
});
app.post("/api/admin/products", auth, adminOnly, async (req, res, next) => {
  try {
    const p = req.body;
    if (!cleanText(p.name, 2, 120) || !cleanText(p.category, 2, 50) || !cleanText(p.description, 10, 1000) ||
      !Number.isInteger(p.price) || p.price <= 0 || !Number.isInteger(p.stock) || p.stock < 0 || !cleanText(p.image, 5, 500))
      return res.status(400).json({ error: "Invalid product details." });
    const result = await run("INSERT INTO products (name,category,description,price,stock,image) VALUES (?,?,?,?,?,?)",
      [p.name.trim(), p.category.trim(), p.description.trim(), p.price, p.stock, p.image.trim()]);
    res.status(201).json(await get("SELECT * FROM products WHERE id=?", [result.id]));
  } catch (error) { next(error); }
});
app.put("/api/admin/products/:id", auth, adminOnly, async (req, res, next) => {
  try {
    const p = req.body;
    if (!cleanText(p.name, 2, 120) || !cleanText(p.category, 2, 50) || !cleanText(p.description, 10, 1000) ||
      !Number.isInteger(p.price) || p.price <= 0 || !Number.isInteger(p.stock) || p.stock < 0 || !cleanText(p.image, 5, 500))
      return res.status(400).json({ error: "Invalid product details." });
    const result = await run("UPDATE products SET name=?,category=?,description=?,price=?,stock=?,image=? WHERE id=?",
      [p.name.trim(), p.category.trim(), p.description.trim(), p.price, p.stock, p.image.trim(), Number(req.params.id)]);
    if (!result.changes) return res.status(404).json({ error: "Product not found." });
    res.json(await get("SELECT * FROM products WHERE id=?", [Number(req.params.id)]));
  } catch (error) { next(error); }
});
app.delete("/api/admin/products/:id", auth, adminOnly, async (req, res, next) => {
  try {
    await run("UPDATE order_items SET product_id = NULL WHERE product_id = ?", [Number(req.params.id)]);
    const result = await run("DELETE FROM products WHERE id=?", [Number(req.params.id)]);
    if (!result.changes) return res.status(404).json({ error: "Product not found." });
    res.status(204).end();
  } catch (error) { next(error); }
});
app.use("/api", (req, res) => res.status(404).json({ error: "API route not found." }));
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

await initDb();
const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`ShopEase API listening on http://localhost:${port}`));
