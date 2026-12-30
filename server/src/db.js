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

  const productCount = await get("SELECT COUNT(*) AS count FROM products");
  if (productCount.count === 0) {
    const products = [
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
    ];
    for (const product of products) {
      await run("INSERT INTO products (name,category,description,price,stock,image) VALUES (?,?,?,?,?,?)", product);
    }
  }

  const admin = await get("SELECT id FROM users WHERE email = ?", ["admin@shopease.local"]);
  if (!admin) {
    await run("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)",
      ["Admin", "admin@shopease.local", bcrypt.hashSync("Admin123!", 10), "admin"]);
  }
}
