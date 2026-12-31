import sqlite3 from "sqlite3";
import path from "node:path";
import fs from "node:fs";
import bcrypt from "bcryptjs";

const dataDir = path.resolve("server", "data");
fs.mkdirSync(dataDir, { recursive: true });
export const db = new sqlite3.Database(path.join(dataDir, "shop.db"));

export const run = (sql, params = []) => new Promise((resolve, reject) =>
  db.run(sql, params, function onRun(error) {
    if (error) reject(error);
    else resolve({ id: this.lastID, changes: this.changes });
  }));

export const get = (sql, params = []) => new Promise((resolve, reject) =>
  db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));

export const all = (sql, params = []) => new Promise((resolve, reject) =>
  db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));

export async function initDb() {
  await run("PRAGMA foreign_keys = ON");
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    price INTEGER NOT NULL CHECK(price > 0),
    stock INTEGER NOT NULL CHECK(stock >= 0),
    image TEXT NOT NULL
  )`);
  await run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    total INTEGER NOT NULL,
    payment_method TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Placed',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id),
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0)
  )`);

  const products = [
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
  ];
  const productCount = await get("SELECT COUNT(*) AS count FROM products");
  if (productCount.count === 0) {
    for (const product of products) await run("INSERT INTO products (name,category,description,price,stock,image) VALUES (?,?,?,?,?,?)", product);
  } else {
    const current = await all("SELECT id,name FROM products");
    const legacy = new Set(["Wireless Headphones", "Smart Watch", "Portable Speaker", "Classic Backpack", "Sunglasses", "Ceramic Mug", "Desk Lamp", "Cotton T-Shirt", "Running Shoes", "Notebook Set", "Desk Organizer", "Indoor Plant"]);
    if (current.length === products.length && current.every(item => legacy.has(item.name))) {
      for (let i = 0; i < products.length; i++) {
        const [name, category, description, price, , image] = products[i];
        await run("UPDATE products SET name=?,category=?,description=?,price=?,image=? WHERE id=?", [name, category, description, price, image, current[i].id]);
      }
    }
  }

  const admin = await get("SELECT id FROM users WHERE email = ?", ["admin@shopease.local"]);
  if (!admin) {
    await run("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)",
      ["Admin", "admin@shopease.local", bcrypt.hashSync("Admin123!", 10), "admin"]);
  }
}
