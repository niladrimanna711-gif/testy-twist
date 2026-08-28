// public/admin/js/admin.js — Admin Panel logic

let categories = [];
let items = [];
let orders = [];

async function api(url, opts = {}) {
  const res = await fetch(url, { credentials: "same-origin", ...opts });
  let data;
  try { data = await res.json(); } catch { data = { success: false, error: "Server error" }; }
  if (res.status === 401) showLogin();
  return data;
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2200);
}
function showError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.add("show");
}
function clearError(id) {
  const el = document.getElementById(id);
  el.textContent = "";
  el.classList.remove("show");
}
function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

document.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => closeModal(btn.dataset.close)));
document.querySelectorAll(".modal-overlay").forEach((overlay) => {
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });
});

// ================= AUTH =================

function showLogin() {
  document.getElementById("loginScreen").style.display = "flex";
  document.getElementById("adminShell").style.display = "none";
}
function showDashboard(username) {
  document.getElementById("loginScreen").style.display = "none";
  document.getElementById("adminShell").style.display = "flex";
  document.getElementById("whoAmI").textContent = `Logged in: ${username}`;
  loadCategories();
  loadItems();
  loadOrders();
  loadSettings();
  loadCustomers();
}

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError("loginError");
  const username = document.getElementById("loginUsername").value;
  const password = document.getElementById("loginPassword").value;
  const result = await api("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (result.success) showDashboard(username);
  else showError("loginError", result.error || "Login failed");
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" });
  showLogin();
});

async function checkAuth() {
  const result = await api("/api/admin/me");
  if (result.loggedIn) showDashboard(result.username);
  else showLogin();
}

// ================= NAVIGATION =================

document.querySelectorAll(".nav-item[data-view]").forEach((item) => {
  item.addEventListener("click", () => {
    const view = item.dataset.view;
    if (view === "site") { window.open("/", "_blank"); return; }
    switchView(view);
  });
});

function switchView(view) {
  document.querySelectorAll(".nav-item[data-view]").forEach((n) => n.classList.remove("active"));
  const nav = document.querySelector(`.nav-item[data-view="${view}"]`);
  if (nav) nav.classList.add("active");
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  const map = { orders: "view-orders", menu: "view-menu", categories: "view-categories", customers: "view-customers", settings: "view-settings" };
  document.getElementById(map[view]).classList.add("active");
  document.getElementById("sidebar").classList.remove("open");
}

document.getElementById("mobileMenuBtn").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

// ================= CATEGORIES =================

async function loadCategories() {
  const result = await api("/api/categories");
  categories = result.data || [];
  renderCategoryList();
  renderCategorySelect();
}

function renderCategoryList() {
  const el = document.getElementById("categoryList");
  if (categories.length === 0) {
    el.innerHTML = `<div class="empty-hint">No categories yet.</div>`;
    return;
  }
  el.innerHTML = categories
    .map(
      (cat) => `
    <div class="row-card">
      <div class="row-info">
        <div class="title">${cat.name}</div>
        <div class="sub">${items.filter((i) => i.category_id === cat.id).length} items</div>
      </div>
      <div class="row-actions">
        <button class="btn btn-ghost btn-sm" data-edit-cat="${cat.id}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-cat="${cat.id}">Delete</button>
      </div>
    </div>`
    )
    .join("");
  el.querySelectorAll("[data-edit-cat]").forEach((btn) => btn.addEventListener("click", () => openCategoryModal(Number(btn.dataset.editCat))));
  el.querySelectorAll("[data-del-cat]").forEach((btn) => btn.addEventListener("click", () => deleteCategory(Number(btn.dataset.delCat))));
}

function renderCategorySelect() {
  const select = document.getElementById("itemCategory");
  select.innerHTML = `<option value="">— No category —</option>` + categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
}

function openCategoryModal(id) {
  clearError("categoryModalError");
  document.getElementById("categoryForm").reset();
  document.getElementById("categoryId").value = "";
  if (id) {
    const cat = categories.find((c) => c.id === id);
    document.getElementById("categoryModalTitle").textContent = "Edit Category";
    document.getElementById("categoryId").value = cat.id;
    document.getElementById("categoryName").value = cat.name;
  } else {
    document.getElementById("categoryModalTitle").textContent = "Add Category";
  }
  openModal("categoryModal");
}

document.getElementById("addCategoryBtn").addEventListener("click", () => openCategoryModal(null));

document.getElementById("categoryForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError("categoryModalError");
  const id = document.getElementById("categoryId").value;
  const payload = { name: document.getElementById("categoryName").value };
  const result = await api(id ? `/api/categories/${id}` : "/api/categories", {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (result.success) {
    closeModal("categoryModal");
    showToast(id ? "Category updated" : "Category added");
    loadCategories();
  } else {
    showError("categoryModalError", result.error || "Something went wrong");
  }
});

async function deleteCategory(id) {
  if (!confirm("Deleting this category will also delete all its menu items. Are you sure?")) return;
  const result = await api(`/api/categories/${id}`, { method: "DELETE" });
  if (result.success) { showToast("Category deleted"); loadCategories(); loadItems(); }
}

// ================= MENU ITEMS =================

async function loadItems() {
  const result = await api("/api/menu-items");
  items = result.data || [];
  renderItemList();
  renderCategoryList();
}

function renderItemList() {
  const el = document.getElementById("itemList");
  if (items.length === 0) {
    el.innerHTML = `<div class="empty-hint">No menu items yet. Click "+ Add Item" to get started.</div>`;
    return;
  }
  el.innerHTML = items
    .map((item) => {
      const cat = categories.find((c) => c.id === item.category_id);
      const thumb = item.image ? `<img src="${item.image}" />` : "NO IMG";
      return `
      <div class="row-card">
        <div class="row-thumb">${thumb}</div>
        <div class="row-info">
          <div class="title">${item.name} ${item.is_special ? "⭐" : ""} ${!item.available ? "🚫" : ""}</div>
          <div class="sub">${cat ? cat.name : "No category"} · ₹${item.price}</div>
        </div>
        <div class="row-actions">
          <button class="btn btn-ghost btn-sm" data-toggle-avail="${item.id}">${item.available ? "Mark Sold Out" : "Mark Available"}</button>
          <button class="btn btn-ghost btn-sm" data-edit-item="${item.id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-del-item="${item.id}">Delete</button>
        </div>
      </div>`;
    })
    .join("");

  el.querySelectorAll("[data-edit-item]").forEach((btn) => btn.addEventListener("click", () => openItemModal(Number(btn.dataset.editItem))));
  el.querySelectorAll("[data-del-item]").forEach((btn) => btn.addEventListener("click", () => deleteItem(Number(btn.dataset.delItem))));
  el.querySelectorAll("[data-toggle-avail]").forEach((btn) =>
    btn.addEventListener("click", () => toggleAvailability(Number(btn.dataset.toggleAvail)))
  );
}

function openItemModal(id) {
  clearError("itemModalError");
  const form = document.getElementById("itemForm");
  form.reset();
  document.getElementById("itemId").value = "";
  renderCategorySelect();
  if (id) {
    const item = items.find((i) => i.id === id);
    document.getElementById("itemModalTitle").textContent = "Edit Item";
    document.getElementById("itemId").value = item.id;
    document.getElementById("itemName").value = item.name;
    document.getElementById("itemDescription").value = item.description || "";
    document.getElementById("itemPrice").value = item.price;
    document.getElementById("itemCategory").value = item.category_id || "";
    document.getElementById("itemImageUrl").value = item.image && !item.image.startsWith("/uploads") ? item.image : "";
    document.getElementById("itemSpecial").checked = !!item.is_special;
    document.getElementById("itemAvailable").checked = item.available !== false;
  } else {
    document.getElementById("itemModalTitle").textContent = "Add Item";
    document.getElementById("itemAvailable").checked = true;
  }
  openModal("itemModal");
}

document.getElementById("addItemBtn").addEventListener("click", () => openItemModal(null));

document.getElementById("itemForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError("itemModalError");
  const id = document.getElementById("itemId").value;

  const formData = new FormData();
  formData.append("name", document.getElementById("itemName").value);
  formData.append("description", document.getElementById("itemDescription").value);
  formData.append("price", document.getElementById("itemPrice").value);
  formData.append("category_id", document.getElementById("itemCategory").value);
  formData.append("is_special", document.getElementById("itemSpecial").checked);
  formData.append("available", document.getElementById("itemAvailable").checked);
  formData.append("image_url", document.getElementById("itemImageUrl").value);
  const file = document.getElementById("itemImageFile").files[0];
  if (file) formData.append("image", file);

  const result = await api(id ? `/api/menu-items/${id}` : "/api/menu-items", { method: id ? "PUT" : "POST", body: formData });
  if (result.success) {
    closeModal("itemModal");
    showToast(id ? "Item updated" : "Item added");
    loadItems();
  } else {
    showError("itemModalError", result.error || "Something went wrong");
  }
});

async function deleteItem(id) {
  if (!confirm("Delete this menu item?")) return;
  const result = await api(`/api/menu-items/${id}`, { method: "DELETE" });
  if (result.success) { showToast("Item deleted"); loadItems(); }
}

async function toggleAvailability(id) {
  const item = items.find((i) => i.id === id);
  const formData = new FormData();
  formData.append("available", !item.available);
  const result = await api(`/api/menu-items/${id}`, { method: "PUT", body: formData });
  if (result.success) { showToast(item.available ? "Marked sold out" : "Marked available"); loadItems(); }
}

// ================= ORDERS =================

const STATUS_FLOW = ["pending", "confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"];
const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

async function loadOrders() {
  const result = await api("/api/orders");
  orders = result.data || [];
  renderOrderStats();
  renderOrderList();
}

function renderOrderStats() {
  const el = document.getElementById("orderStats");
  const active = orders.filter((o) => !["delivered", "cancelled"].includes(o.status)).length;
  const today = new Date().toDateString();
  const todayOrders = orders.filter((o) => new Date(o.created_at).toDateString() === today);
  const todaySales = todayOrders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + o.total, 0);

  el.innerHTML = `
    <div class="stat-card"><div class="num">${active}</div><div class="label">Active Orders</div></div>
    <div class="stat-card"><div class="num">${todayOrders.length}</div><div class="label">Orders Today</div></div>
    <div class="stat-card"><div class="num">₹${todaySales.toFixed(0)}</div><div class="label">Sales Today</div></div>
  `;
}

function renderOrderList() {
  const el = document.getElementById("ordersList");
  if (orders.length === 0) {
    el.innerHTML = `<div class="empty-hint">No orders yet.</div>`;
    return;
  }
  el.innerHTML = orders
    .map((o) => {
      const itemsHtml = o.items.map((it) => `<div><span>${it.name} × ${it.qty}</span><span>₹${it.price * it.qty}</span></div>`).join("");
      const time = new Date(o.created_at).toLocaleString();
      const statusOptions = STATUS_FLOW.map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${STATUS_LABELS[s]}</option>`).join("");
      return `
      <div class="order-card">
        <div class="order-card-head">
          <div>
            <div class="oname">${o.customer_name}</div>
            <div class="oid">#${String(o.id).padStart(4, "0")} · ${time}</div>
          </div>
          <span class="order-status-badge status-${o.status}">${STATUS_LABELS[o.status]}</span>
        </div>
        <div class="order-meta">
          📞 ${o.phone} · ${o.order_type === "delivery" ? "🚴 Delivery" : "🏠 Pickup"} · ${o.payment_method === "phonepe" ? "📱 PhonePe" : "💵 COD"}
          ${o.address ? `<br>📍 ${o.address}` : ""}
          ${o.notes ? `<br>📝 ${o.notes}` : ""}
        </div>
        <div class="order-items-list">${itemsHtml}</div>
        <div class="order-total-row"><span>Total</span><span>₹${o.total}</span></div>
        <select class="status-select" data-order-id="${o.id}">${statusOptions}</select>
      </div>`;
    })
    .join("");

  el.querySelectorAll(".status-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const id = sel.dataset.orderId;
      const result = await api(`/api/orders/${id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: sel.value }),
      });
      if (result.success) { showToast("Order status updated"); loadOrders(); }
    });
  });
}

document.getElementById("refreshOrdersBtn").addEventListener("click", loadOrders);

// ================= CUSTOMERS =================

async function loadCustomers() {
  const result = await api("/api/customers");
  const customers = result.data || [];
  const el = document.getElementById("customerList");
  if (customers.length === 0) {
    el.innerHTML = `<div class="empty-hint">No customers have signed up yet.</div>`;
    return;
  }
  el.innerHTML = customers
    .map(
      (c) => `
      <div class="row-card">
        <div class="row-info">
          <div class="title">${c.name}</div>
          <div class="sub">${c.email}${c.phone ? " · " + c.phone : ""}</div>
        </div>
        <div class="row-tag">${c.created_at ? new Date(c.created_at).toLocaleDateString() : ""}</div>
        <div class="row-actions">
          <button class="btn btn-danger btn-sm" data-del-customer="${c.id}">Remove</button>
        </div>
      </div>`
    )
    .join("");

  el.querySelectorAll("[data-del-customer]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!confirm("Remove this customer's account?")) return;
      await api(`/api/customers/${btn.dataset.delCustomer}`, { method: "DELETE" });
      showToast("Customer removed");
      loadCustomers();
    })
  );
}

// ================= SETTINGS =================

async function loadSettings() {
  const result = await api("/api/settings");
  const s = result.data || {};
  document.getElementById("stRestaurantName").value = s.restaurant_name || "";
  document.getElementById("stContactPhone").value = s.contact_phone || "";
  document.getElementById("stAddress").value = s.address || "";
  document.getElementById("stOpeningHours").value = s.opening_hours || "";
  document.getElementById("stDeliveryCharge").value = s.delivery_charge || 0;
  document.getElementById("stMinimumOrder").value = s.minimum_order || 0;
  document.getElementById("stUpiId").value = s.upi_id || "";
}

document.getElementById("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError("settingsError");
  const payload = {
    restaurant_name: document.getElementById("stRestaurantName").value,
    contact_phone: document.getElementById("stContactPhone").value,
    address: document.getElementById("stAddress").value,
    opening_hours: document.getElementById("stOpeningHours").value,
    delivery_charge: document.getElementById("stDeliveryCharge").value,
    minimum_order: document.getElementById("stMinimumOrder").value,
    upi_id: document.getElementById("stUpiId").value,
  };
  const result = await api("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (result.success) showToast("Settings saved");
  else showError("settingsError", result.error || "Something went wrong");
});

document.getElementById("changePasswordForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError("pwError");
  const newPassword = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  if (newPassword !== confirmPassword) return showError("pwError", "Passwords do not match");
  const result = await api("/api/admin/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ newPassword }),
  });
  if (result.success) { showToast("Password updated"); document.getElementById("changePasswordForm").reset(); }
  else showError("pwError", result.error || "Something went wrong");
});

// ================= INIT =================
checkAuth();
