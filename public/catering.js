"use strict";

const select = (selector, parent = document) => parent.querySelector(selector);
const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const firstPathSegment = location.pathname.split("/")[1];
const locale = ["hy", "ru"].includes(firstPathSegment) ? firstPathSegment : "en";
const languagePrefix = locale === "en" ? "" : "/" + locale;
const languageQuery = locale === "en" ? "" : "?lang=" + locale;
const form = select("#catering-form");
const fields = select("#catering-fields");
const availability = select("#catering-availability");
const errorBox = select("#catering-error");
const submit = select("#catering-submit");
const result = select("#catering-result");
const resultTitle = select("#catering-result-title");
const date = select("#catering-date");
const contact = select("#catering-contact");

let dictionary = {};
let settings;
let pending;
let sending = false;

function t(key, variables = {}) {
  const translation = Object.hasOwn(dictionary, key) ? dictionary[key] : key;
  return translation.replace(/\{(\w+)\}/g, (match, name) => variables[name] ?? match);
}

function applyTranslations() {
  document.documentElement.lang = locale;
  all("[data-i18n]").forEach(node => { node.textContent = t(node.dataset.i18n); });
  all("[data-i18n-label]").forEach(node => { node.setAttribute("aria-label", t(node.dataset.i18nLabel)); });
  all("[data-i18n-alt]").forEach(node => { node.setAttribute("alt", t(node.dataset.i18nAlt)); });
  all("[data-home-link]").forEach(link => { link.href = (languagePrefix || "/") + link.hash; });
  all("[data-event-link]").forEach(link => { link.href = languagePrefix + "/events" + link.hash; });
  all("[data-locale]").forEach(link => {
    if (link.dataset.locale === locale) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  select("#current-language").textContent = locale === "hy" ? "ՀԱՅ" : locale.toUpperCase();
}

async function getJson(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function showAvailability(text) {
  availability.textContent = text ? t(text) : "";
  availability.hidden = !text;
}

function showError(text) {
  errorBox.textContent = text ? t(text) : "";
  errorBox.hidden = !text;
}

function updateAvailability() {
  fields.disabled = Boolean(settings.ordersPaused);
  if (settings.ordersPaused) {
    showAvailability("The kitchen is taking a break from orders. Please check back later.");
  } else if (settings.previewOrders) {
    showAvailability("This is a test request. Use sample contact details.");
  } else {
    showAvailability("");
  }
}

function showStoreDetails() {
  const brand = settings.brand || "HomeFlavor";
  for (const brandLabel of all("[data-brand]")) {
    brandLabel.textContent = brand;
    brandLabel.hidden = brand === "HomeFlavor";
    brandLabel.previousElementSibling.hidden = !brandLabel.hidden;
  }
  select(".site-header .brand").setAttribute("aria-label", t("{brand} home", { brand }));
  const region = settings.deliveryArea || [settings.city, settings.state].filter(Boolean).join(", ");
  const locationNote = select("#catering-location");
  if (region) {
    select("span", locationNote).textContent = t("Delivery area: {area}", { area: region });
    locationNote.hidden = false;
  }
}

function setDateMinimum() {
  const today = new Date();
  const pad = value => String(value).padStart(2, "0");
  date.min = [today.getFullYear(), pad(today.getMonth() + 1), pad(today.getDate())].join("-");
}

function contactLooksValid(value) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
  const digits = value.replace(/\D/g, "");
  return /^\+?[0-9().\s-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
}

function getRequest() {
  const values = new FormData(form);
  const get = name => String(values.get(name) || "").trim();
  return {
    name: get("name"),
    contact: get("contact"),
    deliveryZip: get("deliveryZip"),
    deliveryDate: get("deliveryDate"),
    guests: Number(get("guests")),
    occasion: get("occasion"),
    note: get("note"),
    channel: get("channel"),
  };
}

function showResult(order) {
  if (typeof order?.number !== "string" || !order.number) throw new Error("Something went wrong. Please try again.");
  resultTitle.textContent = t(order.preview ? "Test event request recorded" : "Event request sent");
  select("#catering-result-ref").textContent = t("Request {number}", { number: order.number });
  select("#catering-result-instructions").textContent = t(order.preview
    ? "This test is visible in the owner dashboard. No message has been sent."
    : "The kitchen will reply using the contact details you entered.");
  form.hidden = true;
  result.hidden = false;
  resultTitle.focus();
}

contact.addEventListener("input", () => contact.setCustomValidity(""));
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (sending || fields.disabled) return;
  showError("");
  const details = getRequest();
  if (!contactLooksValid(details.contact)) {
    contact.setCustomValidity(t("Enter a valid email address or phone number."));
    contact.reportValidity();
    return;
  }
  const signature = JSON.stringify(details);
  if (pending?.signature !== signature) pending = { signature, id: crypto.randomUUID() };
  sending = true;
  fields.disabled = true;
  form.setAttribute("aria-busy", "true");
  submit.textContent = t("Sending…");
  try {
    const response = await getJson("/api/events" + languageQuery, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...details, requestId: pending.id }),
    });
    showResult(response.order);
  } catch (error) {
    showError(error.message === "Failed to fetch" ? "Something went wrong. Please try again." : error.message);
  } finally {
    sending = false;
    fields.disabled = false;
    form.removeAttribute("aria-busy");
    submit.textContent = t("Send event request");
  }
});

select("#catering-reset").addEventListener("click", () => {
  pending = undefined;
  result.hidden = true;
  form.hidden = false;
  form.reset();
  setDateMinimum();
  showError("");
  updateAvailability();
  select("#catering-name").focus();
});

function trackVisit() {
  try {
    const key = "apricot-lavash-visit";
    const sessionId = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key, sessionId);
    const referrer = document.referrer ? new URL(document.referrer).origin : "";
    const source = new URLSearchParams(location.search).get("utm_source") || "";
    void getJson("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, referrer, source: source.slice(0, 100) }),
    }).catch(() => {});
  } catch {
    // Visitor statistics do not block event requests.
  }
}

async function initialize() {
  setDateMinimum();
  const translations = locale === "en" ? Promise.resolve({}) : getJson("/assets/storefront-locales.json", { cache: "no-cache" })
    .then(data => data[locale]?.ui || {})
    .catch(() => ({}));
  const store = getJson("/api/store" + languageQuery).catch(() => ({}));
  const localized = await translations;
  if (locale === "en" || Object.keys(localized).length) {
    dictionary = localized;
    applyTranslations();
  }
  showAvailability("Checking request availability…");
  const data = await store;
  if (!data.settings) {
    showAvailability("We couldn’t load the event form. Refresh the page to try again.");
    return;
  }
  settings = data.settings;
  showStoreDetails();
  const contacts = document.createElement("section");
  contacts.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px 24px;padding:24px 16px;background:#472130;color:#fff5df;overflow-wrap:anywhere";
  const heading = document.createElement("strong");
  heading.textContent = ({en:"Event questions",ru:"Вопросы о мероприятиях",hy:"Միջոցառումների հարցեր"})[locale];
  contacts.append(heading);
  function contact(href, text) {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = text;
    link.style.cssText = "color:inherit;text-decoration:underline;text-underline-offset:4px;padding:8px 0";
    contacts.append(link);
  }
  const number = String(settings.whatsapp || "").replace(/\D/g, "");
  if (/^\d{8,15}$/.test(number)) {
    contact("tel:+" + number, "+" + number.replace(/^1(\d{3})(\d{3})(\d{4})$/, "1 ($1) $2-$3"));
    contact("https://wa.me/" + number, "WhatsApp");
  }
  if (settings.email) contact("mailto:" + settings.email, settings.email);
  if (settings.instagram) contact("https://instagram.com/" + encodeURIComponent(settings.instagram), "Instagram @" + settings.instagram);
  if (contacts.childElementCount > 1) document.querySelector("footer")?.before(contacts);
  updateAvailability();
  trackVisit();
}

if (location.hash === "#family-orders") {
  location.replace((languagePrefix || "/") + location.search + "#family-orders");
} else {
  void initialize();
}
