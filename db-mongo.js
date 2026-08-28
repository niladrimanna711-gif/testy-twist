// db-mongo.js — MongoDB Atlas backed database (used automatically when MONGODB_URI env var is set)
const { MongoClient } = require("mongodb");

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || "testy_twist";

const client = new MongoClient(uri);
let dbHandle = null;
let connecting = null;

async function getDb() {
  if (dbHandle) return dbHandle;
  if (!connecting) {
    connecting = client.connect().then(() => {
      dbHandle = client.db(dbName);
      return dbHandle;
    });
  }
  return connecting;
}

async function nextId(table) {
  const database = await getDb();
  const result = await database.collection("counters").findOneAndUpdate(
    { _id: table },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  const doc = result && result.value !== undefined ? result.value : result;
  return doc.seq;
}

function stripMongoId(doc) {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return rest;
}

async function getAdmin() {
  const database = await getDb();
  let admin = await database.collection("settings_admin").findOne({ _id: "admin" });
  if (!admin) {
    admin = { _id: "admin", username: "admin", passwordHash: null, passwordPlainFallback: "admin123" };
    await database.collection("settings_admin").insertOne(admin);
  }
  return admin;
}

async function setAdminPassword(hash) {
  const database = await getDb();
  await database.collection("settings_admin").updateOne(
    { _id: "admin" },
    { $set: { passwordHash: hash, passwordPlainFallback: null } },
    { upsert: true }
  );
}

async function getSettings() {
  const database = await getDb();
  let settings = await database.collection("settings_store").findOne({ _id: "main" });
  if (!settings) {
    settings = {
      _id: "main",
      restaurant_name: "Testy Twist",
      delivery_charge: 40,
      minimum_order: 150,
      contact_phone: "",
      address: "",
      opening_hours: "11:00 AM – 10:30 PM",
      upi_id: "",
    };
    await database.collection("settings_store").insertOne(settings);
  }
  return stripMongoId(settings);
}

async function updateSettings(fields) {
  const database = await getDb();
  await database.collection("settings_store").updateOne({ _id: "main" }, { $set: fields }, { upsert: true });
  return getSettings();
}

async function getAll(table, filterFn) {
  const database = await getDb();
  const rows = await database.collection(table).find({}).toArray();
  const cleaned = rows.map(stripMongoId);
  const filtered = filterFn ? cleaned.filter(filterFn) : cleaned;
  return filtered.slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id);
}

async function getById(table, id) {
  const database = await getDb();
  const row = await database.collection(table).findOne({ id: Number(id) });
  return row ? stripMongoId(row) : null;
}

async function insert(table, fields) {
  const database = await getDb();
  const id = await nextId(table);
  const row = { id, created_at: new Date().toISOString(), ...fields };
  await database.collection(table).insertOne({ ...row });
  return row;
}

async function update(table, id, fields) {
  const database = await getDb();
  await database.collection(table).updateOne({ id: Number(id) }, { $set: { ...fields, updated_at: new Date().toISOString() } });
  return getById(table, id);
}

async function remove(table, id) {
  const database = await getDb();
  const result = await database.collection(table).deleteOne({ id: Number(id) });
  return result.deletedCount > 0;
}

async function reorder(table, orderedIds) {
  const database = await getDb();
  await Promise.all(
    orderedIds.map((id, index) => database.collection(table).updateOne({ id: Number(id) }, { $set: { sort_order: index + 1 } }))
  );
  return getAll(table);
}

async function deleteCategoryCascade(categoryId) {
  const database = await getDb();
  await database.collection("menu_items").deleteMany({ category_id: Number(categoryId) });
  await database.collection("categories").deleteOne({ id: Number(categoryId) });
}

async function findCustomerByEmail(email) {
  const database = await getDb();
  const row = await database.collection("customers").findOne({ email: String(email).toLowerCase() });
  return row ? stripMongoId(row) : null;
}

async function ensureDefaultCategories() {
  const database = await getDb();
  const defaults = ["Starters", "Main Course", "Desserts", "Drinks"];
  for (let i = 0; i < defaults.length; i++) {
    const name = defaults[i];
    const exists = await database.collection("categories").findOne({ name });
    if (!exists) {
      const id = await nextId("categories");
      await database.collection("categories").insertOne({ id, name, sort_order: i + 1, created_at: new Date().toISOString() });
    }
  }
}

async function ensureDb() {
  await getDb();
  await ensureDefaultCategories();
  console.log("Connected to MongoDB Atlas — database ready.");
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
