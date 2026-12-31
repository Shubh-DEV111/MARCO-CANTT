import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";

const API = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const CART_STORAGE_KEY = "marco-art-cart-v1";
const rupees = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

async function api(path, options = {}) {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function App() {
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]"));
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  useEffect(() => localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)), [cart]);
  const signOut = () => { localStorage.removeItem("token"); localStorage.removeItem("user"); setUser(null); };
  const addToCart = product => setCart(items => {
    const existing = items.find(item => item.id === product.id);
    return existing ? items.map(item => item.id === product.id ? { ...item, quantity: Math.min(item.quantity + 1, product.stock) } : item) : [...items, { ...product, quantity: 1 }];
  });
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Link to="/" className="text-xl font-bold text-accent">Marco</Link>
          <nav className="hidden items-center gap-6 text-sm font-medium sm:flex">
            <Link to="/products" className="hover:text-accent">Products</Link>
            {user && <Link to="/orders" className="hover:text-accent">My orders</Link>}
            {user?.role === "admin" && <Link to="/admin" className="hover:text-accent">Admin</Link>}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/cart" className="rounded-lg px-2 py-2 hover:bg-slate-100">Cart ({cartCount})</Link>
            {user ? <button onClick={signOut} className="text-slate-600 hover:text-accent">Logout</button> : <Link to="/login" className="btn-primary px-4 py-2">Login</Link>}
          </div>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<Products />} />
        <Route path="/products/:id" element={<ProductDetails addToCart={addToCart} />} />
        <Route path="/cart" element={<Cart cart={cart} setCart={setCart} />} />
        <Route path="/checkout" element={user ? <Checkout cart={cart} setCart={setCart} /> : <Navigate to="/login" replace />} />
        <Route path="/login" element={<Auth mode="login" setUser={setUser} />} />
        <Route path="/signup" element={<Auth mode="signup" setUser={setUser} />} />
        <Route path="/orders" element={user ? <Orders /> : <Navigate to="/login" replace />} />
        <Route path="/admin" element={user?.role === "admin" ? <Admin /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <footer className="mt-16 border-t border-slate-200 py-8 text-center text-sm text-slate-500">© 2026 Marco Atelier · Art for your walls and your next idea.</footer>
    </div>
  );
}

function useProducts(params = "") {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    api(`/products${params}`).then(value => active && setData(value)).catch(e => active && setError(e.message)).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [params]);
  return { data, loading, error };
}

function ProductCard({ product }) {
  return <Link to={`/products/${product.id}`} className="card group">
    <div className="aspect-square overflow-hidden bg-slate-100"><img src={product.image} alt={product.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" loading="lazy" /></div>
    <div className="p-4"><p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{product.category}</p><h3 className="font-semibold">{product.name}</h3><p className="mt-2 font-bold text-accent">{rupees(product.price)}</p></div>
  </Link>;
}

function Home() {
  const { data, loading, error } = useProducts();
  const categories = [
    { name: "Original Paintings", image: "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=900&q=85", alt: "Original fine art painting" },
    { name: "Art Prints", image: "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=85", alt: "Art prints displayed at home" },
    { name: "Art Supplies", image: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=85", alt: "Painting supplies in an artist studio" },
  ];
  return <>
    <section className="bg-slate-50">
      <div className="container-page grid items-center gap-10 py-16 md:grid-cols-2 md:py-24">
        <div><p className="mb-3 font-semibold text-accent">Original art and thoughtful supplies</p><h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Make room for art.</h1><p className="mt-5 max-w-lg text-lg text-slate-600">Shop one-of-a-kind paintings, art prints, and studio essentials for your next creative project.</p><Link to="/products" className="btn-primary mt-7">Explore art</Link></div>
        <img src="https://images.unsplash.com/photo-1541961017774-22349e4a1262?auto=format&fit=crop&w=1400&q=85" alt="Colorful original painting" className="h-72 w-full rounded-2xl object-cover shadow-lg md:h-96" />
      </div>
    </section>
    <section className="container-page py-14"><h2 className="text-2xl font-bold">Shop by category</h2><div className="mt-6 grid gap-4 sm:grid-cols-3">{categories.map(category => <Link key={category.name} to={`/products?category=${encodeURIComponent(category.name)}`} className="group relative h-56 overflow-hidden rounded-2xl bg-slate-200"><img src={category.image} alt={category.alt} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" loading="lazy" /><div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" /><span className="absolute bottom-4 left-4 text-lg font-semibold text-white">{category.name}</span></Link>)}</div></section>
    <section className="container-page pb-10"><h2 className="text-2xl font-bold">Featured art and supplies</h2>
      {loading && <div className="py-16 text-center text-slate-500">Loading products…</div>}
      {error && <div className="error-box mt-6">{error}</div>}
      {!loading && !error && <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">{data.slice(0, 8).map(product => <ProductCard key={product.id} product={product} />)}</div>}
    </section>
  </>;
}

function Products() {
  const params = new URLSearchParams(window.location.search);
  const [search, setSearch] = useState(params.get("search") || "");
  const [category, setCategory] = useState(params.get("category") || "");
  const [sort, setSort] = useState("");
  const query = useMemo(() => `?${new URLSearchParams({ search, category, sort }).toString()}`, [search, category, sort]);
  const { data, loading, error } = useProducts(query);
  return <main className="container-page py-10">
    <h1 className="text-3xl font-bold">Paintings, prints &amp; supplies</h1>
    <div className="mt-6 grid gap-3 sm:grid-cols-3"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search art and supplies…" aria-label="Search products" /><select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{["Original Paintings","Art Prints","Art Supplies"].map(c => <option key={c}>{c}</option>)}</select><select value={sort} onChange={e => setSort(e.target.value)}><option value="">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></div>
    {loading && <div className="py-20 text-center text-slate-500">Loading products…</div>}
    {error && <div className="error-box mt-6">{error}</div>}
    {!loading && !error && (data.length ? <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">{data.map(product => <ProductCard key={product.id} product={product} />)}</div> : <div className="empty-box mt-8">No products match your search.</div>)}
  </main>;
}

function ProductDetails({ addToCart }) {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  useEffect(() => { api(`/products/${id}`).then(setProduct).catch(e => setError(e.message)).finally(() => setLoading(false)); }, [id]);
  if (loading) return <main className="container-page py-20 text-center">Loading product…</main>;
  if (error) return <main className="container-page py-10"><div className="error-box">{error}</div></main>;
  return <main className="container-page py-10"><div className="grid gap-10 md:grid-cols-2"><img src={product.image} alt={product.name} className="aspect-square w-full rounded-2xl object-cover" /><div><p className="font-semibold text-accent">{product.category}</p><h1 className="mt-2 text-4xl font-bold">{product.name}</h1><p className="mt-5 text-3xl font-bold">{rupees(product.price)}</p><p className={`mt-4 text-sm ${product.stock ? "text-green-700" : "text-red-600"}`}>{product.stock ? `${product.stock} in stock` : "Out of stock"}</p><p className="mt-6 leading-7 text-slate-600">{product.description}</p><button disabled={!product.stock} onClick={() => { addToCart(product); setAdded(true); }} className="btn-primary mt-8 w-full sm:w-auto">{added ? "Added to cart" : "Add to cart"}</button>{added && <Link to="/cart" className="ml-3 text-accent underline">View cart</Link>}</div></div></main>;
}

function Cart({ cart, setCart }) {
  const navigate = useNavigate();
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const change = (id, quantity) => setCart(items => quantity <= 0 ? items.filter(item => item.id !== id) : items.map(item => item.id === id ? { ...item, quantity: Math.min(quantity, item.stock) } : item));
  return <main className="container-page py-10"><h1 className="text-3xl font-bold">Your cart</h1>{cart.length === 0 ? <div className="empty-box mt-8"><p>Your cart is empty.</p><Link to="/products" className="btn-primary mt-5">Continue shopping</Link></div> : <div className="mt-8 grid gap-8 lg:grid-cols-3"><div className="space-y-4 lg:col-span-2">{cart.map(item => <div key={item.id} className="card flex gap-4 p-4"><img src={item.image} alt={item.name} className="h-24 w-24 rounded-lg object-cover" /><div className="flex-1"><h2 className="font-semibold">{item.name}</h2><p className="mt-1 text-accent">{rupees(item.price)}</p><div className="mt-3 flex items-center gap-2"><button onClick={() => change(item.id, item.quantity - 1)} className="btn-secondary px-3 py-1">−</button><span>{item.quantity}</span><button onClick={() => change(item.id, item.quantity + 1)} className="btn-secondary px-3 py-1">+</button><button onClick={() => change(item.id, 0)} className="ml-3 text-sm text-red-600">Remove</button></div></div></div>)}</div><aside className="card h-fit p-6"><h2 className="text-xl font-bold">Order summary</h2><div className="mt-5 flex justify-between border-t pt-4 text-lg font-bold"><span>Total</span><span>{rupees(total)}</span></div><button onClick={() => navigate("/checkout")} className="btn-primary mt-6 w-full">Proceed to checkout</button></aside></div>}</main>;
}

function Auth({ mode, setUser }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError("");
    try { const data = await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify(form) }); localStorage.setItem("token", data.token); localStorage.setItem("user", JSON.stringify(data.user)); setUser(data.user); navigate("/"); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return <main className="container-page max-w-md py-16"><h1 className="text-3xl font-bold">{mode === "login" ? "Welcome back" : "Create your account"}</h1><form onSubmit={submit} className="mt-8 space-y-4">{mode === "signup" && <label className="block text-sm font-medium">Name<input required className="mt-1 w-full" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>}<label className="block text-sm font-medium">Email<input type="email" required className="mt-1 w-full" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label className="block text-sm font-medium">Password<input type="password" required minLength={8} className="mt-1 w-full" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>{error && <div className="error-box">{error}</div>}<button disabled={busy} className="btn-primary w-full">{busy ? "Please wait…" : mode === "login" ? "Login" : "Sign up"}</button></form><p className="mt-5 text-center text-sm text-slate-600">{mode === "login" ? "New here?" : "Already have an account?"} <Link to={mode === "login" ? "/signup" : "/login"} className="font-semibold text-accent">{mode === "login" ? "Create an account" : "Login"}</Link></p></main>;
}

function Checkout({ cart, setCart }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", phone: "", address: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError("");
    try { await api("/orders", { method: "POST", body: JSON.stringify({ ...form, items: cart.map(item => ({ productId: item.id, quantity: item.quantity })) }) }); setCart([]); navigate("/orders"); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (!cart.length) return <main className="container-page py-16"><div className="empty-box">Your cart is empty.</div></main>;
  return <main className="container-page py-10"><h1 className="text-3xl font-bold">Checkout</h1><form onSubmit={submit} className="mt-8 grid gap-8 lg:grid-cols-3"><div className="space-y-4 lg:col-span-2"><label className="block text-sm font-medium">Full name<input required className="mt-1 w-full" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label className="block text-sm font-medium">Phone number<input required pattern="[6-9][0-9]{9}" title="Enter a 10-digit Indian mobile number" className="mt-1 w-full" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label><label className="block text-sm font-medium">Delivery address<textarea required minLength={10} rows={4} className="mt-1 w-full" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label></div><aside className="card h-fit p-6"><h2 className="text-xl font-bold">Order summary</h2>{cart.map(item => <div key={item.id} className="mt-3 flex justify-between text-sm"><span>{item.name} × {item.quantity}</span><span>{rupees(item.price * item.quantity)}</span></div>)}<div className="mt-5 flex justify-between border-t pt-4 font-bold"><span>Total</span><span>{rupees(total)}</span></div><p className="mt-4 text-sm text-slate-500">Payment: Cash on Delivery</p>{error && <div className="error-box mt-4">{error}</div>}<button disabled={busy} className="btn-primary mt-6 w-full">{busy ? "Placing order…" : "Place order"}</button></aside></form></main>;
}

function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => { api("/orders").then(setOrders).catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  return <main className="container-page py-10"><h1 className="text-3xl font-bold">My orders</h1>{loading ? <div className="py-20 text-center">Loading orders…</div> : error ? <div className="error-box mt-6">{error}</div> : !orders.length ? <div className="empty-box mt-8">You haven’t placed any orders yet.</div> : <div className="mt-8 space-y-4">{orders.map(order => <div key={order.id} className="card p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-bold">Order #{order.id}</p><p className="text-sm text-slate-500">{new Date(order.created_at).toLocaleDateString("en-IN")}</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-accent">{order.status}</span></div><div className="mt-4 border-t pt-4">{order.items.map((item, i) => <div key={i} className="flex justify-between py-1 text-sm"><span>{item.name} × {item.quantity}</span><span>{rupees(item.price * item.quantity)}</span></div>)}</div><p className="mt-4 text-right font-bold">Total: {rupees(order.total)}</p></div>)}</div>}</main>;
}

function Admin() {
  const [tab, setTab] = useState("products");
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", category: "", description: "", price: "", stock: "", image: "" });
  const [error, setError] = useState("");
  const load = async () => { try { setProducts(await api("/products")); setOrders(await api("/admin/orders")); } catch (e) { setError(e.message); } };
  useEffect(() => { load(); }, []);
  const submit = async e => {
    e.preventDefault();
    try { const payload = { ...form, price: Number(form.price), stock: Number(form.stock) }; await api(editing ? `/admin/products/${editing}` : "/admin/products", { method: editing ? "PUT" : "POST", body: JSON.stringify(payload) }); setForm({ name: "", category: "", description: "", price: "", stock: "", image: "" }); setEditing(null); load(); }
    catch (e) { setError(e.message); }
  };
  const edit = product => { setEditing(product.id); setForm({ name: product.name, category: product.category, description: product.description, price: product.price, stock: product.stock, image: product.image }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const remove = async id => { if (!confirm("Delete this product?")) return; try { await api(`/admin/products/${id}`, { method: "DELETE" }); load(); } catch (e) { setError(e.message); } };
  const updateStatus = async (id, status) => { try { await api(`/admin/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); load(); } catch (e) { setError(e.message); } };
  return <main className="container-page py-10"><h1 className="text-3xl font-bold">Admin</h1><div className="mt-6 flex gap-2"><button onClick={() => setTab("products")} className={tab === "products" ? "btn-primary" : "btn-secondary"}>Products</button><button onClick={() => setTab("orders")} className={tab === "orders" ? "btn-primary" : "btn-secondary"}>Orders</button></div>{error && <div className="error-box mt-6">{error}</div>}
    {tab === "products" ? <><form onSubmit={submit} className="card mt-8 grid gap-4 p-6 sm:grid-cols-2"><h2 className="text-xl font-bold sm:col-span-2">{editing ? "Edit product" : "Add product"}</h2>{[["name","Name"],["category","Category"],["price","Price"],["stock","Stock"],["image","Image URL"]].map(([key,label]) => <label key={key} className="text-sm font-medium">{label}<input required type={key === "price" || key === "stock" ? "number" : "text"} min={key === "price" ? "1" : key === "stock" ? "0" : undefined} className="mt-1 w-full" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}<label className="text-sm font-medium sm:col-span-2">Description<textarea required minLength={10} rows={3} className="mt-1 w-full" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label><button className="btn-primary sm:col-span-2">{editing ? "Save changes" : "Add product"}</button></form><div className="mt-8 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b"><tr><th className="p-3">Product</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead><tbody>{products.map(p => <tr key={p.id} className="border-b"><td className="p-3 font-medium">{p.name}</td><td>{rupees(p.price)}</td><td>{p.stock}</td><td><button onClick={() => edit(p)} className="mr-3 text-accent">Edit</button><button onClick={() => remove(p.id)} className="text-red-600">Delete</button></td></tr>)}</tbody></table></div></>
      : <div className="mt-8 space-y-4">{orders.map(order => <div key={order.id} className="card p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-bold">Order #{order.id} · {order.email}</p><p className="text-sm text-slate-500">{order.name} · {order.phone}</p><p className="mt-1 text-sm text-slate-500">{order.address}</p></div><select value={order.status} onChange={e => updateStatus(order.id, e.target.value)}>{["Placed","Processing","Shipped","Delivered","Cancelled"].map(s => <option key={s}>{s}</option>)}</select></div><p className="mt-4 font-bold">Total: {rupees(order.total)}</p></div>)}</div>}
  </main>;
}

export default App;
