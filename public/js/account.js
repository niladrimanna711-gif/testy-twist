// public/js/account.js — customer login/register (optional; guest checkout is still allowed)

const ACCOUNT = {
  customer: null,

  async fetchMe() {
    try {
      const res = await fetch("/api/customer/me");
      const data = await res.json();
      this.customer = data.loggedIn ? data.data : null;
    } catch {
      this.customer = null;
    }
    this.renderAccountArea();
    return this.customer;
  },

  renderAccountArea() {
    const el = document.getElementById("accountArea");
    if (!el) return;
    if (this.customer) {
      const initial = this.customer.name.trim().charAt(0).toUpperCase();
      el.innerHTML = `
        <div class="account-pill">
          <span class="avatar">${initial}</span>
          <span>${this.customer.name.split(" ")[0]}</span>
        </div>
      `;
    } else {
      el.innerHTML = `<button class="account-btn" id="openAuthBtn">Login</button>`;
      document.getElementById("openAuthBtn").addEventListener("click", () => this.openModal("login"));
    }
  },

  openModal(tab) {
    document.getElementById("authModalOverlay").classList.add("open");
    this.switchTab(tab || "login");
  },
  closeModal() {
    document.getElementById("authModalOverlay").classList.remove("open");
    document.getElementById("authError").classList.remove("show");
  },
  switchTab(tab) {
    document.querySelectorAll(".auth-tabs button").forEach((b) => b.classList.remove("active"));
    document.querySelector(`.auth-tabs button[data-auth-tab="${tab}"]`).classList.add("active");
    document.getElementById("authLoginForm").style.display = tab === "login" ? "block" : "none";
    document.getElementById("authRegisterForm").style.display = tab === "register" ? "block" : "none";
    document.getElementById("authError").classList.remove("show");
  },
  showError(msg) {
    const el = document.getElementById("authError");
    el.textContent = msg;
    el.classList.add("show");
  },

  init() {
    const overlay = document.getElementById("authModalOverlay");
    if (!overlay) return;

    document.getElementById("authCloseBtn").addEventListener("click", () => this.closeModal());
    overlay.addEventListener("click", (e) => { if (e.target === overlay) this.closeModal(); });
    document.querySelectorAll(".auth-tabs button").forEach((btn) => {
      btn.addEventListener("click", () => this.switchTab(btn.dataset.authTab));
    });

    document.getElementById("authLoginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value;
      const password = document.getElementById("loginPassword").value;
      const res = await fetch("/api/customer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (data.success) {
        this.customer = data.data;
        this.closeModal();
        this.renderAccountArea();
        document.dispatchEvent(new CustomEvent("account:change"));
      } else {
        this.showError(data.error || "Login failed");
      }
    });

    document.getElementById("authRegisterForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("regName").value;
      const email = document.getElementById("regEmail").value;
      const phone = document.getElementById("regPhone").value;
      const password = document.getElementById("regPassword").value;
      const res = await fetch("/api/customer/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password }),
      });
      const data = await res.json();
      if (data.success) {
        this.customer = data.data;
        this.closeModal();
        this.renderAccountArea();
        document.dispatchEvent(new CustomEvent("account:change"));
      } else {
        this.showError(data.error || "Registration failed");
      }
    });

    this.fetchMe();
  },
};

document.addEventListener("DOMContentLoaded", () => ACCOUNT.init());
