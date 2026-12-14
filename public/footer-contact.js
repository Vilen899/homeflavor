"use strict";

function renderFooterContacts(settings) {
  const section = document.querySelector("#footer-contact");
  if (!section) return;
  const phoneDigits = value => {
    if (typeof value !== "string" || !/^\+?[\d\s().-]+$/.test(value.trim())) return "";
    const digits = value.replace(/\D/g, "");
    return /^[1-9]\d{7,14}$/.test(digits) ? digits : "";
  };
  const displayNumber = digits => "+" + digits.replace(/^1(\d{3})(\d{3})(\d{4})$/, "1 ($1) $2-$3");
  const secureUrl = value => {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  };
  const setLink = (selector, href, text = "") => {
    const link = section.querySelector(selector);
    const value = link.querySelector(".footer-contact-value");
    if (value) {
      value.textContent = text;
      value.hidden = !text;
    }
    link.hidden = !href;
    if (href) link.href = href;
    else link.removeAttribute("href");
  };

  const whatsapp = phoneDigits(settings.whatsapp);
  const phone = phoneDigits(settings.phone) || whatsapp;
  const call = phone ? "tel:+" + phone : "";
  setLink("#footer-phone", call, phone ? displayNumber(phone) : "");
  setLink("#footer-whatsapp", whatsapp ? "https://wa.me/" + whatsapp : "", whatsapp ? displayNumber(whatsapp) : "");
  setLink("#footer-contact-invite", call);
  section.querySelector("#footer-contact-fallback").hidden = Boolean(call);

  const email = typeof settings.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email)
    ? settings.email : "";
  const mail = email ? "mailto:" + encodeURIComponent(email).replace("%40", "@") : "";
  setLink("#footer-email", mail, email);

  const handle = typeof settings.instagram === "string" ? settings.instagram.trim().replace(/^@/, "") : "";
  const isHandle = /^[A-Za-z0-9_.]{1,30}$/.test(handle);
  const instagram = isHandle ? new URL("https://www.instagram.com/" + handle + "/") : secureUrl(settings.instagram);
  const validInstagram = instagram && ["instagram.com", "www.instagram.com", "m.instagram.com"].includes(instagram.hostname);
  setLink("#footer-instagram", validInstagram ? instagram.href : "", isHandle ? "@" + handle : "");

  const facebook = secureUrl(settings.facebook);
  const validFacebook = facebook && ["facebook.com", "www.facebook.com", "m.facebook.com"].includes(facebook.hostname);
  setLink("#footer-facebook", validFacebook ? facebook.href : "");

  const extraLinks = section.querySelector(".footer-contact-links");
  const template = section.querySelector("#footer-contact-extra");
  extraLinks.querySelectorAll("[data-footer-extra]").forEach(link => link.remove());
  let extraCount = 0;
  if (Array.isArray(settings.socialLinks)) {
    for (const entry of settings.socialLinks) {
      const url = secureUrl(entry?.url);
      const label = typeof entry?.label === "string" ? entry.label.trim() : "";
      if (!url || !label) continue;
      const link = template.content.firstElementChild.cloneNode(true);
      link.href = url.href;
      link.querySelector(".footer-contact-label").textContent = label;
      extraLinks.append(link);
      extraCount += 1;
    }
  }
  section.hidden = !(phone || whatsapp || email || validInstagram || validFacebook || extraCount);
}
