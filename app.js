const initialProducts = [
  { id: 1, name: "گوێگرەوەی بێتەلەسلی", category: "ئەلیکترۆنیات", price: 35000, emoji: "🎧", bg: "#e8e4f6", rating: "4.8", reviews: 124, label: "فرۆشتنی باش" },
  { id: 2, name: "ساعەتی زیرەکی سپۆرت", category: "ئەلیکترۆنیات", price: 48000, emoji: "⌚", bg: "#e2edf0", rating: "4.6", reviews: 86, label: "نوێ" },
  { id: 3, name: "چرای دیکۆری مێز", category: "ماڵ و ژیان", price: 22000, emoji: "💡", bg: "#f8edd9", rating: "4.7", reviews: 53, label: "هەڵبژاردە" },
  { id: 4, name: "فلاسکی گەشتی ستێنلێس", category: "کەلوپەلی ڕۆژانە", price: 18000, emoji: "🥤", bg: "#e0f0e9", rating: "4.5", reviews: 72, label: "" },
  { id: 5, name: "جانتا وەریشی ڕۆژانە", category: "مۆد و جوانکاری", price: 27000, emoji: "👜", bg: "#f3e5e1", rating: "4.8", reviews: 91, label: "فرۆشتنی باش" },
  { id: 6, name: "سپیکەری بلوتوس پۆرتەبڵ", category: "ئەلیکترۆنیات", price: 32000, emoji: "🔊", bg: "#e5e9f4", rating: "4.4", reviews: 48, label: "" },
  { id: 7, name: "گوڵدانی مۆدێرنی دیکۆر", category: "ماڵ و ژیان", price: 16000, emoji: "🪴", bg: "#e5efe3", rating: "4.6", reviews: 37, label: "" },
  { id: 8, name: "عەتری ژنانەی جوان", category: "مۆد و جوانکاری", price: 39000, emoji: "🧴", bg: "#f4e4eb", rating: "4.9", reviews: 105, label: "نوێ" }
];

const config = window.AMAZON_CITY_CONFIG || {};
let supabaseClient = null;
let backendError = "";
let currentAdminId = null;
if (window.supabase && typeof window.supabase.createClient === "function"
  && /^https:\/\//i.test(config.supabaseUrl || "")
  && config.supabasePublishableKey
  && !String(config.supabasePublishableKey).includes("PASTE_")) {
  try {
    supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  } catch (error) {
    backendError = "ڕێکخستنی Supabase دروست نییە.";
    console.error("Could not initialize Supabase.", error);
  }
} else if (config.supabaseUrl || config.supabasePublishableKey) {
  backendError = "بەستەری Supabase یان publishable key هەڵەیە.";
}

let products = supabaseClient ? [] : [...initialProducts];
let currentUser = null;
let activeCategory = "هەموو";
let authMode = "signin";
let pendingIdentity = null;
let toastTimeout;
let searchTimeout;
const cart = new Map();
const productGrid = document.querySelector("#product-grid");
const emptyState = document.querySelector("#empty-state");
const searchInput = document.querySelector("#search-input");
const resultsCount = document.querySelector("#results-count");
const formatPrice = (price) => `${Number(price).toLocaleString("en-US")} د.ع`;

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function safeBackground(value) {
  return /^#[\da-fA-F]{6}$/.test(value || "") ? value : "#edf2f5";
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function setAuthMessage(message, type) {
  const element = document.querySelector("#auth-message");
  element.textContent = message;
  element.className = `auth-message${type ? ` ${type}` : ""}`;
}

function renderProducts() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const visibleProducts = products.filter((product) => {
    const matchesCategory = activeCategory === "هەموو" || product.category === activeCategory;
    const matchesQuery = !query || `${product.name} ${product.category}`.toLocaleLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });

  productGrid.innerHTML = visibleProducts.map((product) => `
    <article class="product-card">
      <div class="product-art" style="--art-bg:${safeBackground(product.bg)}">
        ${product.label ? `<span class="product-label">${escapeHTML(product.label)}</span>` : ""}
        <span class="product-emoji" role="img" aria-label="${escapeHTML(product.name)}">${escapeHTML(product.emoji)}</span>
      </div>
      <div class="product-info">
        <span class="product-category">${escapeHTML(product.category)}</span>
        <h3>${escapeHTML(product.name)}</h3>
        <div class="rating" aria-label="هەڵسەنگاندن ${escapeHTML(product.rating)} لە 5">★★★★★ <small>${escapeHTML(product.rating)} (${Number(product.reviews) || 0})</small></div>
        <div class="product-bottom">
          <span class="price">${formatPrice(product.price)}</span>
          <button class="add-button" type="button" data-add="${escapeHTML(product.id)}">+ زیادکردن بۆ سەبەتە</button>
        </div>
      </div>
    </article>
  `).join("");

  resultsCount.textContent = `${visibleProducts.length} بەرهەم`;
  emptyState.hidden = visibleProducts.length > 0;
  productGrid.hidden = visibleProducts.length === 0;
}

function renderCart() {
  const items = Array.from(cart.entries()).filter(([id]) => products.some((product) => String(product.id) === id));
  const count = items.reduce((total, [, quantity]) => total + quantity, 0);
  document.querySelector("#cart-count").textContent = count > 99 ? "99+" : String(count);
  document.querySelector("#drawer-item-count").textContent = `(${count})`;
  document.querySelector("#cart-empty").hidden = items.length > 0;
  document.querySelector("#cart-summary").hidden = items.length === 0;
  document.querySelector("#cart-items").innerHTML = items.map(([id, quantity]) => {
    const product = products.find((item) => String(item.id) === id);
    return `
      <div class="cart-row">
        <span class="cart-thumb" style="--art-bg:${safeBackground(product.bg)}" aria-hidden="true">${escapeHTML(product.emoji)}</span>
        <div>
          <div class="cart-product-name">${escapeHTML(product.name)}</div>
          <div class="cart-product-price">${formatPrice(product.price)}</div>
          <div class="quantity-control">
            <button type="button" data-quantity="${escapeHTML(id)}" data-change="-1" aria-label="کەمکردنەوە">−</button>
            <span>${quantity}</span>
            <button type="button" data-quantity="${escapeHTML(id)}" data-change="1" aria-label="زیادکردنەوە">+</button>
            <button class="remove-item" type="button" data-remove="${escapeHTML(id)}">سڕینەوە</button>
          </div>
        </div>
        <strong class="cart-product-price">${formatPrice(Number(product.price) * quantity)}</strong>
      </div>
    `;
  }).join("");

  const total = items.reduce((sum, [id, quantity]) => {
    const product = products.find((item) => String(item.id) === id);
    return sum + Number(product.price) * quantity;
  }, 0);
  document.querySelector("#cart-total").textContent = formatPrice(total);
}

async function loadProducts() {
  if (!supabaseClient) {
    products = [...initialProducts];
    renderProducts();
    return;
  }
  try {
    const { data, error } = await supabaseClient.from("products").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    products = data || [];
    renderProducts();
    renderCart();
    if (currentUser && isAdmin(currentUser)) renderAdminProducts();
  } catch (error) {
    console.error("Could not load products from Supabase.", error);
    products = [];
    renderProducts();
    showToast("خوێندنەوەی کاڵاکان سەرکەوتوو نەبوو.");
  }
}

function isAdmin(user) {
  return Boolean(user && currentAdminId === user.id);
}

async function updateAuthState(session) {
  const nextUser = session ? session.user : null;
  const previousUserId = currentUser ? currentUser.id : null;
  const nextUserId = nextUser ? nextUser.id : null;
  const sameUser = previousUserId && previousUserId === nextUserId;
  currentUser = nextUser;
  if (!sameUser) currentAdminId = null;

  const adminToggle = document.querySelector("#admin-toggle");
  if (!sameUser) adminToggle.hidden = true;
  if (!isAdmin(currentUser) && !document.querySelector("#admin-panel").hidden) setAdminView(false);

  if (currentUser && supabaseClient) {
    const userId = currentUser.id;
    try {
      const { data, error } = await supabaseClient.rpc("is_store_owner");
      if (error) throw error;
      if (currentUser && currentUser.id === userId && data === true) currentAdminId = userId;
      else if (currentUser && currentUser.id === userId) currentAdminId = null;
    } catch (error) {
      console.error("Could not verify store owner status.", error);
      if (currentUser && currentUser.id === userId) {
        currentAdminId = null;
        showToast("پشتڕاستکردنەوەی دەستڕاگەیشتنی بەڕێوەبەر سەرکەوتوو نەبوو.");
      }
    }
  }

  adminToggle.hidden = !isAdmin(currentUser);
  if (!isAdmin(currentUser) && !document.querySelector("#admin-panel").hidden) setAdminView(false);
  if (window.location.hash === "#manage" && isAdmin(currentUser)) setAdminView(true);
}

function setAdminView(isOpen) {
  if (isOpen && !isAdmin(currentUser)) {
    showToast("دەستڕاگەیشتنت بەشی بەڕێوەبەر نییە.");
    return;
  }
  document.querySelector("#customer-main").hidden = isOpen;
  document.querySelector("#admin-panel").hidden = !isOpen;
  document.querySelector(".site-footer").hidden = isOpen;
  document.querySelector("#search-form").hidden = isOpen;
  document.querySelector("#category-nav").hidden = isOpen;
  document.querySelector("#open-cart").hidden = isOpen;
  document.querySelector("#admin-toggle").textContent = isOpen ? "گەڕانەوە بۆ فرۆشگا" : "بەڕێوەبەر";
  if (isOpen) renderAdminProducts();
}

function renderAdminProducts() {
  const list = document.querySelector("#admin-product-list");
  document.querySelector("#admin-product-count").textContent = `${products.length} کاڵا`;
  list.innerHTML = products.map((product) => `
    <div class="admin-product-row">
      <span class="admin-product-emoji" style="--art-bg:${safeBackground(product.bg)}" aria-hidden="true">${escapeHTML(product.emoji)}</span>
      <div>
        <div class="admin-product-name">${escapeHTML(product.name)}</div>
        <div class="admin-product-meta">${escapeHTML(product.category)} · ${formatPrice(product.price)}</div>
      </div>
      <button class="delete-product" type="button" data-delete-product="${escapeHTML(product.id)}">سڕینەوە</button>
    </div>
  `).join("");
}

function setAuthMode(mode) {
  authMode = mode;
  const isCodeStep = mode === "verify-signup" || mode === "reset-code";
  const isReset = mode === "reset" || mode === "reset-code";
  const authForm = document.querySelector("#auth-form");
  const codeForm = document.querySelector("#auth-code-form");
  authForm.hidden = isCodeStep;
  codeForm.hidden = !isCodeStep;
  document.querySelector("#auth-modes").hidden = isCodeStep;
  document.querySelector("#auth-resend").hidden = !isCodeStep;
  document.querySelector("#identity-field").hidden = isCodeStep;
  document.querySelector("#password-field").hidden = mode === "reset" || isCodeStep;
  document.querySelector("#auth-password").required = mode !== "reset" && !isCodeStep;
  document.querySelector("#new-password-field").hidden = mode !== "reset-code";
  document.querySelector("#auth-new-password").required = mode === "reset-code";
  document.querySelector("#auth-password").autocomplete =
    mode === "signup" ? "new-password" : mode === "reset" ? "off" : "current-password";
  document.querySelector("#auth-title").textContent = mode === "signup" || mode === "verify-signup"
    ? "درووستکردنی هەژمار"
    : isReset ? "گۆڕینی پاسوۆرد" : "چوونەژوورەوە";
  document.querySelector("#auth-submit").textContent = mode === "signup"
    ? "درووستکردنی هەژمار"
    : mode === "reset" ? "ناردنی کۆد" : "چوونەژوورەوە";
  document.querySelector("#auth-code-submit").textContent = mode === "reset-code" ? "پشتڕاستکردنەوە و گۆڕینی پاسوۆرد" : "پشتڕاستکردنەوە";
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    const selectedMode = mode === "verify-signup" ? "signup" : mode === "reset-code" ? "reset" : mode;
    button.classList.toggle("selected", button.dataset.authMode === selectedMode);
  });
  setAuthMessage(backendError || (!supabaseClient ? "پێش بەکارهێنانی هەژمار، ڕێکخستنی ئۆنلاین پێویستە؛ وردەکاری لە SETUP.md ببینە." : ""));
}

function showAuthDialog(open) {
  const backdrop = document.querySelector("#auth-backdrop");
  backdrop.hidden = !open;
  document.body.style.overflow = open ? "hidden" : "";
  if (open) {
    setAuthMode("signin");
    document.querySelector("#auth-identity").focus();
  }
}

function parseIdentity(rawValue) {
  const value = rawValue.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { type: "email", value: value.toLowerCase() };
  const phone = value.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(phone)) return { type: "phone", value: phone };
  throw new Error("ئیمەیڵێکی دروست یان ژمارەیەکی مۆبایل بە کۆدی وڵات بنووسە؛ بۆ نموونە +964...");
}

function ensureBackend() {
  if (supabaseClient) return true;
  setAuthMessage(backendError || "پێویستە URL و publishable key ـی Supabase لە supabase-config.js دابنرێت، پاشان وێبسایتەکە لە HTTPS بڵاو بکرێتەوە.", "error");
  return false;
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!ensureBackend()) return;
  try {
    const identity = parseIdentity(document.querySelector("#auth-identity").value);
    const credentials = identity.type === "email" ? { email: identity.value } : { phone: identity.value };

    if (authMode === "signin") {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        ...credentials,
        password: document.querySelector("#auth-password").value
      });
      if (error) throw error;
      await updateAuthState(data.session);
      showAuthDialog(false);
      return;
    }

    if (authMode === "signup") {
      const { error } = await supabaseClient.auth.signUp({
        ...credentials,
        password: document.querySelector("#auth-password").value,
        options: identity.type === "email"
          ? { emailRedirectTo: `${window.location.origin}${window.location.pathname}` }
          : undefined
      });
      if (error) throw error;
      pendingIdentity = identity;
      setAuthMode("verify-signup");
      document.querySelector("#auth-code-help").textContent = `کۆدی پشتڕاستکردنەوە بۆ ${identity.value} نێردرا.`;
      setAuthMessage("کۆدەکە بنووسە بۆ چالاککردنی هەژمارەکەت.", "success");
      return;
    }

    if (authMode === "reset") {
      if (identity.type === "email") {
        const { error } = await supabaseClient.auth.resetPasswordForEmail(identity.value);
        if (error) throw error;
      } else {
        const { error } = await supabaseClient.auth.signInWithOtp({
          phone: identity.value,
          options: { shouldCreateUser: false }
        });
        if (error) throw error;
      }
      pendingIdentity = identity;
      setAuthMode("reset-code");
      document.querySelector("#auth-code-help").textContent = `کۆدی گۆڕینی پاسوۆرد بۆ ${identity.value} نێردرا.`;
      setAuthMessage("کۆدەکە و پاسوۆردی نوێ بنووسە.", "success");
    }
  } catch (error) {
    console.error("Authentication request failed.", error);
    let message = error.message || "داواکارییەکە سەرکەوتوو نەبوو.";
    if (/email rate limit|rate limit/i.test(message)) {
      message = "ژمارەی داواکارییەکان زۆرە؛ دوای چەند دەقیقەیەک دووبارە هەوڵ بدەرەوە.";
    } else if (/email.*not.*confirm|email.*disabled|signup.*disabled/i.test(message)) {
      message = "خزمەتگوزاری ئیمەیڵ/تۆمارکردن لە Supabase ناچالاکە یاخود ڕێکخراوەکانی ئیمەیڵ تەواو نین.";
    } else if (/user already registered|already.*registered/i.test(message)) {
      message = "ئەم ئیمەیڵە پێشتر تۆمار کراوە. بچۆ ژوورەوە یان «بیرچوونی پاسوۆرد» بکە.";
    } else if (/invalid login credentials/i.test(message)) {
      message = "ئیمەیڵ یان پاسوۆرد هەڵەیە.";
    }
    setAuthMessage(message, "error");
  }
}

async function handleCodeSubmit(event) {
  event.preventDefault();
  if (!ensureBackend() || !pendingIdentity) return;
  try {
    const token = document.querySelector("#auth-code").value.trim();
    const identity = pendingIdentity.type === "email"
      ? { email: pendingIdentity.value }
      : { phone: pendingIdentity.value };
    const verificationType = pendingIdentity.type === "email"
      ? (authMode === "reset-code" ? "recovery" : "email")
      : "sms";
    const { data, error } = await supabaseClient.auth.verifyOtp({
      ...identity,
      token,
      type: verificationType
    });
    if (error) throw error;

    if (authMode === "reset-code") {
      const password = document.querySelector("#auth-new-password").value;
      const { error: updateError } = await supabaseClient.auth.updateUser({ password });
      if (updateError) throw updateError;
      await updateAuthState(data.session);
      pendingIdentity = null;
      showAuthDialog(false);
      showToast("پاسوۆردەکەت نوێ کرایەوە.");
      return;
    }

    await updateAuthState(data.session);
    pendingIdentity = null;
    if (data.session) {
      showAuthDialog(false);
      showToast("هەژمارەکەت چالاک کرا.");
    } else {
      setAuthMode("signin");
      setAuthMessage("هەژمارەکەت پشتڕاست کرایەوە؛ ئێستا بچۆ ژوورەوە.", "success");
    }
  } catch (error) {
    console.error("Verification failed.", error);
    setAuthMessage(error.message || "کۆدەکە پشتڕاست نەکرایەوە.", "error");
  }
}

async function initializeBackend() {
  const notice = document.querySelector("#backend-notice");
  notice.hidden = Boolean(supabaseClient);
  if (!supabaseClient) {
    if (backendError) notice.textContent = backendError;
    products = [...initialProducts];
    renderProducts();
    renderCart();
    return;
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => { void updateAuthState(session); }, 0);
  });
  const restoreSession = (async () => {
    try {
      const { data, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      await updateAuthState(data.session);
    } catch (error) {
      console.error("Could not restore the authentication session.", error);
      showToast("هەژمارەکەت نەخوێندرایەوە؛ تکایە دووبارە بچۆ ژوورەوە.");
    }
  })();

  await Promise.all([restoreSession, loadProducts()]);
}

function setCartOpen(isOpen) {
  const drawer = document.querySelector("#cart-drawer");
  document.querySelector("#drawer-backdrop").hidden = !isOpen;
  drawer.classList.toggle("open", isOpen);
  drawer.setAttribute("aria-hidden", String(!isOpen));
  document.body.style.overflow = isOpen ? "hidden" : "";
  if (isOpen) document.querySelector("#close-cart").focus();
}

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  renderProducts();
  document.querySelector("#products").scrollIntoView({ behavior: "smooth" });
});
searchInput.addEventListener("input", () => {
  window.clearTimeout(searchTimeout);
  searchTimeout = window.setTimeout(renderProducts, 120);
});

document.querySelector("#category-nav").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link === button));
  renderProducts();
});

productGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const id = button.dataset.add;
  cart.set(id, (cart.get(id) || 0) + 1);
  renderCart();
  showToast("بەرهەمەکە زیادکرا بۆ سەبەتە");
});

document.querySelector("#cart-items").addEventListener("click", (event) => {
  const quantityButton = event.target.closest("[data-quantity]");
  const removeButton = event.target.closest("[data-remove]");
  if (removeButton) {
    cart.delete(removeButton.dataset.remove);
    renderCart();
  } else if (quantityButton) {
    const id = quantityButton.dataset.quantity;
    const nextQuantity = (cart.get(id) || 0) + Number(quantityButton.dataset.change);
    if (nextQuantity > 0) cart.set(id, nextQuantity);
    else cart.delete(id);
    renderCart();
  }
});

document.querySelector("#open-cart").addEventListener("click", () => setCartOpen(true));
document.querySelector("#close-cart").addEventListener("click", () => setCartOpen(false));
document.querySelector("#drawer-backdrop").addEventListener("click", () => setCartOpen(false));
document.querySelector("#continue-shopping").addEventListener("click", () => setCartOpen(false));
document.querySelector("#clear-filters").addEventListener("click", () => {
  activeCategory = "هەموو";
  searchInput.value = "";
  document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.category === "هەموو"));
  renderProducts();
});

document.querySelector("#admin-toggle").addEventListener("click", () => {
  setAdminView(document.querySelector("#admin-panel").hidden);
});
document.querySelectorAll("[data-auth-mode]").forEach((button) => {
  button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
});
document.querySelector("#auth-form").addEventListener("submit", handleAuthSubmit);
document.querySelector("#auth-code-form").addEventListener("submit", handleCodeSubmit);
document.querySelector("#auth-resend").addEventListener("click", async () => {
  if (!ensureBackend() || !pendingIdentity) return;
  if (pendingIdentity.type !== "email" || authMode !== "verify-signup") {
    setAuthMessage("تکایە داواکردنی نوێ لە هەنگاوی پێشوودا بنێرە.", "error");
    return;
  }
  try {
    const { error } = await supabaseClient.auth.resend({
      type: "signup",
      email: pendingIdentity.value
    });
    if (error) throw error;
    setAuthMessage("کۆدی نوێ نێردرا؛ بەشی Spam یان Junk ئیمەیڵەکەت بپشکنە.", "success");
  } catch (error) {
    console.error("Could not resend verification code.", error);
    setAuthMessage(error.message || "دووبارە ناردنی کۆد سەرکەوتوو نەبوو.", "error");
  }
});
document.querySelector("#auth-close").addEventListener("click", () => showAuthDialog(false));
document.querySelector("#auth-backdrop").addEventListener("click", (event) => {
  if (event.target.id === "auth-backdrop") showAuthDialog(false);
});
document.querySelector("#admin-logout").addEventListener("click", async () => {
  if (!supabaseClient) return;
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
    await updateAuthState(null);
    showToast("چوونەدەرەوە سەرکەوتوو بوو.");
  } catch (error) {
    console.error("Sign out failed.", error);
    showToast("چوونەدەرەوە سەرکەوتوو نەبوو.");
  }
});
document.querySelector("#product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient || !isAdmin(currentUser)) {
    showToast("تەنها بەڕێوەبەری پشتڕاستکراو دەتوانێت کاڵا زیاد بکات.");
    return;
  }
  const formData = new FormData(event.currentTarget);
  const product = {
    name: String(formData.get("name")).trim(),
    category: String(formData.get("category")),
    price: Number(formData.get("price")),
    emoji: String(formData.get("emoji")).trim()
  };
  if (!product.name || !Number.isSafeInteger(product.price) || product.price < 1 || !product.emoji) {
    showToast("تکایە ناو، نیشانە و نرخی دروست بنووسە.");
    return;
  }

  try {
    const { error } = await supabaseClient.from("products").insert(product);
    if (error) throw error;
  } catch (error) {
    console.error("Could not add product.", error);
    showToast("زیادکردنی کاڵا سەرکەوتوو نەبوو.");
    return;
  }
  event.currentTarget.reset();
  event.currentTarget.elements.emoji.value = "📦";
  await loadProducts();
  showToast("کاڵاکە زیاد کرا.");
});
document.querySelector("#admin-product-list").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-product]");
  if (!button || !supabaseClient || !isAdmin(currentUser)) return;
  try {
    const { error } = await supabaseClient.from("products").delete().eq("id", button.dataset.deleteProduct);
    if (error) throw error;
  } catch (error) {
    console.error("Could not delete product.", error);
    showToast("سڕینەوەی کاڵا سەرکەوتوو نەبوو.");
    return;
  }
  cart.delete(button.dataset.deleteProduct);
  await loadProducts();
  showToast("کاڵاکە سڕایەوە.");
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setCartOpen(false);
    showAuthDialog(false);
  }
  if (event.altKey && event.shiftKey && event.key.toLocaleLowerCase() === "a") {
    event.preventDefault();
    if (currentUser) {
      if (isAdmin(currentUser)) setAdminView(document.querySelector("#admin-panel").hidden);
      else showToast("دەستڕاگەیشتنت بەشی بەڕێوەبەر نییە.");
    } else {
      showAuthDialog(true);
    }
  }
});

document.querySelector("#current-year").textContent = String(new Date().getFullYear());
initializeBackend();

function openPrivateAdminLogin() {
  if (window.location.hash === "#manage") {
    if (currentUser && isAdmin(currentUser)) {
      setAdminView(true);
    } else if (!currentUser) {
      showAuthDialog(true);
    }
  }
}

window.addEventListener("hashchange", openPrivateAdminLogin);
window.setTimeout(openPrivateAdminLogin, 100);
