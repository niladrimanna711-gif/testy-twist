// public/js/main.js — homepage: menu browsing, cart drawer, checkout

let allCategories = [];
let allItems = [];
let activeCategory = "all";
let searchTerm = "";
let settings = {};

async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  return res.json();
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1800);
}

function money(n) {
  return `₹${Number(n).toFixed(0)}`;
}

// ---------- Category pills ----------
function renderCategoryPills() {
  const el = document.getElementById("categoryPills");
  const pills = [
    `<div class="pill ${activeCategory === "all" ? "active" : ""}" data-cat="all">All</div>`,
    ...allCategories.map(
      (c) => `<div class="pill ${activeCategory === String(c.id) ? "active" : ""}" data-cat="${c.id}">${c.name}</div>`
    ),
  ];
  el.innerHTML = pills.join("");
  el.querySelectorAll(".pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      activeCategory = pill.dataset.cat;
      renderCategoryPills();
      renderMenu();
    });
  });
}

// ---------- Menu ----------
function categoryName(id) {
  const cat = allCategories.find((c) => c.id === id);
  return cat ? cat.name : "Other";
}

function menuItemCard(item) {
  const qty = CART.getQty(item.id);
  const thumb = item.image
    ? `<img src="${item.image}" alt="${item.name}" />`
    : `<div class="no-img">🍲</div>`;
  const special = item.is_special ? `<div class="special-badge">Special</div>` : "";

  let actionHtml;
  if (!item.available) {
    actionHtml = `<span class="unavailable-tag">Sold out</span>`;
  } else if (qty > 0) {
    actionHtml = `
      <div class="qty-stepper" data-id="${item.id}">
        <button data-action="dec">−</button>
        <span>${qty}</span>
        <button data-action="inc">+</button>
      </div>`;
  } else {
    actionHtml = `<button class="add-btn" data-add="${item.id}">Add</button>`;
  }

  return `
    <div class="menu-card">
      <div class="thumb">${thumb}${special}</div>
      <div class="info">
        <h3>${item.name}</h3>
        <p>${item.description || ""}</p>
        <div class="price">${money(item.price)}</div>
      </div>
      <div class="actions">${actionHtml}</div>
    </div>
  `;
}

function renderMenu() {
  const wrap = document.getElementById("menuSections");

  let filtered = allItems;
  if (activeCategory !== "all") filtered = filtered.filter((i) => String(i.category_id) === activeCategory);
  if (searchTerm.trim()) {
    const term = searchTerm.toLowerCase();
    filtered = filtered.filter((i) => i.name.toLowerCase().includes(term) || (i.description || "").toLowerCase().includes(term));
  }

  if (filtered.length === 0) {
    wrap.innerHTML = `<div class="empty-state"><div class="glyph">🍽️</div>No dishes found.</div>`;
    return;
  }

  if (activeCategory !== "all" || searchTerm.trim()) {
    // flat list, no section headers needed
    wrap.innerHTML = `<div class="menu-list">${filtered.map(menuItemCard).join("")}</div>`;
  } else {
    // grouped by category
    const groups = allCategories
      .map((cat) => ({ cat, items: filtered.filter((i) => i.category_id === cat.id) }))
      .filter((g) => g.items.length > 0);
    const uncategorized = filtered.filter((i) => !i.category_id);

    let html = groups
      .map(
        (g) => `
      <div>
        <div class="section-title">${g.cat.name}</div>
        <div class="menu-list">${g.items.map(menuItemCard).join("")}</div>
      </div>`
      )
      .join("");

    if (uncategorized.length > 0) {
      html += `<div><div class="section-title">Other</div><div class="menu-list">${uncategorized.map(menuItemCard).join("")}</div></div>`;
    }
    wrap.innerHTML = html;
  }

  wireMenuEvents();
}

function wireMenuEvents() {
  document.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = allItems.find((i) => i.id === Number(btn.dataset.add));
      if (item) {
        CART.add(item);
        showToast(`${item.name} added to cart`);
      }
    });
  });
  document.querySelectorAll(".qty-stepper").forEach((stepper) => {
    const id = Number(stepper.dataset.id);
    stepper.querySelector('[data-action="inc"]').addEventListener("click", () => {
      const item = allItems.find((i) => i.id === id);
      CART.add(item);
    });
    stepper.querySelector('[data-action="dec"]').addEventListener("click", () => {
      CART.decrement(id);
    });
  });
}

// ---------- Cart drawer ----------
function renderCart() {
  const items = CART.list();
  const count = CART.totalCount();
  const subtotal = CART.subtotal();

  // header badge
  const badge = document.getElementById("cartBadge");
  if (count > 0) {
    badge.style.display = "flex";
    badge.textContent = count;
  } else {
    badge.style.display = "none";
  }

  // floating bar
  const bar = document.getElementById("floatingCartBar");
  if (count > 0) {
    bar.classList.add("show");
    document.getElementById("floatingCartCount").textContent = count;
    document.getElementById("floatingCartTotal").textContent = money(subtotal);
  } else {
    bar.classList.remove("show");
  }

  // drawer body
  const body = document.getElementById("cartBody");
  const footer = document.getElementById("cartFooter");
  if (items.length === 0) {
    body.innerHTML = `<div class="empty-state"><div class="glyph">🛒</div>Your cart is empty.</div>`;
    footer.style.display = "none";
    return;
  }
  footer.style.display = "block";
  body.innerHTML = items
    .map(
      (it) => `
    <div class="cart-item">
      <div class="info">
        <div class="name">${it.name}</div>
        <div class="price">${money(it.price)} × ${it.qty}</div>
      </div>
      <div class="qty-stepper" data-id="${it.id}">
        <button data-action="dec">−</button>
        <span>${it.qty}</span>
        <button data-action="inc">+</button>
      </div>
    </div>`
    )
    .join("");

  body.querySelectorAll(".qty-stepper").forEach((stepper) => {
    const id = Number(stepper.dataset.id);
    stepper.querySelector('[data-action="inc"]').addEventListener("click", () => {
      const item = allItems.find((i) => i.id === id);
      CART.add(item);
    });
    stepper.querySelector('[data-action="dec"]').addEventListener("click", () => {
      CART.decrement(id);
    });
  });

  const deliveryCharge = currentOrderType === "delivery" ? settings.delivery_charge || 0 : 0;
  document.getElementById("cartSubtotal").textContent = money(subtotal);
  document.getElementById("cartDeliveryCharge").textContent = money(deliveryCharge);
  document.getElementById("cartTotal").textContent = money(subtotal + deliveryCharge);
}

function openCart() {
  document.getElementById("cartOverlay").classList.add("open");
  document.getElementById("cartDrawer").classList.add("open");
}
function closeCart() {
  document.getElementById("cartOverlay").classList.remove("open");
  document.getElementById("cartDrawer").classList.remove("open");
}

document.getElementById("cartBtn").addEventListener("click", openCart);
document.getElementById("cartCloseBtn").addEventListener("click", closeCart);
document.getElementById("cartOverlay").addEventListener("click", closeCart);
document.getElementById("floatingCartBar").addEventListener("click", openCart);

// ---------- Checkout ----------
let currentOrderType = "delivery";
let currentPaymentMethod = "cod";

function openCheckout() {
  if (CART.totalCount() === 0) return;
  closeCart();

  if (!ACCOUNT.customer) {
    showToast("Please login or sign up to place your order");
    ACCOUNT.openModal("login");
    pendingCheckoutAfterLogin = true;
    return;
  }

  document.getElementById("checkoutFormWrap").style.display = "block";
  document.getElementById("checkoutSuccessWrap").style.display = "none";
  document.getElementById("checkoutError").classList.remove("show");
  document.getElementById("upiIdDisplay").textContent = settings.upi_id || "our UPI ID";
  updateUpiQr();

  document.getElementById("coName").value = ACCOUNT.customer.name || "";
  document.getElementById("coPhone").value = ACCOUNT.customer.phone || "";

  document.getElementById("checkoutOverlay").classList.add("open");
}

let pendingCheckoutAfterLogin = false;

function updateUpiQr() {
  const img = document.getElementById("upiQrImg");
  if (!settings.upi_id) { img.style.display = "none"; return; }
  const deliveryCharge = currentOrderType === "delivery" ? settings.delivery_charge || 0 : 0;
  const total = CART.subtotal() + deliveryCharge;
  const upiLink = `upi://pay?pa=${encodeURIComponent(settings.upi_id)}&pn=${encodeURIComponent(settings.restaurant_name || "Testy Twist")}&am=${total}&cu=INR`;
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(upiLink)}`;
  img.style.display = "block";
}
function closeCheckout() {
  document.getElementById("checkoutOverlay").classList.remove("open");
}

document.getElementById("goToCheckoutBtn").addEventListener("click", openCheckout);
document.getElementById("checkoutCloseBtn").addEventListener("click", closeCheckout);
document.getElementById("checkoutOverlay").addEventListener("click", (e) => {
  if (e.target.id === "checkoutOverlay") closeCheckout();
});

document.querySelectorAll('[data-order-type]').forEach((opt) => {
  opt.addEventListener("click", () => {
    document.querySelectorAll('[data-order-type]').forEach((o) => o.classList.remove("active"));
    opt.classList.add("active");
    currentOrderType = opt.dataset.orderType;
    document.getElementById("addressField").style.display = currentOrderType === "delivery" ? "block" : "none";
    renderCart();
    updateUpiQr();
  });
});

document.querySelectorAll('[data-payment]').forEach((opt) => {
  opt.addEventListener("click", () => {
    document.querySelectorAll('[data-payment]').forEach((o) => o.classList.remove("active"));
    opt.classList.add("active");
    currentPaymentMethod = opt.dataset.payment;
    document.getElementById("phonepeBox").style.display = currentPaymentMethod === "phonepe" ? "block" : "none";
    if (currentPaymentMethod === "phonepe") updateUpiQr();
  });
});

document.getElementById("checkoutForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("checkoutError");
  errEl.classList.remove("show");

  const payload = {
    customer_name: document.getElementById("coName").value,
    phone: document.getElementById("coPhone").value,
    address: document.getElementById("coAddress").value,
    order_type: currentOrderType,
    payment_method: currentPaymentMethod,
    notes: document.getElementById("coNotes").value,
    items: CART.list().map((i) => ({ id: i.id, qty: i.qty })),
  };

  const btn = document.getElementById("placeOrderBtn");
  btn.disabled = true;
  btn.textContent = "Placing order…";

  const res = await fetchJSON("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  btn.disabled = false;
  btn.textContent = "Place Order";

  if (res.success) {
    document.getElementById("successName").textContent = payload.customer_name;
    document.getElementById("successPhone").textContent = payload.phone;
    document.getElementById("checkoutFormWrap").style.display = "none";
    document.getElementById("checkoutSuccessWrap").style.display = "block";
    CART.clear();
  } else {
    errEl.textContent = res.error || "Something went wrong. Please try again.";
    errEl.classList.add("show");
  }
});

document.getElementById("closeSuccessBtn").addEventListener("click", closeCheckout);

// ---------- Search ----------
document.getElementById("searchInput").addEventListener("input", (e) => {
  searchTerm = e.target.value;
  renderMenu();
});

document.addEventListener("cart:change", renderCart);
document.addEventListener("account:change", () => {
  if (pendingCheckoutAfterLogin && ACCOUNT.customer) {
    pendingCheckoutAfterLogin = false;
    openCheckout();
  }
});

// ---------- Init ----------
async function init() {
  const [catRes, itemRes, settingsRes] = await Promise.all([
    fetchJSON("/api/categories"),
    fetchJSON("/api/menu-items"),
    fetchJSON("/api/settings"),
  ]);
  allCategories = catRes.data || [];
  allItems = itemRes.data || [];
  settings = settingsRes.data || {};

  document.getElementById("restaurantNameHeader").textContent = settings.restaurant_name || "Testy Twist";
  document.getElementById("footerHours").textContent = settings.opening_hours ? `Open: ${settings.opening_hours}` : "";

  renderCategoryPills();
  renderMenu();
  renderCart();
}

init();
