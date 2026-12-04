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
const channelNote = select("#catering-channel-note");
const channelRadios = all('input[name="channel"]', form);
const result = select("#catering-result");
const resultTitle = select("#catering-result-title");
const message = select("#catering-message");
const copyStatus = select("#catering-copy-status");
const date = select("#catering-date");
const contact = select("#catering-contact");
const guests = select("#catering-guests");
const notes = select("#catering-note");
const channelNames = { email: "Email", whatsapp: "WhatsApp", instagram: "Instagram" };
const maxNoteLength = 600;

let dictionary = {};
let settings;
let pending;
let sending = false;
let familyPackSize = 0;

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
  all("[data-catering-link]").forEach(link => { link.href = languagePrefix + "/catering"; });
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

function isLiveChannel(channel) {
  return Boolean(settings?.[channel]);
}

function setChannelNote() {
  const channel = channelRadios.find(radio => radio.checked)?.value;
  channelNote.textContent = channel && !isLiveChannel(channel) && settings?.previewOrders
    ? t("This will create a test request. No message will be sent.")
    : t("We’ll prepare a message for you to review and send.");
}

function updateChannels() {
  let firstLive;
  let firstAvailable;
  for (const radio of channelRadios) {
    const active = isLiveChannel(radio.value);
    radio.disabled = !active && !settings.previewOrders;
    const label = select('[data-channel-status="' + radio.value + '"]');
    label.textContent = active ? "" : t(settings.previewOrders ? "Test" : "Unavailable");
    label.hidden = active;
    if (active && !firstLive) firstLive = radio;
    if (!radio.disabled && !firstAvailable) firstAvailable = radio;
  }
  if (!channelRadios.some(radio => radio.checked && !radio.disabled)) {
    const radio = firstLive || firstAvailable;
    if (radio) radio.checked = true;
  }
  fields.disabled = Boolean(settings.ordersPaused || !firstAvailable);
  if (settings.ordersPaused) showAvailability("The kitchen is taking a break from orders. Please check back later.");
  else if (!firstAvailable) showAvailability("Catering requests are currently unavailable. Please check back later.");
  else showAvailability("");
  setChannelNote();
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

function showFamilyPacks() {
  for (const description of all("[data-family-pack-included]")) {
    const pack = settings.familyPacks?.find(pack => pack.size === Number(description.dataset.familyPackIncluded));
    description.textContent = pack?.included || t("Tell us which dishes you’d like in this pack.");
  }
}

function familyPackLabel() {
  return familyPackSize ? t("Family order for {count} people", { count: familyPackSize }) : "";
}

function showFamilySelection() {
  const label = familyPackLabel();
  select("#catering-pack-selection").hidden = !label;
  select("#catering-pack-summary").textContent = label;
  notes.maxLength = maxNoteLength - (label ? label.length + 1 : 0);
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
    note: [familyPackLabel(), get("note")].filter(Boolean).join("\n"),
    channel: get("channel"),
  };
}

function permittedHandoff(link, channel) {
  if (!link) return null;
  try {
    const url = new URL(link);
    if (channel === "email" && url.protocol === "mailto:") return url.href;
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (channel === "whatsapp" && url.hostname === "wa.me") return url.href;
    if (channel === "instagram" && ["ig.me", "instagram.com", "www.instagram.com"].includes(url.hostname)) return url.href;
  } catch {
    return null;
  }
  return null;
}

function showResult(data, details) {
  if (!data.order?.number || typeof data.message !== "string") throw new Error("Something went wrong. Please try again.");
  const isTest = data.order.preview === true;
  const handoff = select("#catering-handoff");
  const link = isTest ? null : permittedHandoff(data.url, details.channel);
  const channel = t(channelNames[details.channel]);
  resultTitle.textContent = t(isTest ? "Test catering request recorded" : "Your catering request is ready");
  select("#catering-result-ref").textContent = t("Request {number}", { number: data.order.number });
  if (isTest) {
    select("#catering-result-instructions").textContent = t("This test is visible in the owner dashboard. No message has been sent.");
  } else if (details.channel === "instagram") {
    select("#catering-result-instructions").textContent = t("Copy your request, open Instagram, and paste it into the chat.");
  } else {
    select("#catering-result-instructions").textContent = t("Open {channel} to review and send your request.", { channel });
  }
  handoff.hidden = !link;
  if (link) {
    handoff.href = link;
    if (details.channel === "email") handoff.removeAttribute("target");
    else handoff.target = "_blank";
    handoff.textContent = t("Open {channel}", { channel });
  } else {
    handoff.removeAttribute("href");
  }
  message.value = data.message;
  copyStatus.textContent = "";
  form.hidden = true;
  result.hidden = false;
  resultTitle.focus();
}

channelRadios.forEach(radio => radio.addEventListener("change", setChannelNote));
contact.addEventListener("input", () => contact.setCustomValidity(""));
for (const link of all("[data-family-pack]")) {
  link.addEventListener("click", () => {
    if (sending) return;
    if (form.hidden) resetRequest();
    familyPackSize = Number(link.dataset.familyPack);
    guests.value = String(familyPackSize);
    showFamilySelection();
    showError("");
    select("#request-title").focus({ preventScroll: true });
  });
}
select("#catering-pack-clear").addEventListener("click", () => {
  familyPackSize = 0;
  showFamilySelection();
  showError("");
  guests.focus();
});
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
  if (details.note.length > maxNoteLength) {
    showError("Shorten your notes before sending your request.");
    notes.focus();
    return;
  }
  const signature = JSON.stringify(details);
  if (pending?.signature !== signature) pending = { signature, id: crypto.randomUUID() };
  sending = true;
  fields.disabled = true;
  submit.textContent = t("Preparing…");
  try {
    const response = await getJson("/api/catering" + languageQuery, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...details, requestId: pending.id }),
    });
    showResult(response, details);
  } catch (error) {
    showError(error.message === "Failed to fetch" ? "Something went wrong. Please try again." : error.message);
  } finally {
    sending = false;
    fields.disabled = false;
    submit.textContent = t("Prepare catering request");
  }
});

select("#catering-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(message.value);
    copyStatus.textContent = t("Message copied.");
  } catch {
    message.focus();
    message.select();
    copyStatus.textContent = t("Select and copy the message to send it.");
  }
});

function resetRequest() {
  pending = undefined;
  familyPackSize = 0;
  result.hidden = true;
  form.hidden = false;
  form.reset();
  setDateMinimum();
  showFamilySelection();
  showError("");
  updateChannels();
}

select("#catering-reset").addEventListener("click", () => {
  resetRequest();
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
    // Visitor statistics do not block catering requests.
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
  showFamilySelection();
  showAvailability("Checking request availability…");
  const data = await store;
  if (!data.settings) {
    showAvailability("We couldn’t load the catering form. Refresh the page to try again.");
    return;
  }
  settings = data.settings;
  showStoreDetails();
  showFamilyPacks();
  updateChannels();
  trackVisit();
}

void initialize();
