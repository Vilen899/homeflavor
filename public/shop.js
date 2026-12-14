"use strict";

const select = (selector, parent = document) => parent.querySelector(selector);
const selectAll = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const pathLocale = location.pathname.split("/").filter(Boolean)[0];
const locale = pathLocale === "hy" || pathLocale === "ru" ? pathLocale : "en";
const languageQuery = locale === "en" ? "" : "?lang=" + locale;
const locales = { en: "en-US", hy: "hy-AM", ru: "ru-US" };
const localeAssets = "/assets/storefront-locales.json";
let dictionary = {};
let categoryNames = {};
const cartKey = "apricot-lavash-cart-v1";
const iconNamespace = "http://www.w3.org/2000/svg";
const money = new Intl.NumberFormat(locales[locale], {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const channelLabels = { website: "Website", whatsapp: "WhatsApp", email: "Email", instagram: "Instagram" };
const maxQuantity = 99;
const maxDistinctItems = 30;
const defaultDeliveryCities = ["Sunland", "Sylmar", "Shadow Hills", "Tujunga", "Burbank", "Glendale"];
const defaultLocalMinimumCents = 5000;
const defaultOtherMinimumCents = 10000;
const readyToCookCategory = "Ready to Cook";
const readyToCookAnchor = "ready-to-cook";
const menuCategoryOrder = ["Mains", "Bakery & Desserts", "Breads", "Sides", readyToCookCategory];
const choiceGroupLabels = { grill: "Grill", khachapuri: "Khachapuri", salad: "Salads" };
const staleFamilySelection = "A saved family pack selection is no longer available. Customize the pack again.";

const cartTrigger = select("#open-cart");
const drawer = select("#cart-drawer");
const cartPanel = select("#cart-panel");
const cartList = select("#cart-list");
const checkoutPanel = select("#checkout-panel");
const resultPanel = select("#result-panel");
const checkoutForm = select("#checkout-form");
const checkoutContact = select("#customer-contact");
const deliveryCityField = select("#delivery-city");
const deliveryZipField = select("#delivery-zip");
const submitOrder = select("#submit-order");
const continueOrder = select("#continue-order");
const menuGrid = select("#menu-grid");
const familyPackGrid = select("#family-pack-grid");
const familyBuilder = select("#family-builder");
const familyBuilderForm = select("#family-builder-form");
const menuFilters = select("#menu-filters");
const menuTools = select("#menu-tools");
const menuSearch = select("#menu-search");
const toast = select("#cart-toast");
const mobileCart = select("#mobile-cart");
const mobileCartTrigger = select("#open-mobile-cart");

const initialItems = selectAll(".menu-card", menuGrid).map((card) => ({
  id: card.dataset.id,
  name: select(".dish-name", card).textContent,
  description: select(".card-description", card).textContent,
  category: card.dataset.category,
  priceCents: Number(card.dataset.price),
  pricePending: card.hasAttribute("data-price-pending"),
  image: select("img", card)?.getAttribute("src") || "",
  available: true,
}));
const initialFamilyPacks = selectAll(".family-pack-card", familyPackGrid).map((card) => ({
  id: card.dataset.id,
  size: Number(card.dataset.size),
  name: select(".family-pack-name", card).textContent,
  included: card.dataset.included,
  image: select("img", card)?.getAttribute("src") || "",
  priceCents: Number(card.dataset.price),
  available: !card.hasAttribute("data-unavailable"),
}));
const initialChoiceData = select("#family-choice-data")?.content;
let familyChoiceGroups = initialChoiceData ? selectAll("[data-family-choice-group]", initialChoiceData).map((group) => ({
  key: group.dataset.familyChoiceGroup,
  options: selectAll("option", group).map((option) => ({ id: option.value, name: option.textContent })),
})) : [];

let activeCategory = "";
let settings;
let storeStatus = "loading";
let currentItems = new Map([...initialItems, ...initialFamilyPacks].map((item) => [item.id, item]));
let cart = readCart();
let toastTimer;
let lastRequest;
let resultReady = false;
let submittingOrder = false;
let serverDeliveryMinimum;
let builderPackId;
let removedFamilySelection = false;

function t(key, values = {}) {
  return (dictionary[key] || key).replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
}

function categoryName(category) {
  return categoryNames[category] || (category === "Sides" ? "Salads" : category);
}

function price(cents) {
  return money.format(cents / 100);
}

function cityKey(city) {
  return city.trim().toLowerCase().replace(/(?:\s*,\s*|\s+)(?:ca|california)\.?$/, "").trim().replace(/\s+/g, " ");
}

function deliveryPolicy() {
  const cities = Array.isArray(settings?.deliveryCities) ? settings.deliveryCities : defaultDeliveryCities;
  return {
    cities,
    localMinimum: settings?.localDeliveryMinimumCents ?? defaultLocalMinimumCents,
    otherMinimum: settings?.otherDeliveryMinimumCents ?? defaultOtherMinimumCents,
  };
}

function renderDeliveryPolicy() {
  const { cities, localMinimum, otherMinimum } = deliveryPolicy();
  select("#local-delivery-minimum").textContent = t("Free delivery from {minimum}", { minimum: price(localMinimum) });
  select("#other-delivery-minimum").textContent = t("Free delivery from {minimum}", { minimum: price(otherMinimum) });
  select("#local-delivery-cities").textContent = cities.join(" · ");
  select("#delivery-city-options").replaceChildren(...cities.map((city) => {
    const option = make("option");
    option.value = city;
    return option;
  }));
}

function subtotalCents(lines = activeCartLines()) {
  return lines.reduce((total, { item, quantity }) => total + item.priceCents * quantity, 0);
}

function updateDeliveryEstimate(total = subtotalCents()) {
  const { cities, localMinimum, otherMinimum } = deliveryPolicy();
  const city = cityKey(deliveryCityField.value);
  const isLocal = cities.some((localCity) => cityKey(localCity) === city);
  const minimum = serverDeliveryMinimum?.city === city
    ? serverDeliveryMinimum.cents
    : isLocal ? localMinimum : otherMinimum;
  const remaining = city ? Math.max(0, minimum - total) : 0;
  const amounts = { minimum: price(minimum), remaining: price(remaining) };
  const tierLabel = city ? t("Free delivery from {minimum}", amounts) : "";
  let status = t("Enter your delivery city to see the order minimum.");
  if (city) {
    status = remaining
      ? t("Add {remaining} to reach the {minimum} delivery minimum.", amounts)
      : t("You’ve reached the {minimum} delivery minimum.", amounts);
  }
  const cartGuide = select("#cart-delivery-guide");
  cartGuide.textContent = city ? status : t("Free delivery from {local} in listed local cities and from {other} in other cities.", {
    local: price(localMinimum),
    other: price(otherMinimum),
  });
  const tier = select("#checkout-delivery-tier");
  tier.textContent = tierLabel;
  tier.hidden = !tierLabel;
  const checkoutStatus = select("#checkout-delivery-status");
  if (checkoutStatus.textContent !== status) checkoutStatus.textContent = status;
  checkoutStatus.parentElement.dataset.below = String(Boolean(remaining));
  select("#add-more-dishes").hidden = !remaining;
  submitOrder.disabled = submittingOrder || !cart.size || !canOrder() || storeStatus !== "ready" || Boolean(remaining);
  return remaining;
}

async function loadLocale() {
  document.documentElement.lang = locale;
  select("#current-language").textContent = locale === "hy" ? "ՀԱՅ" : locale.toUpperCase();
  select(".site-header .brand").href = locale === "en" ? "/" : "/" + locale;
  for (const link of selectAll("[data-event-link]")) {
    const eventPath = locale === "en" ? "/events" : "/" + locale + "/events";
    link.href = eventPath + link.search + link.hash;
  }
  for (const link of selectAll("[data-locale]")) {
    if (link.dataset.locale === locale) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (locale === "en") return;
  try {
    const localized = (await api(localeAssets, { cache: "no-cache" }))[locale];
    dictionary = localized.ui;
    categoryNames = localized.categories;
    for (const node of selectAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
    for (const [key, attribute] of [["i18nLabel", "aria-label"], ["i18nPlaceholder", "placeholder"], ["i18nAlt", "alt"]]) {
      for (const node of selectAll(`[data-i18n-${key.slice(4).toLowerCase()}]`)) {
        const value = node.dataset[key];
        if (attribute !== "alt" || node.getAttribute(attribute) === value) node.setAttribute(attribute, t(value));
      }
    }
  } catch {
    // The server-rendered storefront can still be read if the dictionary is unavailable.
  }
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
    return new Map(saved.filter(([key, quantity]) => typeof key === "string" &&
      Number.isInteger(quantity) && quantity > 0 && quantity <= maxQuantity).map(([key, quantity]) => {
      const { id, choices } = parseCartKey(key);
      return [makeCartKey(id, choices), quantity];
    }));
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

function orderableItem(id) {
  const item = currentItems.get(id);
  return item?.pricePending || item?.available === false ? undefined : item;
}

function makeCartKey(id, choices = {}) {
  const params = new URLSearchParams(Object.entries(choices));
  params.sort();
  const encoded = params.toString();
  return encoded ? id + "?" + encoded : id;
}

function parseCartKey(key) {
  const [id, encoded] = key.split("?", 2);
  return { id, choices: encoded ? Object.fromEntries(new URLSearchParams(encoded)) : undefined };
}

function selectedFamilyOptions(choices) {
  return Object.entries(choices || {}).map(([key, id]) => ({
    key,
    option: familyChoiceGroups.find((group) => group.key === key)?.options.find((option) => option.id === id),
  }));
}

function resolveCartLine(key) {
  const { id, choices } = parseCartKey(key);
  const item = orderableItem(id);
  if (!item || (choices && (!item.size || selectedFamilyOptions(choices).some(({ option }) => !option)))) return;
  return { key, id, choices, item };
}

function activeCartLines() {
  return [...cart].flatMap(([key, quantity]) => {
    const line = resolveCartLine(key);
    return line ? [{ ...line, quantity }] : [];
  });
}

function changeQuantity(key, quantity) {
  if (quantity > maxQuantity || !resolveCartLine(key)) return;
  if (quantity > 0) cart.set(key, quantity);
  else cart.delete(key);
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

function makeAddButton(item) {
  const add = make("button", "add-button");
  add.type = "button";
  add.dataset.add = item.id;
  add.setAttribute("aria-label", t("Add {name} to cart", { name: item.name }));
  add.append(icon("plus"));
  return add;
}

function makeCard(item, category) {
  const card = make("article", "menu-card");
  card.dataset.id = item.id;
  card.dataset.category = category;

  const photo = item.image ? make("img", "dish-photo") : make("div", "photo-placeholder");
  if (item.image) {
    photo.src = item.image;
    photo.alt = item.name;
    photo.width = 760;
    photo.height = 484;
    photo.decoding = "async";
    photo.loading = "lazy";
  } else {
    photo.setAttribute("aria-hidden", "true");
    photo.append(icon("bag"));
  }

  const body = make("div", "card-body");
  const bottom = make("div", "card-bottom");
  body.append(
    make("h4", "dish-name", item.name),
    make("p", "card-description", item.description),
  );
  if (item.included) body.append(make("p", "card-included", t("Includes {items}", { items: item.included })));
  if (item.pricePending) {
    bottom.append(make("span", "price-pending", t("Price to be confirmed")));
  } else {
    bottom.append(make("span", "price", price(item.priceCents)), makeAddButton(item));
  }
  body.append(bottom);
  card.append(photo, body);
  return card;
}

function renderFamilyPacks(packs) {
  if (!packs.length) {
    familyPackGrid.replaceChildren(make("p", "family-pack-notice", t("The family packs will be updated soon.")));
    return;
  }
  familyPackGrid.replaceChildren(...packs.map((pack) => {
    const card = make("article", "family-pack-card");
    const body = make("div", "family-pack-body");
    const bottom = make("div", "card-bottom");
    if (pack.image) {
      const photo = make("img", "family-pack-photo");
      photo.src = pack.image;
      photo.alt = t("Illustrative photo of {name}", { name: pack.name });
      photo.width = 760;
      photo.height = 570;
      photo.decoding = "async";
      photo.loading = "lazy";
      card.append(photo);
    }
    body.append(make("h3", "family-pack-name", pack.name));
    if (pack.included) {
      body.append(make("p", "family-pack-included", t("Includes {items}", { items: pack.included })));
    }
    bottom.append(make("span", "price", price(pack.priceCents)));
    bottom.append(pack.available ? makeAddButton(pack) : make("span", "price-pending", t("Unavailable")));
    body.append(bottom);
    if (pack.available && familyChoiceGroups.length) {
      const customize = make("button", "button button-outline family-pack-customize", t("Customize pack"));
      customize.type = "button";
      customize.dataset.customizePack = pack.id;
      customize.setAttribute("aria-haspopup", "dialog");
      customize.setAttribute("aria-label", t("Customize {name}", { name: pack.name }));
      body.append(customize);
    }
    card.append(body);
    return card;
  }));
}

function renderBuilderChoices() {
  select("#family-builder-choices").replaceChildren(...familyChoiceGroups.map((group) => {
    const label = make("label");
    const choices = make("select");
    choices.name = group.key;
    const standard = make("option", "", t("Keep standard selection"));
    standard.value = "";
    choices.append(standard, ...group.options.map((option) => {
      const choice = make("option", "", option.name);
      choice.value = option.id;
      return choice;
    }));
    label.append(make("span", "field-label", t(choiceGroupLabels[group.key] || group.key)), choices);
    return label;
  }));
}

function showBuilderNotice(message) {
  const notice = select("#family-builder-notice");
  notice.textContent = message;
  notice.hidden = !message;
}

function openFamilyBuilder(id) {
  const pack = orderableItem(id);
  if (!pack?.size || !familyChoiceGroups.length) return;
  builderPackId = id;
  select("#family-builder-pack-name").textContent = pack.name;
  select("#family-builder-pack-price").textContent = price(pack.priceCents);
  showBuilderNotice("");
  renderBuilderChoices();
  familyBuilder.showModal();
  select("select", familyBuilder)?.focus();
}

function searchKey(value) {
  return value.toLocaleLowerCase(locales[locale]).normalize("NFD").replace(/\p{M}/gu, "");
}

function displayCategory(category) {
  activeCategory = category;
  const terms = searchKey(menuSearch.value.trim()).split(/\s+/).filter(Boolean);
  let visibleDishes = 0;
  for (const button of selectAll("[data-category]", menuFilters)) {
    button.setAttribute("aria-pressed", String(button.dataset.category === category));
  }
  for (const group of selectAll(".menu-group", menuGrid)) {
    const groupCategory = group.dataset.category;
    const matchesCategory = !category || groupCategory === category;
    let visibleInGroup = 0;
    for (const card of selectAll(".menu-card", group)) {
      const dish = currentItems.get(card.dataset.id);
      const searchable = searchKey([dish.name, dish.description, dish.included, groupCategory, categoryName(groupCategory)].join(" "));
      card.hidden = !matchesCategory || !terms.every((term) => searchable.includes(term));
      if (!card.hidden) visibleInGroup++;
    }
    group.hidden = !visibleInGroup;
    visibleDishes += visibleInGroup;
  }
  select("#empty-menu").hidden = visibleDishes > 0 || menuTools.hidden;
}

function renderMenu(items) {
  const byCategory = new Map(menuCategoryOrder.map((category) => [category, []]));
  for (const item of items) {
    const category = ["Bakery", "Desserts"].includes(item.category) ? "Bakery & Desserts" : item.category;
    if (!byCategory.has(category)) byCategory.set(category, []);
    byCategory.get(category).push(item);
  }
  const categories = [...byCategory].filter(([, dishes]) => dishes.length).map(([category]) => category);
  const category = categories.includes(activeCategory) ? activeCategory : "";
  menuFilters.replaceChildren(...["", ...categories].map((name) => {
    const button = make("button", "filter", name ? categoryName(name) : t("All dishes"));
    button.type = "button";
    button.dataset.category = name;
    return button;
  }));
  menuTools.hidden = !items.length;
  menuGrid.replaceChildren(...categories.map((category, index) => {
    const group = make("section", "menu-group");
    if (category === readyToCookCategory) group.id = readyToCookAnchor;
    const heading = make("h3", "menu-group-title", categoryName(category));
    heading.id = "menu-category-" + (index + 1);
    group.setAttribute("aria-labelledby", heading.id);
    group.dataset.category = category;
    const grid = make("div", "menu-grid");
    grid.append(...byCategory.get(category).map((item) => makeCard(item, category)));
    group.append(heading, grid);
    return group;
  }));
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
  const deliveryArea = settings.deliveryArea || location;
  const brand = settings.brand || "HomeFlavor";
  for (const brandLabel of selectAll("[data-brand]")) {
    brandLabel.textContent = brand;
    brandLabel.hidden = brand === "HomeFlavor";
    brandLabel.previousElementSibling.hidden = !brandLabel.hidden;
  }
  select(".site-header .brand").setAttribute("aria-label", t("{brand} home", { brand }));
  select("#footer-tagline").textContent = settings.tagline || t("Armenian food, made at home.");
  select("#pause-notice").hidden = !settings.ordersPaused;
  for (const node of selectAll("[data-setting]")) {
    const value = settings[node.dataset.setting];
    if (typeof value !== "string") continue;
    if (node.tagName === "IMG") {
      if (!value) continue;
      node.setAttribute("src", value);
      const isHero = node.dataset.setting === "heroImage";
      const defaultImage = isHero ? "/assets/kitchen-table.webp" : "/assets/story.webp";
      node.alt = value === defaultImage
        ? t(node.dataset.i18nAlt)
        : t(isHero ? "Armenian home cooking from {brand}" : "A photo from {brand}", { brand });
    } else {
      node.textContent = value;
      node.hidden = !value;
    }
  }
  const kitchenLocation = select("#kitchen-location");
  kitchenLocation.hidden = !location;
  select("span", kitchenLocation).textContent = location;

  const area = select("#menu-delivery-area");
  select("span", area).textContent = deliveryArea;
  area.hidden = !deliveryArea;
  const footerArea = select("#footer-delivery-area");
  footerArea.textContent = deliveryArea;
  footerArea.hidden = !deliveryArea;
  const address = settings.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email) ? settings.email : "";
  const whatsapp = (settings.whatsapp || "").replace(/\D/g, "");
  setFooterLink("#footer-email", address && "mailto:" + address);
  setFooterLink("#footer-whatsapp", /^\d{8,15}$/.test(whatsapp) ? "https://wa.me/" + whatsapp : "");
  setFooterLink("#footer-instagram", socialLink("instagram", settings.instagram));
  setFooterLink("#footer-facebook", socialLink("facebook", settings.facebook));
  select("#order-contacts")?.remove();
  const footer = select(".site-footer");
  if (!footer || !/^\d{8,15}$/.test(whatsapp)) return;
  const bar = document.createElement("section");
  bar.id = "order-contacts";
  bar.style.cssText = "display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px 24px;padding:24px 16px;background:#472130;color:#fff5df;text-align:center;overflow-wrap:anywhere";
  const label = document.createElement("strong");
  label.textContent = ({en:"Orders & questions",ru:"Заказы и вопросы",hy:"Պատվերներ և հարցեր"})[locale];
  bar.append(label);
  const phone = "+" + whatsapp.replace(/^1(\d{3})(\d{3})(\d{4})$/, "1 ($1) $2-$3");
  const call = document.createElement("a");
  call.href = "tel:+" + whatsapp;
  call.textContent = phone;
  bar.append(call);
  for (const key of ["whatsapp","email","instagram"]) {
    const source = select("#footer-" + key);
    if (source.hidden) continue;
    const link = source.cloneNode(false);
    link.removeAttribute("id");
    link.removeAttribute("data-i18n");
    link.textContent = key === "email" ? address : key === "instagram" ? "Instagram @" + settings.instagram : "WhatsApp";
    bar.append(link);
  }
  for (const link of bar.querySelectorAll("a")) link.style.cssText = "color:inherit;text-decoration:underline;text-underline-offset:4px;padding:8px 0";
  footer.before(bar);
}

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || t("Something went wrong. Please try again.")), {
      code: data.code,
      minimumCents: data.minimumCents,
    });
  }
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
  const firstLoad = storeStatus === "loading";
  const store = api("/api/store" + languageQuery).then((value) => ({ value }), () => ({}));
  await loadLocale();
  try {
    const { value: response } = await store;
    if (!response?.settings || !Array.isArray(response.items)) throw new Error("Incomplete menu");
    settings = response.settings;
    storeStatus = "ready";
    const items = response.items.filter((item) => item.available);
    const packs = Array.isArray(settings.familyPacks) ? settings.familyPacks : [];
    familyChoiceGroups = Array.isArray(settings.familyChoiceGroups) ? settings.familyChoiceGroups : [];
    currentItems = new Map([...items, ...packs].map((item) => [item.id, item]));
    cart = new Map([...cart].filter(([key]) => {
      if (resolveCartLine(key)) return true;
      if (parseCartKey(key).choices) removedFamilySelection = true;
      return false;
    }));
    saveCart();
    applySettings();
    renderDeliveryPolicy();
    renderMenu(items);
    renderFamilyPacks(packs);
    showMenuMessage(items.length ? settings.announcement : t("The kitchen is updating the menu. Check back soon."));
    trackVisit();
  } catch {
    storeStatus = "unavailable";
    showMenuMessage(t("The current menu couldn’t be loaded. Refresh this page to try again."));
  }
  renderCart();
  const sectionAnchor = location.hash.slice(1);
  if (firstLoad && [readyToCookAnchor, "family-orders"].includes(sectionAnchor)) {
    requestAnimationFrame(() => {
      void document.fonts.ready.then(() => {
        if (location.hash === "#" + sectionAnchor) {
          document.getElementById(sectionAnchor)?.scrollIntoView({ behavior: "instant" });
        }
      });
    });
  }
}

function hasLiveChannel(channel) {
  return Boolean(channel === "website" ? settings?.websiteOrders : settings?.[channel]);
}

function isPreviewChannel(channel) {
  if (!settings?.previewOrders || !channel) return false;
  return channel === "website" ? hasLiveChannel(channel) : !hasLiveChannel(channel);
}

function canOrder() {
  return !settings?.ordersPaused && Boolean(settings?.previewOrders || Object.keys(channelLabels).some(hasLiveChannel));
}

function updateCartNotice() {
  const notice = select("#cart-delivery-notice");
  if (storeStatus === "loading") {
    notice.textContent = t("Checking the current menu…");
  } else if (storeStatus === "unavailable") {
    notice.textContent = t("Refresh this page to load the current menu before ordering.");
  } else if (settings.ordersPaused) {
    notice.textContent = t("Ordering is temporarily paused. You can keep your cart for later.");
  } else if (!canOrder()) {
    notice.textContent = t("Ordering opens when the kitchen adds its contact details.");
  } else {
    notice.textContent = settings.fulfillment || t("The kitchen confirms availability and delivery details.");
  }
}

function quantityButton(item, key, type, quantity, disabled) {
  const label = type === "plus" ? "Increase {name} quantity" : quantity === 0 ? "Remove {name}" : "Decrease {name} quantity";
  const button = make("button");
  button.type = "button";
  button.dataset.quantity = String(quantity);
  button.dataset.itemId = key;
  button.dataset.direction = type;
  button.setAttribute("aria-label", t(label, { name: item.name }));
  button.disabled = disabled;
  button.append(icon(type));
  return button;
}

function makeCartLine({ item, choices, key, quantity }) {
  const row = make("div", "cart-line");
  const copy = make("div");
  copy.append(make("h3", "", item.name));
  if (item.size && item.included) {
    const label = choices ? "Standard pack includes {items}" : "Includes {items}";
    copy.append(make("p", "cart-pack-included", t(label, { items: item.included })));
  }
  if (choices) {
    const selections = make("ul", "cart-pack-choices");
    for (const { key, option } of selectedFamilyOptions(choices)) {
      selections.append(make("li", "", t("{group}: {choice}", {
        group: t(choiceGroupLabels[key] || key),
        choice: option.name,
      })));
    }
    copy.append(selections);
  }
  copy.append(make("p", "", price(item.priceCents * quantity)));
  const controls = make("div", "quantity");
  controls.append(
    quantityButton(item, key, "minus", quantity - 1, false),
    make("output", "", quantity),
    quantityButton(item, key, "plus", quantity + 1, quantity >= maxQuantity),
  );
  row.append(copy, controls);
  return row;
}

function showCardQuantities(entries) {
  const totals = new Map();
  for (const { id, quantity } of entries) totals.set(id, (totals.get(id) || 0) + quantity);
  for (const button of selectAll("[data-add]", select("#main"))) {
    const id = button.dataset.add;
    const item = currentItems.get(id);
    const count = totals.get(id) || 0;
    let quantity = select(".dish-quantity", button.parentElement);
    if (!quantity) {
      quantity = make("span", "dish-quantity");
      quantity.setAttribute("aria-hidden", "true");
      button.before(quantity);
    }
    quantity.textContent = count;
    quantity.hidden = !count;
    button.classList.toggle("has-items", Boolean(count));
    const label = count ? "Add {name} to cart, {count} already in cart" : "Add {name} to cart";
    button.setAttribute("aria-label", t(label, { name: item.name, count }));
  }
}

function renderCart() {
  const entries = activeCartLines();
  const count = entries.reduce((number, { quantity }) => number + quantity, 0);
  const total = subtotalCents(entries);
  select("#cart-count").textContent = count;
  cartTrigger.classList.toggle("has-items", Boolean(count));
  cartTrigger.setAttribute("aria-label", t(count === 1 ? "Cart, {count} item" : "Cart, {count} items", { count }));
  const subtotal = price(total);
  select("#cart-total").textContent = subtotal;
  select("#checkout-subtotal").textContent = t("Subtotal {total}", { total: subtotal });
  select("#mobile-cart-count").textContent = count;
  select("#mobile-cart-total").textContent = subtotal;
  mobileCartTrigger.setAttribute("aria-label", t("View cart, {count} items, {total}", { count, total: subtotal }));
  mobileCart.hidden = !count;
  select("#cart-empty").hidden = Boolean(count);
  select("#browse-menu").hidden = Boolean(count);
  select("#cart-summary").hidden = !count;
  const familyNotice = select("#cart-family-notice");
  familyNotice.hidden = !removedFamilySelection;
  familyNotice.textContent = removedFamilySelection ? t(staleFamilySelection) : "";
  continueOrder.disabled = !canOrder() || storeStatus !== "ready";
  updateCartNotice();
  updateDeliveryEstimate(total);
  cartList.replaceChildren(...entries.map(makeCartLine));
  showCardQuantities(entries);
}

function setDrawerPanel(panel) {
  cartPanel.hidden = panel !== cartPanel;
  checkoutPanel.hidden = panel !== checkoutPanel;
  resultPanel.hidden = panel !== resultPanel;
  select("#cart-title").textContent = t(panel === checkoutPanel ? "Order request" : panel === resultPanel ? "Order details" : "Your cart");
}

function openDrawer() {
  setDrawerPanel(resultReady && !cart.size ? resultPanel : cartPanel);
  drawer.showModal();
}

function setupChannels() {
  for (const radio of selectAll("input[name=channel]", checkoutForm)) {
    const live = hasLiveChannel(radio.value);
    const preview = isPreviewChannel(radio.value);
    radio.disabled = !live && !preview;
    const status = select('[data-channel-status="' + radio.value + '"]');
    status.textContent = preview ? t("Test order") : live ? "" : t("Unavailable");
  }
  if (!select("input[name=channel]:checked:enabled", checkoutForm)) {
    const enabled = selectAll("input[name=channel]:enabled", checkoutForm);
    const first = enabled.find((radio) => radio.value === "website")
      || enabled.find((radio) => !isPreviewChannel(radio.value))
      || enabled[0];
    if (first) first.checked = true;
  }
  updateCheckoutNote();
}

function updateCheckoutNote() {
  if (submittingOrder) return;
  const selected = select("input[name=channel]:checked", checkoutForm);
  const website = selected?.value === "website";
  const preview = isPreviewChannel(selected?.value);
  checkoutContact.required = website;
  if (!website) checkoutContact.setCustomValidity("");
  select("#customer-contact-optional").hidden = website;
  select("#checkout-note").textContent = t(preview
    ? "This is a test. The order appears in the owner dashboard without sending a message."
    : website ? "Your order goes directly to the kitchen. They’ll contact you to confirm."
      : "You’ll review the prepared message before sending it.");
  submitOrder.textContent = t(preview ? "Create test order" : website ? "Send order" : "Prepare order");
}

function setCheckoutError(message) {
  const error = select("#checkout-error");
  error.textContent = message;
  error.hidden = !message;
}

function showOrderResult(result, channel) {
  const preview = result.order.preview;
  const website = channel === "website";
  const label = t(channelLabels[channel]);
  const title = select("#result-title");
  title.textContent = t(preview ? "Test order recorded" : website ? "Order sent to the kitchen" : "Your order is ready");
  const orderSummary = t("Order {number} · {total}.", { number: result.order.number, total: price(result.order.totalCents) }) + " ";
  const description = preview
    ? t("You can view this test in the owner dashboard.")
    : website ? t("The kitchen will contact you to confirm your order.")
      : channel === "instagram"
        ? t("Copy the order message, then open Instagram and paste it into the chat. Send the message to request your order.")
        : t("Open {label} to review and send the prepared message to the kitchen.", { label });
  select("#result-description").textContent = orderSummary + description;
  select("#order-message-panel").hidden = website;
  select("#order-message").value = result.message;
  const handoffLink = select("#handoff-link");
  handoffLink.hidden = website || !result.url;
  handoffLink.textContent = t("Open {label}", { label });
  if (channel === "instagram") select("#copy-order").after(handoffLink);
  else select("#result-description").after(handoffLink);
  handoffLink.classList.toggle("after-copy", channel === "instagram");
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
menuSearch.addEventListener("input", () => displayCategory(activeCategory));
select("#clear-menu-filters").addEventListener("click", () => {
  menuSearch.value = "";
  displayCategory("");
  menuSearch.focus();
});

function addToCart(item, choices) {
  const key = makeCartKey(item.id, choices);
  const quantity = cart.get(key) || 0;
  if (!quantity && cart.size >= maxDistinctItems) {
    return t("Your cart can hold up to {count} different dishes.", { count: maxDistinctItems });
  }
  if (quantity >= maxQuantity) {
    return t("You’ve reached the quantity limit for {name}.", { name: item.name });
  }
  changeQuantity(key, quantity + 1);
  notify(t("{name} added to cart.", { name: item.name }));
}

function handleAddItem(event) {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const item = orderableItem(button.dataset.add);
  if (!item) return;
  const error = addToCart(item);
  if (error) notify(error);
}
menuGrid.addEventListener("click", handleAddItem);
familyPackGrid.addEventListener("click", (event) => {
  const customize = event.target.closest("[data-customize-pack]");
  if (customize) openFamilyBuilder(customize.dataset.customizePack);
  else handleAddItem(event);
});
select("#close-family-builder").addEventListener("click", () => familyBuilder.close());
familyBuilderForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const choices = Object.fromEntries([...new FormData(familyBuilderForm)].filter(([, value]) => value));
  const line = resolveCartLine(makeCartKey(builderPackId, choices));
  if (!line) {
    renderBuilderChoices();
    showBuilderNotice(t(staleFamilySelection));
    return;
  }
  removedFamilySelection = false;
  const error = addToCart(line.item, line.choices);
  if (error) showBuilderNotice(error);
  else familyBuilder.close();
});

cartList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-quantity]");
  if (!button) return;
  const { itemId, quantity, direction } = button.dataset;
  changeQuantity(itemId, Number(quantity));
  const newButtons = selectAll("[data-item-id]", cartList).filter((control) => control.dataset.itemId === itemId);
  const focus = direction === "plus" ? newButtons.at(-1) : newButtons[0];
  if (focus && !focus.disabled) focus.focus();
  else (newButtons[0] || select("[data-quantity]", cartList) || select("#browse-menu")).focus();
});

cartTrigger.addEventListener("click", openDrawer);
mobileCartTrigger.addEventListener("click", openDrawer);
select("#close-cart").addEventListener("click", () => drawer.close());
drawer.addEventListener("click", (event) => {
  if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
});

function browseDishes() {
  drawer.close();
  const heading = select("#menu-title");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  select("#menu").scrollIntoView();
}
select("#browse-menu").addEventListener("click", browseDishes);
select("#add-more-dishes").addEventListener("click", browseDishes);
continueOrder.addEventListener("click", () => {
  if (!cart.size || !canOrder()) return;
  setupChannels();
  setCheckoutError("");
  updateDeliveryEstimate();
  setDrawerPanel(checkoutPanel);
  deliveryCityField.focus();
});
select("#back-to-cart").addEventListener("click", () => {
  if (submittingOrder) return;
  setDrawerPanel(cartPanel);
  continueOrder.focus();
});
checkoutForm.addEventListener("change", updateCheckoutNote);
checkoutContact.addEventListener("input", () => checkoutContact.setCustomValidity(""));
checkoutContact.addEventListener("invalid", () => {
  if (checkoutContact.required && checkoutContact.validity.valueMissing) {
    checkoutContact.setCustomValidity(t("Enter a valid email address or phone number."));
  }
});
deliveryCityField.addEventListener("input", () => {
  deliveryCityField.setCustomValidity("");
  if (serverDeliveryMinimum?.city !== cityKey(deliveryCityField.value)) serverDeliveryMinimum = undefined;
  setCheckoutError("");
  updateDeliveryEstimate();
});
deliveryCityField.addEventListener("invalid", () => {
  if (!cityKey(deliveryCityField.value)) deliveryCityField.setCustomValidity(t("Enter your delivery city."));
});
deliveryZipField.addEventListener("input", () => deliveryZipField.setCustomValidity(""));
deliveryZipField.addEventListener("invalid", () => {
  if (deliveryZipField.validity.valueMissing || deliveryZipField.validity.patternMismatch) {
    deliveryZipField.setCustomValidity(t("Enter a valid US ZIP code."));
  }
});

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitOrder.disabled || !cart.size || !canOrder()) return;
  const form = new FormData(checkoutForm);
  const channel = form.get("channel");
  const name = form.get("name").trim();
  const contact = form.get("contact").trim();
  const deliveryCity = form.get("deliveryCity").trim();
  if (!cityKey(deliveryCity)) {
    deliveryCityField.setCustomValidity(t("Enter your delivery city."));
    deliveryCityField.reportValidity();
    return;
  }
  if (!channel || !name) {
    setCheckoutError(t("Enter your name and choose a contact method."));
    return;
  }
  if (channel === "website" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
    && !/^\+?\d{7,15}$/.test(contact.replace(/[\s().-]/g, ""))) {
    checkoutContact.setCustomValidity(t("Enter a valid email address or phone number."));
    checkoutContact.reportValidity();
    return;
  }

  const order = {
    items: activeCartLines().map(({ id, quantity, choices }) => ({ id, quantity, ...(choices ? { choices } : {}) })),
    channel,
    name,
    contact,
    deliveryCity,
    deliveryZip: form.get("deliveryZip").trim(),
    deliveryDate: form.get("deliveryDate"),
    note: form.get("note").trim(),
  };
  const payload = JSON.stringify(order);
  if (payload !== lastRequest?.payload) lastRequest = { payload, id: crypto.randomUUID() };
  submittingOrder = true;
  updateDeliveryEstimate();
  submitOrder.textContent = t(channel === "website" && !isPreviewChannel(channel) ? "Sending…" : "Preparing…");
  setCheckoutError("");
  try {
    const result = await post("/api/orders" + languageQuery, { ...order, requestId: lastRequest.id });
    if (!result.order || typeof result.message !== "string") throw new Error("The order couldn’t be loaded. Please retry.");
    for (const { id, quantity, choices } of order.items) {
      const key = makeCartKey(id, choices);
      const remaining = (cart.get(key) || 0) - quantity;
      if (remaining > 0) cart.set(key, remaining);
      else cart.delete(key);
    }
    saveCart();
    checkoutForm.reset();
    serverDeliveryMinimum = undefined;
    renderCart();
    lastRequest = undefined;
    showOrderResult(result, channel);
  } catch (error) {
    if (error.code === "delivery_minimum" && Number.isInteger(error.minimumCents)) {
      serverDeliveryMinimum = { city: cityKey(deliveryCity), cents: error.minimumCents };
      setCheckoutError(t("Below the delivery minimum for this city."));
      if (!updateDeliveryEstimate()) await loadStore();
    } else if (error.code === "menu_price_pending" || error.code === "family_choice_unavailable") {
      await loadStore();
      setCheckoutError(t("The menu changed. Go back to review your cart."));
    } else {
      setCheckoutError(t(error.message));
    }
  } finally {
    submittingOrder = false;
    updateDeliveryEstimate();
    updateCheckoutNote();
  }
});

select("#copy-order").addEventListener("click", async () => {
  const message = select("#order-message");
  const feedback = select("#copy-result");
  try {
    await navigator.clipboard.writeText(message.value);
    feedback.textContent = t("Order message copied.");
  } catch {
    message.focus();
    message.select();
    feedback.textContent = t("Select and copy the order message to use it in your chat.");
  }
});

const languageSwitcher = select(".language-switcher");
document.addEventListener("click", (event) => {
  if (languageSwitcher.open && !languageSwitcher.contains(event.target)) languageSwitcher.open = false;
});
languageSwitcher.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !languageSwitcher.open) return;
  languageSwitcher.open = false;
  select("summary", languageSwitcher).focus();
});

if (locale === "en") renderCart();
void loadStore();
