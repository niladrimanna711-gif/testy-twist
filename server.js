const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const session = require("express-session");
const bcrypt = require("bcryptjs");

const db = require("./db");

// Safety net: make sure upload folder exists (in case git/hosting didn't preserve it)
const thumbsDir = path.join(__dirname, "uploads", "thumbnails");
if (!fs.existsSync(thumbsDir)) fs.mkdirSync(thumbsDir, { recursive: true });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: "testy-twist-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 },
  })
);

// Never cache HTML pages — prevents "I updated the site but it still looks old" issues.
app.use((req, res, next) => {
  if (req.path === "/" || req.path.endsWith(".html")) {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
  }
  next();
});

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ---------- Multer (Cloudinary when configured, else local disk) ----------
const useCloudinary = !!(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

let storage;
if (useCloudinary) {
  const cloudinary = require("cloudinary").v2;
  const { CloudinaryStorage } = require("multer-storage-cloudinary");
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  storage = new CloudinaryStorage({
    cloudinary,
    params: async () => ({
      folder: "testy-twist/menu",
      resource_type: "image",
      public_id: `${Date.now()}-${Math.round(Math.random() * 1e9)}`,
    }),
  });
  console.log("Image uploads: using Cloudinary (durable storage).");
} else {
  storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, thumbsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  });
  console.log("Image uploads: using local disk (not durable on free hosting — set CLOUDINARY_* env vars for permanent storage).");
}

const upload = multer({ storage, limits: { fileSize: 15 * 1024 * 1024 } });

function uploadedFileUrl(req) {
  if (!req.file) return null;
  if (useCloudinary) return req.file.path;
  return `/uploads/thumbnails/${req.file.filename}`;
}

// ---------- Auth middleware ----------
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ success: false, error: "Admin login required" });
}

function requireCustomer(req, res, next) {
  if (req.session && req.session.customerId) return next();
  return res.status(401).json({ success: false, error: "Please login or create an account to place an order" });
}

// ================= ADMIN AUTH =================

app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    const admin = await db.getAdmin();
    if (username !== admin.username) {
      return res.status(401).json({ success: false, error: "Invalid username or password" });
    }
    let valid = false;
    if (admin.passwordHash) valid = await bcrypt.compare(password, admin.passwordHash);
    else valid = password === admin.passwordPlainFallback;
    if (!valid) return res.status(401).json({ success: false, error: "Invalid username or password" });

    req.session.isAdmin = true;
    req.session.username = username;
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post("/api/admin/logout", (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get("/api/admin/me", (req, res) => {
  if (req.session && req.session.isAdmin) {
    return res.json({ success: true, loggedIn: true, username: req.session.username });
  }
  res.json({ success: true, loggedIn: false });
});

app.post("/api/admin/change-password", requireAdmin, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ success: false, error: "Password must be at least 6 characters" });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await db.setAdminPassword(hash);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= CUSTOMER AUTH (optional accounts) =================

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

app.post("/api/customer/register", async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ success: false, error: "Name is required" });
    if (!isValidEmail(email)) return res.status(400).json({ success: false, error: "Please enter a valid email" });
    if (!password || password.length < 6) return res.status(400).json({ success: false, error: "Password must be at least 6 characters" });
    if (await db.findCustomerByEmail(email)) return res.status(409).json({ success: false, error: "An account with this email already exists" });

    const passwordHash = await bcrypt.hash(password, 10);
    const customer = await db.insert("customers", {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone || "",
      passwordHash,
      addresses: [],
    });
    req.session.customerId = customer.id;
    res.status(201).json({ success: true, data: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post("/api/customer/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const customer = await db.findCustomerByEmail(email || "");
    if (!customer) return res.status(401).json({ success: false, error: "Invalid email or password" });
    const valid = await bcrypt.compare(password || "", customer.passwordHash);
    if (!valid) return res.status(401).json({ success: false, error: "Invalid email or password" });
    req.session.customerId = customer.id;
    res.json({ success: true, data: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post("/api/customer/logout", (req, res) => {
  if (req.session) req.session.customerId = null;
  res.json({ success: true });
});

app.get("/api/customer/me", async (req, res) => {
  if (req.session && req.session.customerId) {
    const customer = await db.getById("customers", req.session.customerId);
    if (customer) {
      return res.json({ success: true, loggedIn: true, data: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone } });
    }
  }
  res.json({ success: true, loggedIn: false });
});

// ================= SETTINGS (restaurant info) =================

app.get("/api/settings", async (req, res) => {
  try {
    res.json({ success: true, data: await db.getSettings() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/settings", requireAdmin, async (req, res) => {
  try {
    const { restaurant_name, delivery_charge, minimum_order, contact_phone, address, opening_hours, upi_id } = req.body;
    const fields = {};
    if (restaurant_name !== undefined) fields.restaurant_name = restaurant_name;
    if (delivery_charge !== undefined) fields.delivery_charge = Number(delivery_charge) || 0;
    if (minimum_order !== undefined) fields.minimum_order = Number(minimum_order) || 0;
    if (contact_phone !== undefined) fields.contact_phone = contact_phone;
    if (address !== undefined) fields.address = address;
    if (opening_hours !== undefined) fields.opening_hours = opening_hours;
    if (upi_id !== undefined) fields.upi_id = upi_id;
    res.json({ success: true, data: await db.updateSettings(fields) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= CATEGORIES =================

app.get("/api/categories", async (req, res) => {
  try {
    res.json({ success: true, data: await db.getAll("categories") });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post("/api/categories", requireAdmin, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ success: false, error: "Category name is required" });
    const existing = await db.getAll("categories");
    const row = await db.insert("categories", { name: name.trim(), sort_order: existing.length + 1 });
    res.status(201).json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/categories/:id", requireAdmin, async (req, res) => {
  try {
    const row = await db.update("categories", req.params.id, { name: req.body.name });
    if (!row) return res.status(404).json({ success: false, error: "Category not found" });
    res.json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.delete("/api/categories/:id", requireAdmin, async (req, res) => {
  try {
    await db.deleteCategoryCascade(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/categories/reorder", requireAdmin, async (req, res) => {
  try {
    res.json({ success: true, data: await db.reorder("categories", req.body.order) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= MENU ITEMS =================

app.get("/api/menu-items", async (req, res) => {
  try {
    const { category_id } = req.query;
    const filterFn = category_id ? (m) => m.category_id === Number(category_id) : undefined;
    res.json({ success: true, data: await db.getAll("menu_items", filterFn) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post("/api/menu-items", requireAdmin, upload.single("image"), async (req, res) => {
  try {
    const { name, description = "", price, category_id, is_special } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ success: false, error: "Item name is required" });
    if (!price || isNaN(Number(price))) return res.status(400).json({ success: false, error: "Valid price is required" });

    const existing = await db.getAll("menu_items");
    const image = req.file ? uploadedFileUrl(req) : req.body.image_url || "";

    const row = await db.insert("menu_items", {
      name: name.trim(),
      description,
      price: Number(price),
      category_id: category_id ? Number(category_id) : null,
      image,
      available: true,
      is_special: is_special === "true" || is_special === true,
      sort_order: existing.length + 1,
    });
    res.status(201).json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/menu-items/:id", requireAdmin, upload.single("image"), async (req, res) => {
  try {
    const { name, description, price, category_id, is_special, available, image_url } = req.body;
    const fields = {};
    if (name !== undefined) fields.name = name;
    if (description !== undefined) fields.description = description;
    if (price !== undefined) fields.price = Number(price);
    if (category_id !== undefined) fields.category_id = category_id ? Number(category_id) : null;
    if (is_special !== undefined) fields.is_special = is_special === "true" || is_special === true;
    if (available !== undefined) fields.available = available === "true" || available === true;
    if (req.file) fields.image = uploadedFileUrl(req);
    else if (image_url) fields.image = image_url;

    const row = await db.update("menu_items", req.params.id, fields);
    if (!row) return res.status(404).json({ success: false, error: "Item not found" });
    res.json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.delete("/api/menu-items/:id", requireAdmin, async (req, res) => {
  try {
    await db.remove("menu_items", req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/menu-items/reorder", requireAdmin, async (req, res) => {
  try {
    res.json({ success: true, data: await db.reorder("menu_items", req.body.order) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= ORDERS =================

app.post("/api/orders", requireCustomer, async (req, res) => {
  try {
    const { customer_name, phone, address, order_type, payment_method, items, notes } = req.body;

    if (!customer_name || !customer_name.trim()) return res.status(400).json({ success: false, error: "Name is required" });
    if (!phone || !phone.trim()) return res.status(400).json({ success: false, error: "Phone number is required" });
    if (!items || !Array.isArray(items) || items.length === 0) return res.status(400).json({ success: false, error: "Cart is empty" });
    if (order_type === "delivery" && (!address || !address.trim())) {
      return res.status(400).json({ success: false, error: "Delivery address is required" });
    }

    const settings = await db.getSettings();
    const allItems = await db.getAll("menu_items");

    let subtotal = 0;
    const validatedItems = items.map((it) => {
      const menuItem = allItems.find((m) => m.id === Number(it.id));
      if (!menuItem) throw new Error(`Item not found: ${it.id}`);
      const qty = Math.max(1, Number(it.qty) || 1);
      subtotal += menuItem.price * qty;
      return { id: menuItem.id, name: menuItem.name, price: menuItem.price, qty };
    });

    if (subtotal < (settings.minimum_order || 0)) {
      return res.status(400).json({ success: false, error: `Minimum order amount is ₹${settings.minimum_order}` });
    }

    const deliveryCharge = order_type === "delivery" ? settings.delivery_charge || 0 : 0;
    const total = subtotal + deliveryCharge;

    const order = await db.insert("orders", {
      customer_id: req.session.customerId,
      customer_name: customer_name.trim(),
      phone: phone.trim(),
      address: address || "",
      order_type: order_type === "pickup" ? "pickup" : "delivery",
      payment_method: payment_method === "phonepe" ? "phonepe" : "cod",
      payment_status: "pending",
      items: validatedItems,
      subtotal,
      delivery_charge: deliveryCharge,
      total,
      notes: notes || "",
      status: "pending",
    });

    res.status(201).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get("/api/orders", requireAdmin, async (req, res) => {
  try {
    const orders = await db.getAll("orders");
    res.json({ success: true, data: orders.slice().reverse() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get("/api/orders/mine", async (req, res) => {
  try {
    if (!req.session || !req.session.customerId) return res.json({ success: true, data: [] });
    const orders = await db.getAll("orders", (o) => o.customer_id === req.session.customerId);
    res.json({ success: true, data: orders.slice().reverse() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/orders/:id/status", requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ["pending", "confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"];
    if (!validStatuses.includes(status)) return res.status(400).json({ success: false, error: "Invalid status" });
    const row = await db.update("orders", req.params.id, { status });
    if (!row) return res.status(404).json({ success: false, error: "Order not found" });
    res.json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.put("/api/orders/:id/payment-status", requireAdmin, async (req, res) => {
  try {
    const { payment_status } = req.body;
    const row = await db.update("orders", req.params.id, { payment_status });
    if (!row) return res.status(404).json({ success: false, error: "Order not found" });
    res.json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Admin: view registered customers
app.get("/api/customers", requireAdmin, async (req, res) => {
  try {
    const customers = await db.getAll("customers");
    const cleaned = customers.map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, created_at: c.created_at }));
    res.json({ success: true, data: cleaned });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.delete("/api/customers/:id", requireAdmin, async (req, res) => {
  try {
    await db.remove("customers", req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ================= HEALTH =================
app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "Testy Twist backend is running" });
});

// ================= Page routes =================
app.get("/admin", (req, res) => res.sendFile(path.join(__dirname, "public", "admin", "index.html")));
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

Promise.resolve(db.ensureDb())
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Testy Twist running at http://127.0.0.1:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to start: database connection error.");
    console.error(err.message);
    process.exit(1);
  });
