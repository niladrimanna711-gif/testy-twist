// db-file.js — Local JSON-file database. Used automatically when MONGODB_URI is not set
// (e.g. testing in Termux). Zero setup required.
const fs = require("fs");
const path = require("path");

const DB_PATH = path.join(__dirname, "data", "db.json");

function defaultData() {
  return {
    admin: {
      username: "admin",
      passwordHash: null,
      passwordPlainFallback: "admin123",
    },
    settings: {
      restaurant_name: "Testy Twist",
      delivery_charge: 40,
      minimum_order: 150,
      contact_phone: "",
      address: "",
      opening_hours: "11:00 AM – 10:30 PM",
      upi_id: "",
    },
    categories: [],
    menu_items: [],
    orders: [],
    customers: [],
    meta: {
      nextId: { categories: 1, menu_items: 1, orders: 1, customers: 1 },
    },
  };
}

function ensureDb() {
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultData(), null, 2));
    console.log("Database initialized successfully.");
  }
  ensureDefaultCategories();
}

function read() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}

function write(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function nextId(db, table) {
  const id = db.meta.nextId[table] || 1;
  db.meta.nextId[table] = id + 1;
  return id;
}

function ensureDefaultCategories() {
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  const db = JSON.parse(raw);
  if (!db.categories) db.categories = [];
  const defaults = ["Starters", "Main Course", "Desserts", "Drinks"];
  let changed = false;
  defaults.forEach((name, i) => {
    if (!db.categories.some((c) => c.name === name)) {
      const id = nextId(db, "categories");
      db.categories.push({ id, name, sort_order: i + 1, created_at: new Date().toISOString() });
      changed = true;
    }
  });
  if (changed) fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function getAll(table, filterFn) {
  const db = read();
  const rows = db[table] || [];
  const filtered = filterFn ? rows.filter(filterFn) : rows;
  return filtered.slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || (a.id - b.id));
}

function getById(table, id) {
  const db = read();
  return (db[table] || []).find((r) => r.id === Number(id)) || null;
}

function insert(table, fields) {
  const db = read();
  const id = nextId(db, table);
  const row = { id, created_at: new Date().toISOString(), ...fields };
  db[table].push(row);
  write(db);
  return row;
}

function update(table, id, fields) {
  const db = read();
  const idx = db[table].findIndex((r) => r.id === Number(id));
  if (idx === -1) return null;
  db[table][idx] = { ...db[table][idx], ...fields, updated_at: new Date().toISOString() };
  write(db);
  return db[table][idx];
}

function remove(table, id) {
  const db = read();
  const before = db[table].length;
  db[table] = db[table].filter((r) => r.id !== Number(id));
  write(db);
  return db[table].length < before;
}

function reorder(table, orderedIds) {
  const db = read();
  orderedIds.forEach((id, index) => {
    const row = db[table].find((r) => r.id === Number(id));
    if (row) row.sort_order = index + 1;
  });
  write(db);
  return getAll(table);
}

function deleteCategoryCascade(categoryId) {
  const db = read();
  db.menu_items = db.menu_items.filter((m) => m.category_id !== Number(categoryId));
  db.categories = db.categories.filter((c) => c.id !== Number(categoryId));
  write(db);
}

function getAdmin() {
  return read().admin;
}
function setAdminPassword(hash) {
  const db = read();
  db.admin.passwordHash = hash;
  db.admin.passwordPlainFallback = null;
  write(db);
}

function getSettings() {
  return read().settings;
}
function updateSettings(fields) {
  const db = read();
  db.settings = { ...db.settings, ...fields };
  write(db);
  return db.settings;
}

function findCustomerByEmail(email) {
  const db = read();
  return db.customers.find((c) => c.email.toLowerCase() === String(email).toLowerCase()) || null;
}

module.exports = {
  ensureDb,
  getAll,
  getById,
  insert,
  update,
  remove,
  reorder,
  deleteCategoryCascade,
  getAdmin,
  setAdminPassword,
  getSettings,
  updateSettings,
  findCustomerByEmail,
};

if (require.main === module) {
  ensureDb();
  console.log("Database initialized successfully.");
}
