// public/js/cart.js — shopping cart state (persisted to sessionStorage so a refresh doesn't lose it)

const CART = {
  items: {}, // { itemId: { id, name, price, qty } }

  load() {
    try {
      const raw = sessionStorage.getItem("tt_cart");
      this.items = raw ? JSON.parse(raw) : {};
    } catch {
      this.items = {};
    }
  },

  save() {
    sessionStorage.setItem("tt_cart", JSON.stringify(this.items));
    document.dispatchEvent(new CustomEvent("cart:change"));
  },

  add(item) {
    const existing = this.items[item.id];
    if (existing) existing.qty += 1;
    else this.items[item.id] = { id: item.id, name: item.name, price: item.price, qty: 1 };
    this.save();
  },

  decrement(id) {
    const existing = this.items[id];
    if (!existing) return;
    existing.qty -= 1;
    if (existing.qty <= 0) delete this.items[id];
    this.save();
  },

  remove(id) {
    delete this.items[id];
    this.save();
  },

  clear() {
    this.items = {};
    this.save();
  },

  getQty(id) {
    return this.items[id] ? this.items[id].qty : 0;
  },

  list() {
    return Object.values(this.items);
  },

  totalCount() {
    return this.list().reduce((sum, i) => sum + i.qty, 0);
  },

  subtotal() {
    return this.list().reduce((sum, i) => sum + i.qty * i.price, 0);
  },
};

CART.load();
