"use strict";

const select = (selector, parent = document) => parent.querySelector(selector);
const selectAll = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const cartKey = "apricot-lavash-cart-v1";
const iconNamespace = "http://www.w3.org/2000/svg";
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const channelLabels = { whatsapp: "WhatsApp", email: "Email", instagram: "Instagram" };
const maxQuantity = 99;
const maxDistinctItems = 30;

const cartTrigger = select("#open-cart");
const drawer = select("#cart-drawer");
const cartPanel = select("#cart-panel");
const cartList = select("#cart-list");
const checkoutPanel = select("#checkout-panel");
const resultPanel = select("#result-panel");
const checkoutForm = select("#checkout-form");
const submitOrder = select("#submit-order");
const continueOrder = select("#continue-order");
const menuGrid = select("#menu-grid");
const menuFilters = select("#menu-filters");
const toast = select("#cart-toast");

const initialItems = selectAll(".menu-card", menuGrid).map((card) => ({
  id: card.dataset.id,
  name: select("h3", card).textContent,
  description: select(".card-description", card).textContent,
  category: card.dataset.category,
  priceCents: Number(card.dataset.price),
  image: select("img", card)?.getAttribute("src") || "",
  available: true,
}));

let activeCategory = "";
let settings;
let storeStatus = "loading";
let currentItems = new Map(initialItems.map((item) => [item.id, item]));
let cart = readCart();
let toastTimer;
let lastRequest;
let resultReady = false;

function price(cents) {
  return money.format(cents / 100);
}

function make(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function icon(name) {
  const svg = document.createElementNS(iconNamespace, "svg");
  svg.classList.add("icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(iconNamespace, "use");
  use.setAttribute("href", "#icon-" + name);
  svg.append(use);
  return svg;
}

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartKey) || "[]");
    return new Map(saved.filter(([id, quantity]) => typeof id === "string" &&
      Number.isInteger(quantity) && quantity > 0 && quantity <= maxQuantity));
  } catch {
    return new Map();
  }
}

function saveCart() {
  try {
    localStorage.setItem(cartKey, JSON.stringify([...cart]));
  } catch {
    // The cart stays available for this page when browser storage is disabled.
  }
}

function changeQuantity(id, quantity) {
  if (quantity > maxQuantity || !currentItems.has(id)) return;
  if (quantity > 0) cart.set(id, quantity);
  else cart.delete(id);
  resultReady = false;
  saveCart();
  renderCart();
}

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2400);
}

function makeCard(item) {
  const card = make("article", "menu-card");
  card.dataset.id = item.id;
  card.dataset.category = item.category;

  const photo = item.image ? make("img", "dish-photo") : make("div", "photo-placeholder");
  if (item.image) {
    photo.src = item.image;
    photo.alt = item.name;
    photo.width = 800;
    photo.height = 600;
    photo.loading = "lazy";
  } else {
    photo.setAttribute("aria-hidden", "true");
    photo.append(icon("bag"));
  }

  const body = make("div", "card-body");
  const bottom = make("div", "card-bottom");
  const add = make("button", "add-button");
  add.type = "button";
  add.dataset.add = item.id;
  add.setAttribute("aria-label", "Add " + item.name + " to cart");
  add.append(icon("plus"));
  bottom.append(make("span", "price", price(item.priceCents)), add);
  body.append(
    make("p", "card-category", item.category),
    make("h3", "", item.name),
    make("p", "card-description", item.description),
    bottom,
  );
  card.append(photo, body);
  return card;
}

function displayCategory(category) {
  activeCategory = category;
  for (const button of selectAll("[data-category]", menuFilters)) {
    button.setAttribute("aria-pressed", String(button.dataset.category === category));
  }
  for (const card of selectAll(".menu-card", menuGrid)) {
    card.hidden = Boolean(category && card.dataset.category !== category);
  }
}

function renderMenu(items) {
  const categories = [...new Set(items.map((item) => item.category).filter(Boolean))];
  const category = categories.includes(activeCategory) ? activeCategory : "";
  menuFilters.replaceChildren(...["", ...categories].map((name) => {
    const button = make("button", "filter", name || "All dishes");
    button.type = "button";
    button.dataset.category = name;
    return button;
  }));
  menuFilters.hidden = !items.length;
  menuGrid.replaceChildren(...items.map(makeCard));
  displayCategory(category);
}

function socialLink(platform, value) {
  if (!value) return "";
  try {
    const url = new URL(value.includes("/") ? value : "https://" + platform + ".com/" + value.replace(/^@/, ""));
    if (url.protocol !== "https:") return "";
    if (![platform + ".com", "www." + platform + ".com", "m." + platform + ".com"].includes(url.hostname)) return "";
    return url.href;
  } catch {
    return "";
  }
}

function setFooterLink(id, url) {
  const link = select(id);
  link.hidden = !url;
  if (url) link.href = url;
  else link.removeAttribute("href");
}

function applySettings() {
  const location = [settings.city, settings.state].filter(Boolean).join(", ");
  const brand = settings.brand || "Apricot & Lavash";
  for (const brandLabel of selectAll("[data-brand]")) {
    brandLabel.textContent = brand;
  }
  select(".site-header .brand").setAttribute("aria-label", brand + " home");
  select("#footer-tagline").textContent = settings.tagline || "Armenian food, made at home.";
  select("#sample-label").hidden = Boolean(settings.city && !settings.previewOrders);
  const kitchenLocation = select("#kitchen-location");
  kitchenLocation.hidden = !location;
  select("span", kitchenLocation).textContent = location;

  const footerAddress = select("#footer-address");
  footerAddress.textContent = [settings.address, location].filter(Boolean).join("\n");
  footerAddress.hidden = !footerAddress.textContent;
  const address = settings.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email) ? settings.email : "";
  const whatsapp = (settings.whatsapp || "").replace(/\D/g, "");
  setFooterLink("#footer-email", address && "mailto:" + address);
  setFooterLink("#footer-whatsapp", /^\d{8,15}$/.test(whatsapp) ? "https://wa.me/" + whatsapp : "");
  setFooterLink("#footer-instagram", socialLink("instagram", settings.instagram));
  setFooterLink("#footer-facebook", socialLink("facebook", settings.facebook));
}

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function post(path, body) {
  return api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function trackVisit() {
  try {
    const sessionKey = "apricot-lavash-visit";
    const sessionId = sessionStorage.getItem(sessionKey) || crypto.randomUUID();
    sessionStorage.setItem(sessionKey, sessionId);
    const referrer = document.referrer ? new URL(document.referrer).origin : "";
    const source = new URLSearchParams(location.search).get("utm_source") || "";
    void post("/api/visit", { sessionId, referrer, source: source.slice(0, 100) }).catch(() => {});
  } catch {
    // Visitor statistics do not block ordering.
  }
}

function showMenuMessage(message) {
  const notice = select("#menu-notice");
  notice.textContent = message;
  notice.hidden = !message;
}

async function loadStore() {
  try {
    const response = await api("/api/store");
    if (!response.settings || !Array.isArray(response.items)) throw new Error("Incomplete menu");
    settings = response.settings;
    storeStatus = "ready";
    const items = response.items.filter((item) => item.available);
    currentItems = new Map(items.map((item) => [item.id, item]));
    cart = new Map([...cart].filter(([id]) => currentItems.has(id)));
    saveCart();
    applySettings();
    renderMenu(items);
    showMenuMessage(items.length ? settings.announcement : "The kitchen is updating the menu. Check back soon.");
    trackVisit();
  } catch {
    storeStatus = "unavailable";
    showMenuMessage("The current menu couldn’t be loaded. Refresh this page to try again.");
  }
  renderCart();
}

function hasLiveChannel(channel) {
  return Boolean(settings?.[channel]);
}

function canOrder() {
  return Boolean(settings?.previewOrders || Object.keys(channelLabels).some(hasLiveChannel));
}

function updateCartNotice() {
  const notice = select(".cart-summary p");
  if (storeStatus === "loading") {
    notice.textContent = "Checking the current menu…";
  } else if (storeStatus === "unavailable") {
    notice.textContent = "Refresh this page to load the current menu before ordering.";
  } else if (!canOrder()) {
    notice.textContent = "Ordering opens when the kitchen adds its contact details.";
  } else {
    notice.textContent = settings.fulfillment || "Availability and pickup details are confirmed by the kitchen.";
  }
}

function quantityButton(item, type, quantity, disabled) {
  const direction = type === "plus" ? "Increase" : quantity === 0 ? "Remove" : "Decrease";
  const button = make("button");
  button.type = "button";
  button.dataset.quantity = String(quantity);
  button.dataset.itemId = item.id;
  button.setAttribute("aria-label", direction + " " + item.name + (quantity ? " quantity" : ""));
  button.disabled = disabled;
  button.append(icon(type));
  return button;
}

function makeCartLine(item, quantity) {
  const row = make("div", "cart-line");
  const copy = make("div");
  copy.append(make("h3", "", item.name), make("p", "", price(item.priceCents * quantity)));
  const controls = make("div", "quantity");
  controls.append(
    quantityButton(item, "minus", quantity - 1, false),
    make("output", "", quantity),
    quantityButton(item, "plus", quantity + 1, quantity >= maxQuantity),
  );
  row.append(copy, controls);
  return row;
}

function renderCart() {
  const entries = [...cart].filter(([id]) => currentItems.has(id));
  const count = entries.reduce((number, [, quantity]) => number + quantity, 0);
  const total = entries.reduce((sum, [id, quantity]) => sum + currentItems.get(id).priceCents * quantity, 0);
  select("#cart-count").textContent = count;
  cartTrigger.setAttribute("aria-label", "Cart, " + count + (count === 1 ? " item" : " items"));
  select("#cart-total").textContent = price(total);
  select("#cart-empty").hidden = Boolean(count);
  select("#browse-menu").hidden = Boolean(count);
  select("#cart-summary").hidden = !count;
  continueOrder.disabled = !canOrder() || storeStatus !== "ready";
  updateCartNotice();
  cartList.replaceChildren(...entries.map(([id, quantity]) => makeCartLine(currentItems.get(id), quantity)));
}

function setDrawerPanel(panel) {
  cartPanel.hidden = panel !== cartPanel;
  checkoutPanel.hidden = panel !== checkoutPanel;
  resultPanel.hidden = panel !== resultPanel;
  select("#cart-title").textContent = panel === checkoutPanel ? "Order request" : panel === resultPanel ? "Order details" : "Your cart";
}

function openDrawer() {
  setDrawerPanel(resultReady && !cart.size ? resultPanel : cartPanel);
  drawer.showModal();
}

function setupChannels() {
  let firstLive;
  let firstPreview;
  for (const radio of selectAll("input[name=channel]", checkoutForm)) {
    const live = hasLiveChannel(radio.value);
    radio.disabled = !live && !settings.previewOrders;
    const status = select('[data-channel-status="' + radio.value + '"]');
    status.textContent = live ? "" : settings.previewOrders ? "Test order" : "Unavailable";
    if (live && !firstLive) firstLive = radio;
    if (!radio.disabled && !firstPreview) firstPreview = radio;
  }
  if (!select("input[name=channel]:checked:enabled", checkoutForm)) {
    const first = firstLive || firstPreview;
    if (first) first.checked = true;
  }
  updateCheckoutNote();
}

function updateCheckoutNote() {
  if (submitOrder.disabled) return;
  const selected = select("input[name=channel]:checked", checkoutForm);
  const preview = settings?.previewOrders && selected && !hasLiveChannel(selected.value);
  select("#checkout-note").textContent = preview
    ? "This is a test. The order appears in the owner dashboard without sending a message."
    : "You’ll review the prepared message before sending it.";
  submitOrder.textContent = preview ? "Create test order" : "Prepare order";
}

function setCheckoutError(message) {
  const error = select("#checkout-error");
  error.textContent = message;
  error.hidden = !message;
}

function showOrderResult(result, channel) {
  const preview = result.order.preview;
  const label = channelLabels[channel];
  const title = select("#result-title");
  title.textContent = preview ? "Test order recorded" : "Your order is ready";
  const orderSummary = "Order " + result.order.number + " · " + price(result.order.totalCents) + ". ";
  const description = preview
    ? "You can view this test in the owner dashboard."
    : channel === "instagram"
      ? "Copy the order message, then open Instagram and paste it into the chat. Send the message to request your order."
      : "Open " + label + " to review and send the prepared message to the kitchen.";
  select("#result-description").textContent = orderSummary + description;
  select("#order-message").value = result.message;
  const handoffLink = select("#handoff-link");
  handoffLink.hidden = !result.url;
  handoffLink.textContent = "Open " + label;
  if (result.url) {
    handoffLink.href = result.url;
    if (channel === "email") handoffLink.removeAttribute("target");
    else handoffLink.target = "_blank";
  } else {
    handoffLink.removeAttribute("href");
  }
  select("#copy-result").textContent = "";
  resultReady = true;
  setDrawerPanel(resultPanel);
  drawer.scrollTop = 0;
  if (drawer.open) title.focus();
}

menuFilters.addEventListener("click", (event) => {
  const button = event.target.closest(".filter");
  if (button) displayCategory(button.dataset.category);
});

menuGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const item = currentItems.get(button.dataset.add);
  if (!item) return;
  const quantity = cart.get(item.id) || 0;
  if (!quantity && cart.size >= maxDistinctItems) {
    notify("Your cart can hold up to " + maxDistinctItems + " different dishes.");
    return;
  }
  if (quantity >= maxQuantity) {
    notify("You’ve reached the quantity limit for " + item.name + ".");
    return;
  }
  changeQuantity(item.id, quantity + 1);
  notify(item.name + " added to cart.");
});

cartList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-quantity]");
  if (!button) return;
  const { itemId, quantity } = button.dataset;
  const direction = button.getAttribute("aria-label").startsWith("Increase") ? "plus" : "minus";
  changeQuantity(itemId, Number(quantity));
  const newButtons = selectAll("[data-item-id]", cartList).filter((control) => control.dataset.itemId === itemId);
  const focus = direction === "plus" ? newButtons.at(-1) : newButtons[0];
  if (focus && !focus.disabled) focus.focus();
  else (newButtons[0] || select("[data-quantity]", cartList) || select("#browse-menu")).focus();
});

cartTrigger.addEventListener("click", openDrawer);
select("#close-cart").addEventListener("click", () => drawer.close());
drawer.addEventListener("click", (event) => {
  if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
});

select("#browse-menu").addEventListener("click", () => {
  drawer.close();
  document.getElementById("menu").scrollIntoView();
});
continueOrder.addEventListener("click", () => {
  if (!cart.size || !canOrder()) return;
  setupChannels();
  setCheckoutError("");
  setDrawerPanel(checkoutPanel);
  select("#customer-name").focus();
});
select("#back-to-cart").addEventListener("click", () => {
  if (submitOrder.disabled) return;
  setDrawerPanel(cartPanel);
  continueOrder.focus();
});
checkoutForm.addEventListener("change", updateCheckoutNote);

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitOrder.disabled || !cart.size || !canOrder()) return;
  const form = new FormData(checkoutForm);
  const channel = form.get("channel");
  const name = form.get("name").trim();
  if (!channel || !name) {
    setCheckoutError("Enter your name and choose a contact method.");
    return;
  }

  const order = {
    items: [...cart].map(([id, quantity]) => ({ id, quantity })),
    channel,
    name,
    contact: form.get("contact").trim(),
    note: form.get("note").trim(),
  };
  const payload = JSON.stringify(order);
  if (payload !== lastRequest?.payload) lastRequest = { payload, id: crypto.randomUUID() };
  submitOrder.disabled = true;
  submitOrder.textContent = "Preparing…";
  setCheckoutError("");
  try {
    const result = await post("/api/orders", { ...order, requestId: lastRequest.id });
    if (!result.order || typeof result.message !== "string") throw new Error("The order couldn’t be loaded. Please retry.");
    for (const { id, quantity } of order.items) {
      const remaining = (cart.get(id) || 0) - quantity;
      if (remaining > 0) cart.set(id, remaining);
      else cart.delete(id);
    }
    saveCart();
    renderCart();
    checkoutForm.reset();
    lastRequest = undefined;
    showOrderResult(result, channel);
  } catch (error) {
    setCheckoutError(error.message);
  } finally {
    submitOrder.disabled = false;
    updateCheckoutNote();
  }
});

select("#copy-order").addEventListener("click", async () => {
  const message = select("#order-message");
  const feedback = select("#copy-result");
  try {
    await navigator.clipboard.writeText(message.value);
    feedback.textContent = "Order message copied.";
  } catch {
    message.focus();
    message.select();
    feedback.textContent = "Select and copy the order message to use it in your chat.";
  }
});

renderCart();
void loadStore();
