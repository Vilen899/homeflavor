const FAMILY_PACK_PRICES = { 5: 11900, 10: 21900, 20: 41900 }
const FAMILY_PACK_SIZES = Object.keys(FAMILY_PACK_PRICES).map(Number)
const FAMILY_PACK_NAME = 'Family Pack for {size}'
const FAMILY_PACK_CONTENTS = 'A charcoal-grilled shish kebab assortment, cheese khachapuri, cooked khinkali, a selection of salads and homemade bread, portioned for {size} guests.'
const FAMILY_CHOICE_OPTIONS = {
  grill: ['khorovats', 'pork-shish-kebab', 'lamb-shish-kebab', 'chicken-shish-kebab', 'lula-kebab'],
  khachapuri: ['cheese-khachapuri', 'meat-khachapuri'],
  salad: ['meat-salad', 'stolichny-salad', 'beet-meat-salad', 'vegetable-salad', 'salad'],
}
const DEFAULT_FAMILY_PACKS = FAMILY_PACK_SIZES.map((size) => ({
  id: `family-pack-${size}`,
  size,
  name: interpolate(FAMILY_PACK_NAME, { size }),
  included: interpolate(FAMILY_PACK_CONTENTS, { size }),
  priceCents: FAMILY_PACK_PRICES[size],
  image: `/assets/menu/family-pack-${size}.webp`,
  available: true,
  translations: {},
}))

import { STARTER_MENU } from './homeflavor-menu.js'

const DEFAULT_SETTINGS = {
  brand: 'HomeFlavor',
  tagline: 'Armenian food, made at home.',
  city: '',
  state: '',
  address: '',
  deliveryArea: '',
  deliveryCities: ['Sunland', 'Sylmar', 'Shadow Hills', 'Tujunga', 'Burbank', 'Glendale'],
  localDeliveryMinimumCents: 5000,
  otherDeliveryMinimumCents: 10000,
  email: '',
  whatsapp: '',
  instagram: '',
  facebook: '',
  socialLinks: [],
  domain: '',
  locale: 'en-US',
  fulfillment: 'Delivery by arrangement',
  announcement: '',
  ordersPaused: false,
  heroTitle: 'From our kitchen',
  heroAccent: 'to your table.',
  heroDescription: 'Homemade Armenian food, delivered. Order everyday favorites or plan a spread for your next gathering.',
  heroImage: '/assets/kitchen-table.webp',
  storyTitle: 'There’s room',
  storyAccent: 'at our table.',
  storyDescription: 'In an Armenian home, there’s always another plate to set out. Our home kitchen cooks Armenian favorites for everyday delivery and gatherings.',
  storyImage: '/assets/story.webp',
  familyPacks: DEFAULT_FAMILY_PACKS,
  translations: {},
}

const LEGACY_SETTINGS = {
  brand: 'Apricot & Lavash',
  fulfillment: 'Pickup by arrangement',
  heroDescription: 'Hand-rolled tolma, bread from the oven, and Armenian favorites made for sharing.',
  storyDescription: 'In an Armenian home, there’s always another plate to set out. That feeling is what inspired Apricot & Lavash, a home kitchen cooking Armenian favorites to order.',
}

const CHANNELS = ['email', 'whatsapp', 'instagram', 'website']
const STATUSES = ['requested', 'confirmed', 'completed', 'cancelled']
const COOKIE = 'apricot_admin'
const SECOND = 1000
const MINUTE = 60 * SECOND
const DAY = 24 * 60 * MINUTE
const SESSION_SECONDS = 8 * 60 * 60
const MAX_BODY_BYTES = 400_000
const STOREFRONT_IMAGES = { heroImage: 'hero', storyImage: 'story' }
const STOREFRONT_IMAGE_PATH = '/media/storefront/'
const LANGUAGES = ['en', 'hy', 'ru']
const CONTENT_TRANSLATION_LIMITS = {
  heroTitle: 100, heroAccent: 100, heroDescription: 700,
  storyTitle: 100, storyAccent: 100, storyDescription: 700,
}
const INCLUDED_TRANSLATION_LIMITS = { included: 700 }
const MENU_TRANSLATION_LIMITS = { name: 100, description: 500, ...INCLUDED_TRANSLATION_LIMITS }
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const MENU_USD = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
})
const encoder = new TextEncoder()

class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

const invalid = (message) => new HttpError(400, message)
const unavailable = (message = 'The site is temporarily unavailable. Please try again shortly.') =>
  new HttpError(503, message)

function json(payload, status = 200, headers = {}) {
  return Response.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  })
}

function boundedText(value, label, max, { required = false } = {}) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw invalid(`${label} must be text.`)
  const result = value.trim()
  if (required && !result) throw invalid(`Enter ${label.toLowerCase()}.`)
  if (result.length > max) throw invalid(`${label} must be at most ${max} characters.`)
  return result
}

function integer(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${label} must be a whole number between ${min} and ${max}.`)
  }
  return value
}

async function readBody(request, maxBytes = MAX_BODY_BYTES) {
  const declared = Number(request.headers.get('Content-Length') || 0)
  if (declared > maxBytes) throw new HttpError(413, 'The request is too large.')
  if (!request.body) throw invalid('Enter a valid request.')
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        throw new HttpError(413, 'The request is too large.')
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
  } finally {
    reader.releaseLock()
  }
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw invalid('Enter a valid JSON object.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw invalid('Enter a valid JSON object.')
  return data
}

function requireDb(env) {
  if (!env.DB) throw unavailable('The site database is not connected.')
  return env.DB
}

function menuItem(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    priceCents: row.price_cents,
    pricePending: Boolean(row.price_pending),
    included: row.included || '',
    image: row.image,
    available: Boolean(row.available),
    featured: Boolean(row.featured),
    sortOrder: row.sort_order,
    translations: JSON.parse(row.translations || '{}'),
  }
}

function menuValues(item) {
  return [
    item.name, item.description, item.category, item.priceCents, item.image,
    Number(item.available), Number(item.featured), item.sortOrder,
    Number(Boolean(item.pricePending)), item.included || '',
  ]
}

async function readSettingsRow(db) {
  const lookup = () => db.prepare('SELECT data FROM site_settings WHERE id = 1').first()
  let row = await lookup()
  if (!row) {
    await db.batch([
      ...STARTER_MENU.map((item) => db.prepare(
        `INSERT OR IGNORE INTO menu_items
          (id, name, description, category, price_cents, image, available, featured, sort_order, price_pending, included, translations)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE id = 1)`,
      ).bind(item.id, ...menuValues(item), JSON.stringify(item.translations))),
      db.prepare('INSERT OR IGNORE INTO site_settings (id, data) VALUES (1, ?)')
        .bind(JSON.stringify(DEFAULT_SETTINGS)),
    ])
    row = await lookup()
  }
  return row
}

function decodeSettings(row) {
  const settings = { ...DEFAULT_SETTINGS, ...JSON.parse(row.data) }
  for (const [key, legacyValue] of Object.entries(LEGACY_SETTINGS)) {
    if (settings[key] === legacyValue) settings[key] = DEFAULT_SETTINGS[key]
  }
  settings.familyPacks = readFamilyPacks(settings.familyPacks)
  return settings
}

function readFamilyPacks(packs) {
  return DEFAULT_FAMILY_PACKS.map((standard) => {
    const saved = Array.isArray(packs) && packs.find((pack) => pack?.size === standard.size)
    if (!saved) return standard
    const hasPrice = Object.hasOwn(saved, 'priceCents')
    return {
      ...standard,
      priceCents: hasPrice ? saved.priceCents : standard.priceCents,
      available: saved.available ?? standard.available,
      included: (hasPrice || saved.included) ? saved.included ?? standard.included : standard.included,
      translations: saved.translations || {},
    }
  })
}

async function readSettings(db) {
  return decodeSettings(await readSettingsRow(db))
}

async function readMenu(db, includeUnavailable = false) {
  const query = includeUnavailable
    ? 'SELECT * FROM menu_items ORDER BY sort_order, name, id'
    : 'SELECT * FROM menu_items WHERE available = 1 ORDER BY sort_order, name, id'
  const { results } = await db.prepare(query).all()
  return results.map(menuItem)
}

function isPreview(env) {
  return env.PREVIEW_ORDERS === 'true'
}

function storefrontImageUrl(settings, key) {
  if (!settings[key].startsWith('data:')) return settings[key]
  const version = settings[`${key}Version`]
  return STOREFRONT_IMAGE_PATH + STOREFRONT_IMAGES[key] + (version ? `?v=${version}` : '')
}

function presentedSettings(settings, env, forAdmin = false) {
  const { heroImageVersion, storyImageVersion, address, ...fields } = settings
  return {
    ...fields,
    ...(forAdmin ? { address } : { deliveryArea: deliveryArea(settings) }),
    heroImage: storefrontImageUrl(settings, 'heroImage'),
    storyImage: storefrontImageUrl(settings, 'storyImage'),
    previewOrders: isPreview(env),
    websiteOrders: true,
  }
}

async function readStore(db, env, forAdmin = false) {
  const settings = await readSettings(db)
  const items = await readMenu(db, forAdmin)
  const fields = presentedSettings(settings, env, forAdmin)
  if (forAdmin) fields.familyChoiceGroups = familyChoiceGroups(items)
  return { settings: fields, items }
}

function normalizeLanguage(value) {
  return LANGUAGES.includes(value) ? value : 'en'
}

async function localeDictionary(request, env, language) {
  if (language === 'en' || !env.ASSETS) return {}
  const response = await fetchAsset(request, env, '/assets/storefront-locales.json')
  if (!response.ok || !response.headers.get('Content-Type')?.includes('json')) return {}
  const dictionary = await response.json()
  return dictionary[language] || {}
}

function localizeFields(source, defaults, dictionary, language, fields) {
  const { translations, ...localized } = source
  const overrides = translations?.[language]
  for (const key of fields) {
    if (overrides?.[key]) {
      localized[key] = overrides[key]
    } else if (source[key] === defaults?.[key] && typeof dictionary?.[key] === 'string') {
      localized[key] = dictionary[key]
    }
  }
  return localized
}

function localizeFamilyPack(pack, language, dictionary) {
  const standard = DEFAULT_FAMILY_PACKS.find((entry) => entry.size === pack.size)
  const copy = dictionary.familyPacks
  const translated = copy?.included ? { included: interpolate(copy.included, { size: pack.size }) } : null
  return {
    ...localizeFields(pack, standard, translated, language, ['included']),
    name: interpolate(copy?.name || FAMILY_PACK_NAME, { size: pack.size }),
  }
}

function localizeMenuFields(item, language, dictionary, fields) {
  return localizeFields(
    item,
    STARTER_MENU.find((initial) => initial.id === item.id),
    dictionary.dishes?.[item.id],
    language,
    fields,
  )
}

function familyChoiceGroups(items) {
  const available = new Map(items.filter((item) => item.available).map((item) => [item.id, item]))
  return Object.entries(FAMILY_CHOICE_OPTIONS).map(([key, ids]) => ({
    key,
    options: ids.map((id) => available.get(id)).filter(Boolean).map(({ id, name }) => ({ id, name })),
  })).filter((group) => group.options.length)
}

function localizeStore({ settings, items }, language, dictionary) {
  const localizedSettings = localizeFields(
    settings, DEFAULT_SETTINGS, dictionary.settings, language,
    [...Object.keys(CONTENT_TRANSLATION_LIMITS), 'tagline', 'fulfillment'],
  )
  const menuFields = Object.keys(MENU_TRANSLATION_LIMITS)
  const localizedItems = items.map((item) => localizeMenuFields(item, language, dictionary, menuFields))
  return {
    settings: {
      ...localizedSettings,
      familyPacks: settings.familyPacks.map((pack) => localizeFamilyPack(pack, language, dictionary)),
      familyChoiceGroups: familyChoiceGroups(localizedItems),
    },
    items: localizedItems,
  }
}

function optionalHttps(input, label) {
  let url
  try {
    url = new URL(input)
  } catch {
    throw invalid(`Enter a valid HTTPS ${label.toLowerCase()}.`)
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw invalid(`Enter a valid HTTPS ${label.toLowerCase()}.`)
  }
  return url
}

function normalizeDomain(value) {
  if (!value) return ''
  const url = optionalHttps(value.includes('://') ? value : `https://${value}`, 'domain name')
  if (!url.hostname.includes('.') || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw invalid('Enter a domain such as example.com.')
  }
  return url.hostname.toLowerCase()
}

function normalizeInstagram(value) {
  if (!value) return ''
  let handle = value.replace(/^@/, '')
  if (value.includes('/')) {
    const url = optionalHttps(value.includes('://') ? value : `https://${value}`, 'Instagram profile')
    if (!['instagram.com', 'www.instagram.com'].includes(url.hostname)) {
      throw invalid('Enter an Instagram profile or @handle.')
    }
    handle = url.pathname.replace(/^\/+|\/+$/g, '')
  }
  if (!/^[a-zA-Z0-9_.]{1,30}$/.test(handle)) throw invalid('Enter an Instagram profile or @handle.')
  return handle
}

function normalizeFacebook(value) {
  if (!value) return ''
  const url = optionalHttps(value.includes('://') ? value : `https://${value}`, 'Facebook profile')
  if (!['facebook.com', 'www.facebook.com', 'm.facebook.com'].includes(url.hostname)) {
    throw invalid('Enter a facebook.com page URL.')
  }
  return url.href
}

function normalizeSocialLinks(value) {
  if (!Array.isArray(value) || value.length > 10) throw invalid('Enter up to 10 social links.')
  return value.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw invalid('Enter a valid social link.')
    const label = boundedText(entry.label, 'Social link label', 40, { required: true })
    const input = boundedText(entry.url, 'Social link URL', 500, { required: true })
    if (!/^https:\/\//i.test(input)) throw invalid('Enter a valid HTTPS social link URL.')
    const url = optionalHttps(input, 'social link URL').href
    return { label, url: boundedText(url, 'Social link URL', 500) }
  })
}

function validateTranslations(data, current = {}, fields) {
  if (data === undefined) return current
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw invalid('Enter valid translations.')
  const next = { ...current }
  for (const language of ['hy', 'ru']) {
    if (!Object.hasOwn(data, language)) continue
    const values = data[language]
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw invalid('Enter valid translations.')
    const localized = { ...next[language] }
    for (const [key, max] of Object.entries(fields)) {
      if (!Object.hasOwn(values, key)) continue
      const value = boundedText(values[key], 'Translation', max)
      if (value) localized[key] = value
      else delete localized[key]
    }
    if (Object.keys(localized).length) next[language] = localized
    else delete next[language]
  }
  return next
}

function validateFamilyPacks(data, current) {
  if (data === undefined) return current
  if (!Array.isArray(data) || data.length > FAMILY_PACK_SIZES.length) {
    throw invalid('Enter the family packs for 5, 10, or 20 people.')
  }
  const previous = new Map(current.map((pack) => [pack.size, pack]))
  const edits = new Map()
  for (const pack of data) {
    if (!pack || !FAMILY_PACK_SIZES.includes(pack.size) || edits.has(pack.size)) {
      throw invalid('Use each family pack size only once.')
    }
    const existing = previous.get(pack.size)
    const available = Object.hasOwn(pack, 'available') ? pack.available : existing.available
    if (typeof available !== 'boolean') throw invalid('Family pack availability must be a checkbox.')
    edits.set(pack.size, {
      ...existing,
      included: Object.hasOwn(pack, 'included') ? boundedText(pack.included, 'What is included', 700) : existing.included,
      priceCents: Object.hasOwn(pack, 'priceCents')
        ? integer(pack.priceCents, 'Family pack price in cents', 1, 1_000_000)
        : existing.priceCents,
      available,
      translations: validateTranslations(pack.translations, existing.translations, INCLUDED_TRANSLATION_LIMITS),
    })
  }
  return FAMILY_PACK_SIZES.map((size) => edits.get(size) || previous.get(size))
}

function deliveryCityLabel(city) {
  return city.normalize('NFKC').trim()
    .replace(/(?:\s*,\s*|\s+)(?:ca|california)\.?$/i, '')
    .trim().replace(/\s+/g, ' ')
}

function deliveryCityKey(city) {
  return deliveryCityLabel(city).toLowerCase()
}

function validateDeliveryCities(value) {
  if (!Array.isArray(value) || value.length > 50) throw invalid('Enter up to 50 local delivery cities.')
  const cities = new Map()
  for (const entry of value) {
    const city = deliveryCityLabel(boundedText(entry, 'Delivery city', 100))
    const key = deliveryCityKey(city)
    if (city && !cities.has(key)) cities.set(key, city)
  }
  return [...cities.values()]
}

async function validateSettings(data, current) {
  const field = (key, label, max, options) =>
    boundedText(Object.hasOwn(data, key) ? data[key] : current[key], label, max, options)
  const deliveryMinimum = (key, label) =>
    integer(Object.hasOwn(data, key) ? data[key] : current[key], label, 0, 100_000_000)
  const email = field('email', 'Email address', 160)
  if (email && !/^[\w.!#$%&'*+\-/=?^\x60{|}~]+@[\w.-]+\.[a-zA-Z]{2,}$/.test(email)) {
    throw invalid('Enter a valid email address.')
  }
  const whatsapp = field('whatsapp', 'WhatsApp number', 35).replace(/[+\s().-]/g, '')
  if (whatsapp && !/^[1-9]\d{7,14}$/.test(whatsapp)) {
    throw invalid('Enter the WhatsApp number with its country code.')
  }
  const locale = field('locale', 'Locale', 40) || DEFAULT_SETTINGS.locale
  try {
    Intl.getCanonicalLocales(locale)
  } catch {
    throw invalid('Enter a valid locale such as en-US.')
  }
  const ordersPaused = Object.hasOwn(data, 'ordersPaused') ? data.ordersPaused : current.ordersPaused
  if (typeof ordersPaused !== 'boolean') throw invalid('Order availability must be a checkbox.')
  const images = await Promise.all(
    Object.keys(STOREFRONT_IMAGES).map((key) => validateStorefrontImage(data, current, key)),
  )
  return {
    brand: field('brand', 'Business name', 90, { required: true }),
    tagline: field('tagline', 'Tagline', 160),
    city: field('city', 'City', 80),
    state: field('state', 'State', 80),
    address: field('address', 'Private address', 200),
    deliveryArea: field('deliveryArea', 'Delivery area', 220),
    deliveryCities: Object.hasOwn(data, 'deliveryCities') ? validateDeliveryCities(data.deliveryCities) : current.deliveryCities,
    localDeliveryMinimumCents: deliveryMinimum('localDeliveryMinimumCents', 'Local delivery minimum in cents'),
    otherDeliveryMinimumCents: deliveryMinimum('otherDeliveryMinimumCents', 'Other delivery minimum in cents'),
    email,
    whatsapp,
    instagram: normalizeInstagram(field('instagram', 'Instagram profile', 150)),
    facebook: normalizeFacebook(field('facebook', 'Facebook page URL', 220)),
    socialLinks: Object.hasOwn(data, 'socialLinks') ? normalizeSocialLinks(data.socialLinks) : current.socialLinks,
    domain: normalizeDomain(field('domain', 'Domain', 220)),
    locale,
    fulfillment: field('fulfillment', 'Delivery details', 220),
    announcement: field('announcement', 'Announcement', 220),
    ordersPaused,
    heroTitle: field('heroTitle', 'Hero title', 100) || DEFAULT_SETTINGS.heroTitle,
    heroAccent: field('heroAccent', 'Hero accent', 100),
    heroDescription: field('heroDescription', 'Hero description', 700),
    storyTitle: field('storyTitle', 'Story title', 100) || DEFAULT_SETTINGS.storyTitle,
    storyAccent: field('storyAccent', 'Story accent', 100),
    storyDescription: field('storyDescription', 'Story description', 700),
    familyPacks: validateFamilyPacks(data.familyPacks, current.familyPacks),
    translations: validateTranslations(data.translations, current.translations, CONTENT_TRANSLATION_LIMITS),
    ...Object.assign({}, ...images),
  }
}

function validateImage(value) {
  const image = boundedText(value, 'Image', 350_000)
  if (!image) return ''
  if (
    /^\/assets\/[a-zA-Z\d./_-]+$/.test(image) &&
    !image.includes('//') && !image.split('/').includes('..')
  ) return image
  if (/^data:image\/(webp|jpeg|png);base64,[a-zA-Z\d+/]+={0,2}$/.test(image)) return image
  return optionalHttps(image, 'image URL').href
}

function inlineImage(image) {
  return image.match(/^data:(image\/(?:webp|jpeg|png));base64,(.+)$/)
}

function decodeImageBase64(encoded) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(encoded)
  return Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))
}

function hasImageSignature(contentType, encoded) {
  let header
  try {
    header = atob(encoded.slice(0, 16))
  } catch {
    return false
  }
  if (contentType === 'image/jpeg') return header.startsWith('\xff\xd8\xff')
  if (contentType === 'image/png') return header.startsWith('\x89PNG\r\n\x1a\n')
  return header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP'
}

async function validateStorefrontImage(data, current, key) {
  const versionKey = `${key}Version`
  if (!Object.hasOwn(data, key)) return { [key]: current[key], [versionKey]: current[versionKey] }
  const input = boundedText(data[key], 'Image', 350_000)
  if (input === storefrontImageUrl(current, key)) return { [key]: current[key], [versionKey]: current[versionKey] }
  if (!input) return { [key]: DEFAULT_SETTINGS[key] }
  const image = validateImage(input)
  const upload = inlineImage(image)
  if (!upload) {
    if (image.length > 2048) throw invalid('The image URL must be at most 2048 characters.')
    return { [key]: image }
  }
  if (upload[2].length % 4 !== 0 || !hasImageSignature(upload[1], upload[2])) {
    throw invalid('Upload a valid WebP, JPEG, or PNG image.')
  }
  return { [key]: image, [versionKey]: (await digest(image)).slice(0, 20) }
}

function validateItem(data, oldItem) {
  const source = { ...oldItem, ...data }
  const category = boundedText(source.category, 'Category', 45, { required: true })
  if (typeof source.available !== 'boolean' || typeof source.featured !== 'boolean') {
    throw invalid('Availability and featured must be checkboxes.')
  }
  if (typeof source.pricePending !== 'boolean') throw invalid('Price pending must be a checkbox.')
  const price = source.pricePending && source.priceCents == null ? oldItem.priceCents ?? 0 : source.priceCents
  return {
    id: oldItem.id,
    name: boundedText(source.name, 'Dish name', 100, { required: true }),
    description: boundedText(source.description, 'Description', 500),
    included: boundedText(source.included, 'What is included', 700),
    category,
    priceCents: integer(price, 'Price in cents', 0, 1_000_000),
    pricePending: source.pricePending,
    image: validateImage(source.image),
    available: source.available,
    featured: source.featured,
    sortOrder: integer(source.sortOrder, 'Display order', 0, 10_000),
    translations: validateTranslations(data.translations, oldItem.translations, MENU_TRANSLATION_LIMITS),
  }
}

function orderRecord(row) {
  const fulfillment = JSON.parse(row.fulfillment_details || '{}')
  return {
    id: row.id,
    number: row.number,
    name: row.customer_name,
    contact: row.contact,
    note: row.note,
    channel: row.channel,
    status: row.status,
    preview: Boolean(row.preview),
    totalCents: row.total_cents,
    items: JSON.parse(row.items),
    createdAt: row.created_at,
    kind: fulfillment.kind || 'delivery',
    deliveryCity: fulfillment.deliveryCity || '',
    deliveryZip: fulfillment.deliveryZip || '',
    deliveryDate: fulfillment.deliveryDate || '',
    guests: fulfillment.guests ?? null,
    occasion: fulfillment.occasion || '',
    quoteCents: fulfillment.quoteCents ?? null,
  }
}

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) =>
  byte.toString(16).padStart(2, '0')).join('')

async function digest(value) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

function orderResponse(row, copy = {}) {
  const order = orderRecord(row)
  const catering = order.kind === 'catering'
  const reference = { brand: row.brand, number: order.number }
  const greeting = catering
    ? copy.cateringGreeting || 'Hello {brand}! I’d like a catering estimate for request {number}.'
    : copy.greeting || 'Hello {brand}! I’d like to request order {number}.'
  const lines = [
    interpolate(greeting, reference),
    '',
  ]
  if (catering) {
    lines.push(interpolate(copy.guests || 'Guests: {guests}', order))
    if (order.occasion) lines.push(interpolate(copy.occasion || 'Occasion: {occasion}', order))
  } else {
    lines.push(
      ...order.items.flatMap((item) => {
        const line = `${item.quantity} × ${item.messageName || item.name} — ${USD.format(item.priceCents * item.quantity / 100)}`
        const details = [line]
        if (item.included) details.push(`  ${item.messageIncluded || item.included}`)
        if (item.choices?.length) {
          details.push(`  ${copy.familyChoiceHeading || 'Selected substitutions:'}`)
          for (const choice of item.choices) {
            const group = choice.key[0].toUpperCase() + choice.key.slice(1)
            const template = copy[`familyChoice${group}`] || `${group}: {name}`
            details.push(`  ${interpolate(template, { name: choice.messageName || choice.name })}`)
          }
        }
        return details
      }),
      '',
      interpolate(copy.total || 'Total: {total}', { total: USD.format(order.totalCents / 100) }),
    )
  }
  if (order.deliveryCity) {
    lines.push(interpolate(copy.deliveryCity || 'Delivery city: {city}', { city: order.deliveryCity }))
    if (!catering) lines.push(copy.freeDelivery || 'Delivery: free')
  }
  if (order.deliveryZip) lines.push(interpolate(copy.deliveryZip || 'Delivery ZIP: {zip}', { zip: order.deliveryZip }))
  if (order.deliveryDate) {
    const template = catering ? copy.eventDate || 'Event date: {date}' : copy.deliveryDate || 'Requested delivery date: {date}'
    lines.push(interpolate(template, { date: order.deliveryDate }))
  }
  if (order.name) lines.push(interpolate(copy.name || 'Name: {name}', order))
  if (order.contact) lines.push(interpolate(copy.contact || 'Contact: {contact}', order))
  if (order.note) {
    const template = catering ? copy.cateringNote || 'Event details: {note}' : copy.deliveryNote || 'Delivery notes: {note}'
    lines.push(interpolate(template, order))
  }
  const message = lines.join('\n')
  let url = null
  if (!order.preview && order.channel !== 'website') {
    if (order.channel === 'email') {
      const address = encodeURIComponent(row.recipient).replace('%40', '@')
      const subjectTemplate = catering ? copy.cateringSubject || 'Catering estimate request {number}' : copy.subject || 'Order request {number}'
      const subject = encodeURIComponent(interpolate(subjectTemplate, reference))
      url = `mailto:${address}?subject=${subject}&body=${encodeURIComponent(message.replaceAll('\n', '\r\n'))}`
    } else if (order.channel === 'whatsapp') {
      url = `https://wa.me/${row.recipient}?text=${encodeURIComponent(message)}`
    } else {
      url = `https://ig.me/m/${encodeURIComponent(row.recipient)}`
    }
  }
  return { order, message, url }
}

function normalizeFamilyChoices(id, value) {
  if (value === undefined) return null
  const invalidChoice = () => new HttpError(400, 'Choose a valid family pack option.', { code: 'family_choice_invalid' })
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalidChoice()
  const groups = Object.keys(value)
  if (!groups.length) return null
  if (!DEFAULT_FAMILY_PACKS.some((pack) => pack.id === id) ||
      groups.some((key) => !Object.hasOwn(FAMILY_CHOICE_OPTIONS, key))) {
    throw invalidChoice()
  }
  const choices = {}
  for (const [key, options] of Object.entries(FAMILY_CHOICE_OPTIONS)) {
    if (!Object.hasOwn(value, key)) continue
    if (!options.includes(value[key])) throw invalidChoice()
    choices[key] = value[key]
  }
  return choices
}

function normalizeOrder(data, kind) {
  const requestId = boundedText(data.requestId, 'Request ID', 100, { required: true })
  if (!/^[a-zA-Z0-9_-]{12,100}$/.test(requestId)) throw invalid('Enter a valid request ID.')
  if (!CHANNELS.includes(data.channel)) throw invalid('Choose how to send your order.')
  const catering = kind === 'catering'
  const deliveryZip = boundedText(data.deliveryZip, 'Delivery ZIP code', 10)
  if ((catering || deliveryZip) && !/^\d{5}(?:-\d{4})?$/.test(deliveryZip)) {
    throw invalid('Enter a valid US ZIP code.')
  }
  const deliveryDate = boundedText(data.deliveryDate, 'Delivery date', 10)
  if (catering || deliveryDate) {
    const date = new Date(`${deliveryDate}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== deliveryDate) {
      throw invalid(catering ? 'Enter a valid event date.' : 'Enter a valid delivery date.')
    }
  }
  const contact = boundedText(data.contact, 'Contact details', 160)
  if (catering || data.channel === 'website') {
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
    const phone = /^\+?\d{7,15}$/.test(contact.replace(/[\s().-]/g, ''))
    if (!email && !phone) throw invalid('Enter a valid email address or phone number.')
  }
  const common = {
    requestId,
    channel: data.channel,
    name: boundedText(data.name, 'Name', 100, { required: catering }),
    contact,
    note: boundedText(data.note, 'Order note', 600),
  }
  const fulfillment = { kind, deliveryZip, deliveryDate }
  if (catering) {
    return {
      ...common,
      fulfillment: {
        ...fulfillment,
        guests: integer(data.guests, 'Guest count', 1, 2000),
        occasion: boundedText(data.occasion, 'Occasion', 100),
      },
    }
  }
  const deliveryCity = deliveryCityLabel(boundedText(data.deliveryCity, 'Delivery city', 100))
  if (deliveryCity) fulfillment.deliveryCity = deliveryCity
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > 30) {
    throw invalid('Choose 1 to 30 dishes for your order.')
  }
  const quantities = new Map()
  for (const entry of data.items) {
    if (!entry || typeof entry !== 'object') throw invalid('Choose a valid dish.')
    const id = boundedText(entry.id, 'Dish ID', 80, { required: true })
    const quantity = integer(entry.quantity, 'Quantity', 1, 99)
    const choices = normalizeFamilyChoices(id, entry.choices)
    const lineKey = JSON.stringify([id, choices])
    const total = (quantities.get(lineKey)?.[1] || 0) + quantity
    if (total > 99) throw invalid('Choose at most 99 portions of a dish.')
    quantities.set(lineKey, choices ? [id, total, choices] : [id, total])
  }
  const selection = [...quantities.values()].sort(([left, , leftChoices], [right, , rightChoices]) =>
    left.localeCompare(right) || JSON.stringify(leftChoices || {}).localeCompare(JSON.stringify(rightChoices || {})),
  )
  return {
    ...common,
    selection,
    ...(deliveryCity || deliveryZip || deliveryDate ? { fulfillment } : {}),
  }
}

function familyPackLine(pack, quantity, language, dictionary) {
  if (!pack.available || !Number.isInteger(pack.priceCents) || pack.priceCents < 1 || pack.priceCents > 1_000_000) {
    throw new HttpError(409, 'A family pack in your cart is no longer available. Check the menu and try again.')
  }
  const localized = localizeFamilyPack(pack, language, dictionary)
  return {
    id: pack.id,
    name: pack.name,
    priceCents: pack.priceCents,
    quantity,
    size: pack.size,
    included: pack.included,
    ...(localized.name !== pack.name ? { messageName: localized.name } : {}),
    ...(localized.included !== pack.included ? { messageIncluded: localized.included } : {}),
  }
}

function orderMessageName(item, language, dictionary) {
  if (language === 'en') return item.name
  return localizeMenuFields(
    { id: item.id, name: item.name, translations: JSON.parse(item.translations || '{}') },
    language,
    dictionary,
    ['name'],
  ).name
}

function familyChoiceSnapshots(choices, dishes, language, dictionary) {
  return Object.entries(choices).map(([key, id]) => {
    const item = dishes.get(id)
    if (!item) {
      throw new HttpError(409, 'A selected family pack option is no longer available. Choose another option and try again.', {
        code: 'family_choice_unavailable',
      })
    }
    const messageName = orderMessageName(item, language, dictionary)
    return { key, id, name: item.name, ...(messageName !== item.name ? { messageName } : {}) }
  })
}

async function resolveDishPrices(db, selection, settings, language, dictionary) {
  const packs = new Map(settings.familyPacks.map((pack) => [pack.id, pack]))
  const dishIds = [...new Set(selection.flatMap(([id, , choices]) => packs.has(id) ? Object.values(choices || {}) : [id]))]
  const placeholders = dishIds.map(() => '?').join(', ')
  const { results } = dishIds.length
    ? await db.prepare(
      `SELECT id, name, price_cents, price_pending, translations FROM menu_items WHERE available = 1 AND id IN (${placeholders})`,
    ).bind(...dishIds).all()
    : { results: [] }
  const dishes = new Map(results.map((item) => [item.id, item]))
  return selection.map(([id, quantity, choices]) => {
    const pack = packs.get(id)
    if (pack) {
      const line = familyPackLine(pack, quantity, language, dictionary)
      if (choices) line.choices = familyChoiceSnapshots(choices, dishes, language, dictionary)
      return line
    }
    const item = dishes.get(id)
    if (!item) throw new HttpError(409, 'A dish is no longer available. Check the menu and try again.')
    if (item.price_pending) {
      throw new HttpError(409, 'A dish in your cart is waiting for a price. Remove it and try again.', { code: 'menu_price_pending' })
    }
    const line = { id, name: item.name, priceCents: item.price_cents, quantity }
    const messageName = orderMessageName(item, language, dictionary)
    return messageName === item.name ? line : { ...line, messageName }
  })
}

async function submitOrder(request, env, db, kind, context) {
  const data = normalizeOrder(await readBody(request, 16_000), kind)
  const city = data.fulfillment?.deliveryCity || ''
  const fingerprint = city
    ? { ...data, fulfillment: { ...data.fulfillment, deliveryCity: deliveryCityKey(city) } }
    : data
  const language = normalizeLanguage(new URL(request.url).searchParams.get('lang'))
  const [requestHash, dictionary] = await Promise.all([
    digest(JSON.stringify(language === 'en' ? fingerprint : { ...fingerprint, language })),
    localeDictionary(request, env, language),
  ])
  const findExisting = () => db.prepare('SELECT * FROM order_requests WHERE request_id = ?')
    .bind(data.requestId).first()
  const respond = (row, status) => {
    if (row.request_hash !== requestHash) throw new HttpError(409, 'Start a new request when you change your order.')
    return json(orderResponse(row, dictionary.order), status)
  }

  const existing = await findExisting()
  if (existing) return respond(existing, 200)

  const settings = await readSettings(db)
  const paused = () => new HttpError(409, 'The kitchen has paused new orders. Please check back soon.')
  if (settings.ordersPaused) throw paused()
  if (kind === 'delivery' && !city) throw invalid('Enter your delivery city.')
  const website = data.channel === 'website'
  const recipient = website ? '' : settings[data.channel]
  const preview = (website || !recipient) && isPreview(env)
  if (!website && !recipient && !preview) {
    throw new HttpError(409, 'This ordering channel is not set up. Choose another available option.')
  }
  const items = data.selection ? await resolveDishPrices(db, data.selection, settings, language, dictionary) : []
  const total = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0)
  if (kind === 'delivery') {
    const localCity = settings.deliveryCities.find((entry) => deliveryCityKey(entry) === deliveryCityKey(city))
    const minimumCents = localCity ? settings.localDeliveryMinimumCents : settings.otherDeliveryMinimumCents
    if (total < minimumCents) {
      throw new HttpError(409, 'Your order does not meet the delivery minimum for this city.', {
        code: 'delivery_minimum', minimumCents,
      })
    }
    if (localCity) data.fulfillment.deliveryCity = localCity
  }
  const id = crypto.randomUUID()
  const number = `AL-${id.replaceAll('-', '').slice(0, 10).toUpperCase()}`
  const inserted = await db.prepare(
    `INSERT INTO order_requests (
      id, request_id, request_hash, number, customer_name, contact, note, channel,
      recipient, brand, status, preview, total_cents, items, created_at, fulfillment_details
    ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?
    WHERE NOT EXISTS (
      SELECT 1 FROM site_settings WHERE id = 1 AND json_extract(data, '$.ordersPaused') = 1
    )
    ON CONFLICT(request_id) DO NOTHING RETURNING *`,
  ).bind(
    id, data.requestId, requestHash, number, data.name, data.contact, data.note, data.channel,
    recipient, settings.brand, Number(preview), total, JSON.stringify(items), new Date().toISOString(),
    JSON.stringify(data.fulfillment || {}),
  ).first()
  if (inserted) {
    if (website && !preview && env.KITCHEN_MAIL) {
      const task = sendKitchenMail(env,id).catch(() => console.error('Kitchen notification pending'))
      if (context?.waitUntil) context.waitUntil(task)
      else await task
    }
    return respond(inserted, 201)
  }
  const concurrent = await findExisting()
  if (concurrent) return respond(concurrent, 200)
  throw paused()
}

function visitSource(request, data) {
  const explicit = typeof data.source === 'string' ? data.source.trim().toLowerCase() : ''
  if (/^[a-z0-9][a-z0-9._ -]{0,39}$/.test(explicit)) return explicit
  if (typeof data.referrer !== 'string' || !data.referrer) return 'Direct'
  try {
    const host = new URL(data.referrer).hostname.replace(/^www\./, '')
    if (!host || host === new URL(request.url).hostname.replace(/^www\./, '')) return 'Direct'
    if (/(^|\.)google\./.test(host)) return 'Google'
    if (/(^|\.)instagram\.com$/.test(host)) return 'Instagram'
    if (/(^|\.)facebook\.com$/.test(host) || host === 'fb.com') return 'Facebook'
    if (host === 'wa.me' || /(^|\.)whatsapp\.com$/.test(host)) return 'WhatsApp'
    return host.slice(0, 120)
  } catch {
    return 'Direct'
  }
}

async function recordVisit(request, db) {
  const data = await readBody(request, 5_000)
  const sessionId = boundedText(data.sessionId, 'Session ID', 100, { required: true })
  if (!/^[a-zA-Z0-9_-]{12,100}$/.test(sessionId)) throw invalid('Enter a valid session ID.')
  const now = new Date()
  await db.prepare(
    'INSERT OR IGNORE INTO site_visits (session_id, bucket, visit_date, source) VALUES (?, ?, ?, ?)',
  ).bind(sessionId, Math.floor(now.getTime() / (15 * SECOND)), now.toISOString().slice(0, 10), visitSource(request, data)).run()
  return json({ ok: true })
}

async function secretKey(password) {
  return crypto.subtle.importKey(
    'raw', encoder.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
  )
}

async function sign(key, value) {
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}

function configuredPassword(env) {
  if (typeof env.ADMIN_PASSWORD !== 'string' || !env.ADMIN_PASSWORD) {
    throw unavailable('The owner sign-in is not set up yet.')
  }
  return env.ADMIN_PASSWORD
}

async function adminAuthKey(env) {
  const secret = env.ADMIN_AUTH_SECRET
  return secretKey(typeof secret === 'string' && secret ? secret : configuredPassword(env))
}

function readAdminCredentials(db) {
  return db.prepare('SELECT salt, verifier FROM admin_credentials WHERE id = 1').first()
}

function bytesFromHex(value) {
  return Uint8Array.from(value.match(/../g), (byte) => Number.parseInt(byte, 16))
}

async function passwordProof(key, salt, password) {
  const peppered = await crypto.subtle.sign('HMAC', key, encoder.encode(`admin-password:${password}`))
  const input = await crypto.subtle.importKey('raw', peppered, 'PBKDF2', false, ['deriveBits'])
  const proof = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: bytesFromHex(salt), iterations: 100_000,
  }, input, 256)
  return `admin-password-verifier:${hex(proof)}`
}

async function matchesAdminPassword(env, key, credentials, password) {
  if (credentials) {
    const proof = await passwordProof(key, credentials.salt, password)
    return crypto.subtle.verify('HMAC', key, bytesFromHex(credentials.verifier), encoder.encode(proof))
  }
  const configured = configuredPassword(env)
  const expected = await crypto.subtle.sign('HMAC', key, encoder.encode(configured))
  return crypto.subtle.verify('HMAC', key, expected, encoder.encode(password))
}

async function adminSessionKey(env, credentials) {
  if (!credentials) return secretKey(configuredPassword(env))
  const key = await adminAuthKey(env)
  const sessionKey = await sign(key, `admin-session-key:${credentials.salt}`)
  return secretKey(sessionKey)
}

function cookie(request, value, maxAge = SESSION_SECONDS) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${COOKIE}=${value}; Path=/api/admin; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`
}

async function countAdminPasswordAttempt(request, db, key) {
  const bucket = Math.floor(Date.now() / (15 * MINUTE))
  const address = request.headers.get('CF-Connecting-IP') || 'local'
  const visitor = await sign(key, `login:${bucket}:${address}`)
  const result = await db.prepare(
    `INSERT INTO login_attempts (visitor, bucket, attempts) VALUES (?, ?, 1)
    ON CONFLICT(visitor, bucket) DO UPDATE SET attempts = MIN(attempts + 1, 9)
    RETURNING attempts`,
  ).bind(visitor, bucket).first()
  if (result.attempts === 1) {
    await db.prepare('DELETE FROM login_attempts WHERE bucket < ?').bind(bucket - 1).run()
  }
  return { visitor, bucket, limited: result.attempts > 8 }
}

function adminPasswordRateLimit() {
  return json({ error: 'Too many password attempts. Try again in 15 minutes.' }, 429, { 'Retry-After': '900' })
}

async function clearAdminPasswordAttempts(db, { visitor, bucket }) {
  await db.prepare('DELETE FROM login_attempts WHERE visitor = ? AND bucket = ?').bind(visitor, bucket).run()
}

async function adminSession(request, key) {
  const expiry = Math.floor(Date.now() / SECOND) + SESSION_SECONDS
  const token = `${expiry}.${crypto.randomUUID()}`
  const signature = await sign(key, `session:${token}`)
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(request, `${token}.${signature}`) })
}

async function login(request, env, db) {
  const data = await readBody(request, 5_000)
  if (typeof data.password !== 'string' || data.password.length > 500) throw invalid('Enter your password.')
  const credentials = await readAdminCredentials(db)
  const key = await adminAuthKey(env)
  const attempt = await countAdminPasswordAttempt(request, db, key)
  if (attempt.limited) return adminPasswordRateLimit()
  if (!(await matchesAdminPassword(env, key, credentials, data.password))) {
    throw new HttpError(401, 'Incorrect password.')
  }

  await clearAdminPasswordAttempts(db, attempt)
  return adminSession(request, await adminSessionKey(env, credentials))
}

async function changeAdminPassword(request, env, db, credentials) {
  const { currentPassword, newPassword } = await readBody(request, 5_000)
  if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 500) {
    throw invalid('Enter your current password.')
  }
  if (typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128 || !newPassword.trim()) {
    throw invalid('Use 12 to 128 characters for the new password.')
  }
  if (currentPassword === newPassword) throw invalid('Choose a password different from your current password.')

  const key = await adminAuthKey(env)
  const attempt = await countAdminPasswordAttempt(request, db, key)
  if (attempt.limited) return adminPasswordRateLimit()
  if (!(await matchesAdminPassword(env, key, credentials, currentPassword))) {
    throw new HttpError(403, 'Incorrect current password.')
  }

  const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
  const verifier = await sign(key, await passwordProof(key, salt, newPassword))
  const response = await adminSession(request, await adminSessionKey(env, { salt }))
  await clearAdminPasswordAttempts(db, attempt)
  const updated = credentials
    ? await db.prepare('UPDATE admin_credentials SET salt = ?, verifier = ? WHERE id = 1 AND salt = ? RETURNING salt')
      .bind(salt, verifier, credentials.salt).first()
    : await db.prepare('INSERT INTO admin_credentials (id, salt, verifier) VALUES (1, ?, ?) ON CONFLICT(id) DO NOTHING RETURNING salt')
      .bind(salt, verifier).first()
  if (!updated) throw new HttpError(409, 'The password changed in another session. Sign in again.')
  return response
}

async function requireAdmin(request, env, db) {
  const cookies = request.headers.get('Cookie') || ''
  const value = cookies.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  const denied = () => new HttpError(401, 'Sign in to open the owner panel.')
  if (!value || !/^\d{10,12}\.[a-f\d-]{36}\.[a-f\d]{64}$/.test(value)) throw denied()
  const [expiry, nonce, signature] = value.split('.')
  if (Number(expiry) <= Math.floor(Date.now() / SECOND)) throw denied()
  const credentials = await readAdminCredentials(db)
  const key = await adminSessionKey(env, credentials)
  const valid = await crypto.subtle.verify(
    'HMAC', key, bytesFromHex(signature), encoder.encode(`session:${expiry}.${nonce}`),
  )
  if (!valid) throw denied()
  return credentials
}

async function dashboard(db, env) {
  const state = await readStore(db, env, true)
  const periodDays = 30
  const now = new Date()
  const start = new Date(now.getTime() - (periodDays - 1) * DAY).toISOString().slice(0, 10)
  const [orderRows, visitStats, orderStats, visitDays, orderDays, sources] = await db.batch([
    db.prepare('SELECT * FROM order_requests ORDER BY created_at DESC LIMIT 250'),
    db.prepare(
      'SELECT COUNT(*) AS visits, COUNT(DISTINCT session_id) AS visitors FROM site_visits WHERE visit_date >= ?',
    ).bind(start),
    db.prepare(
      `WITH requests AS (
        SELECT status, COALESCE(json_extract(fulfillment_details, '$.kind'), 'delivery') AS kind,
          CASE WHEN json_extract(fulfillment_details, '$.kind') = 'catering'
            THEN json_extract(fulfillment_details, '$.quoteCents') ELSE total_cents END AS amount
        FROM order_requests WHERE preview = 0 AND created_at >= ?
      )
      SELECT COUNT(*) AS count,
        COUNT(CASE WHEN kind = 'delivery' THEN 1 END) AS deliveries,
        COUNT(CASE WHEN kind = 'catering' THEN 1 END) AS catering,
        COALESCE(SUM(CASE WHEN status = 'requested' THEN amount ELSE 0 END), 0) AS requested,
        COALESCE(SUM(CASE WHEN status IN ('confirmed', 'completed') THEN amount ELSE 0 END), 0) AS confirmed
      FROM requests`,
    ).bind(start),
    db.prepare('SELECT visit_date AS date, COUNT(*) AS count FROM site_visits WHERE visit_date >= ? GROUP BY visit_date').bind(start),
    db.prepare(
      `SELECT SUBSTR(created_at, 1, 10) AS date, COUNT(*) AS count
      FROM order_requests WHERE preview = 0 AND created_at >= ? GROUP BY date`,
    ).bind(start),
    db.prepare(
      `SELECT source, COUNT(*) AS visits FROM site_visits
      WHERE visit_date >= ? GROUP BY source ORDER BY visits DESC, source LIMIT 25`,
    ).bind(start),
  ])
  const visitsByDate = new Map(visitDays.results.map((row) => [row.date, row.count]))
  const ordersByDate = new Map(orderDays.results.map((row) => [row.date, row.count]))
  const byDay = Array.from({ length: periodDays }, (_, offset) => {
    const date = new Date(now.getTime() - (periodDays - 1 - offset) * DAY).toISOString().slice(0, 10)
    return { date, visits: visitsByDate.get(date) || 0, orders: ordersByDate.get(date) || 0 }
  })
  const visits = visitStats.results[0]
  const totals = orderStats.results[0]
  return json({
    ...state,
    defaultContent: Object.fromEntries(
      Object.keys(CONTENT_TRANSLATION_LIMITS).map((key) => [key, DEFAULT_SETTINGS[key]]),
    ),
    orders: orderRows.results.map(orderRecord),
    stats: {
      periodDays,
      visits: visits.visits,
      visitors: visits.visitors,
      orders: totals.count,
      deliveryOrders: totals.deliveries,
      cateringRequests: totals.catering,
      requestedCents: totals.requested,
      confirmedCents: totals.confirmed,
      byDay,
      bySource: sources.results,
    },
  })
}

async function updateSettings(request, env, db) {
  const data = await readBody(request, 750_000)
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await readSettingsRow(db)
    const settings = await validateSettings(data, decodeSettings(row))
    const saved = await db.prepare(
      'UPDATE site_settings SET data = ? WHERE id = 1 AND data = ? RETURNING id',
    ).bind(JSON.stringify(settings), row.data).first()
    if (saved) return json({ settings: presentedSettings(settings, env, true) })
  }
  throw new HttpError(409, 'Settings changed while you were saving. Refresh and try again.')
}

async function createItem(request, db) {
  const data = await readBody(request)
  await readSettings(db)
  const oldItem = {
    id: crypto.randomUUID(),
    description: '',
    included: '',
    image: '',
    available: true,
    featured: false,
    pricePending: false,
    sortOrder: 100,
  }
  const item = validateItem(data, oldItem)
  await db.prepare(
    `INSERT INTO menu_items
    (id, name, description, category, price_cents, image, available, featured, sort_order, price_pending, included, translations)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(item.id, ...menuValues(item), JSON.stringify(item.translations)).run()
  return json({ item }, 201)
}

async function updateItem(request, db, id) {
  const data = await readBody(request)
  const current = await db.prepare('SELECT * FROM menu_items WHERE id = ?').bind(id).first()
  if (!current) throw new HttpError(404, 'That dish was not found.')
  const item = validateItem(data, menuItem(current))
  const row = await db.prepare(
    `UPDATE menu_items SET name = ?, description = ?, category = ?, price_cents = ?,
    image = ?, available = ?, featured = ?, sort_order = ?, price_pending = ?, included = ?, translations = ?
    WHERE id = ? RETURNING *`,
  ).bind(...menuValues(item), JSON.stringify(item.translations), id).first()
  if (!row) throw new HttpError(404, 'That dish was not found.')
  return json({ item: menuItem(row) })
}

async function updateOrder(request, db, id) {
  const data = await readBody(request, 5_000)
  const hasStatus = Object.hasOwn(data, 'status')
  const hasQuote = Object.hasOwn(data, 'quoteCents')
  if (!hasStatus && !hasQuote) throw invalid('Choose a status or enter a catering quote.')
  if (hasStatus && !STATUSES.includes(data.status)) throw invalid('Choose a valid order status.')
  const quote = hasQuote && data.quoteCents !== null
    ? integer(data.quoteCents, 'Quote in cents', 1, 100_000_000)
    : null
  if (hasQuote) {
    const current = await db.prepare('SELECT fulfillment_details FROM order_requests WHERE id = ?').bind(id).first()
    if (!current) throw new HttpError(404, 'That order was not found.')
    if (JSON.parse(current.fulfillment_details).kind !== 'catering') throw invalid('Only catering requests can have a quote.')
  }
  const row = await db.prepare(
    `UPDATE order_requests SET status = COALESCE(?, status),
      fulfillment_details = CASE WHEN ? THEN json_set(fulfillment_details, '$.quoteCents', ?)
        ELSE fulfillment_details END WHERE id = ? RETURNING *`,
  ).bind(hasStatus ? data.status : null, Number(hasQuote), quote, id).first()
  if (!row) throw new HttpError(404, 'That order was not found.')
  return json({ order: orderRecord(row) })
}

function verifyOrigin(request) {
  const origin = request.headers.get('Origin')
  if (origin && origin !== new URL(request.url).origin) {
    throw new HttpError(403, 'Open the site directly to make this request.')
  }
}

async function handleApi(request, env, path, context) {
  const { method } = request
  if (method !== 'GET' && method !== 'HEAD') verifyOrigin(request)
  if (path === '/api/store' && method === 'GET') {
    const language = normalizeLanguage(new URL(request.url).searchParams.get('lang'))
    const [store, dictionary] = await Promise.all([
      readStore(requireDb(env), env),
      localeDictionary(request, env, language),
    ])
    return json(localizeStore(store, language, dictionary))
  }
  if (path === '/api/visit' && method === 'POST') return recordVisit(request, requireDb(env))
  if (method === 'POST' && (path === '/api/orders' || path === '/api/catering' || path === '/api/events')) {
    return submitOrder(request, env, requireDb(env), path === '/api/orders' ? 'delivery' : 'catering', context)
  }
  if (path === '/api/admin/login' && method === 'POST') return login(request, env, requireDb(env))
  if (path === '/api/admin/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(request, '', 0) })
  }
  if (path.startsWith('/api/admin/')) {
    const db = requireDb(env)
    const credentials = await requireAdmin(request, env, db)
    if (path === '/api/admin/password' && method === 'PUT') return changeAdminPassword(request, env, db, credentials)
    if (path === '/api/admin/dashboard' && method === 'GET') return dashboard(db, env)
    if (path === '/api/admin/settings' && method === 'PUT') return updateSettings(request, env, db)
    if (path === '/api/admin/items' && method === 'POST') return createItem(request, db)
    const item = path.match(/^\/api\/admin\/items\/([a-zA-Z0-9_-]+)$/)
    if (item && method === 'PUT') return updateItem(request, db, item[1])
    if (item && method === 'DELETE') {
      await db.prepare('DELETE FROM menu_items WHERE id = ?').bind(item[1]).run()
      return json({ ok: true })
    }
    const order = path.match(/^\/api\/admin\/orders\/([a-zA-Z0-9_-]+)$/)
    if (order && method === 'PATCH') return updateOrder(request, db, order[1])
  }
  throw new HttpError(404, 'That endpoint was not found.')
}

const escapeMarkup = (value) => String(value).replace(/[&<>"']/g, (symbol) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[symbol])

const PUBLIC_PAGE_ASSETS = {
  home: '/index.html',
  events: '/catering.html',
  about: '/about.html',
  delivery: '/delivery.html',
}

function localePath(language, family = 'home') {
  const prefix = language === 'en' ? '' : `/${language}`
  return (prefix + (family === 'home' ? '' : `/${family}`)) || '/'
}

function canonicalUrl(settings, env, language = 'en', family = 'home') {
  return settings.domain && !isPreview(env) ? `https://${settings.domain}${localePath(language, family)}` : ''
}

function languageAlternates(canonical, family) {
  const origin = new URL(canonical).origin
  return [
    ...LANGUAGES.map((language) => [language, origin + localePath(language, family)]),
    ['x-default', origin + localePath('en', family)],
  ]
}

function deliveryArea(settings) {
  return settings.deliveryArea || settings.deliveryCities.join(', ') || [settings.city, settings.state].filter(Boolean).join(', ')
}

const READY_TO_COOK_CATEGORY = 'Ready to Cook'

function publicCategoryName(category, dictionary) {
  return dictionary.categories?.[category] || (category === 'Sides' ? 'Salads' : category)
}

function menuGroups(items) {
  const groups = new Map(['Mains', 'Bakery & Desserts', 'Breads', 'Sides', READY_TO_COOK_CATEGORY].map((category) => [category, []]))
  for (const item of items) {
    const category = ['Bakery', 'Desserts'].includes(item.category) ? 'Bakery & Desserts' : item.category
    if (!groups.has(category)) groups.set(category, [])
    groups.get(category).push(item)
  }
  return [...groups].filter(([, dishes]) => dishes.length)
}

function kitchenSchema(settings, items, canonical, language, dictionary, family, pageMetadata) {
  const origin = new URL(canonical).origin
  const sameAs = [
    settings.instagram && `https://www.instagram.com/${settings.instagram}/`,
    settings.facebook,
  ].filter(Boolean)
  const kitchen = {
    '@type': 'FoodEstablishment',
    '@id': `${origin}/#kitchen`,
    name: settings.brand,
    url: origin + localePath(language),
    description: settings.tagline,
    image: new URL(settings.heroImage, canonical).href,
    logo: new URL('/assets/homeflavor-mark.png', canonical).href,
    servesCuisine: 'Armenian',
  }
  if (family === 'home') {
    kitchen.hasMenu = {
      '@type': 'Menu',
      url: `${canonical}#menu`,
      inLanguage: language,
      hasMenuSection: menuGroups(items).map(([category, dishes]) => ({
        '@type': 'MenuSection',
        name: publicCategoryName(category, dictionary),
        hasMenuItem: dishes.map((item) => {
          const dish = { '@type': 'MenuItem', name: item.name, description: item.description }
          if (!item.pricePending) {
            dish.offers = { '@type': 'Offer', price: (item.priceCents / 100).toFixed(2), priceCurrency: 'USD' }
          }
          if (item.image.startsWith('/') || item.image.startsWith('https://')) {
            dish.image = new URL(item.image, canonical).href
          }
          return dish
        }),
      })),
    }
    const availablePacks = settings.familyPacks.filter((pack) => pack.available)
    if (availablePacks.length) {
      kitchen.hasMenu.hasMenuSection.push({
        '@type': 'MenuSection',
        name: dictionary.ui?.['Family orders'] || 'Family orders',
        url: `${canonical}#family-orders`,
        hasMenuItem: availablePacks.map((pack) => ({
          '@type': 'MenuItem',
          name: pack.name,
          ...(pack.included ? { description: pack.included } : {}),
          offers: { '@type': 'Offer', price: (pack.priceCents / 100).toFixed(2), priceCurrency: 'USD' },
        })),
      })
    }
  }
  if (sameAs.length) kitchen.sameAs = sameAs
  if (settings.email) kitchen.email = settings.email
  if (settings.whatsapp) kitchen.telephone = `+${settings.whatsapp}`
  const area = deliveryArea(settings)
  const areaServed = settings.deliveryCities?.length
    ? settings.deliveryCities.map(name => ({ '@type': 'City', name }))
    : area ? { '@type': 'Place', name: area } : undefined
  if (areaServed) kitchen.areaServed = areaServed
  const service = (kind, name, page) => ({
    '@type': 'Service',
    '@id': `${origin}${localePath('en', page)}#${kind}`,
    name,
    serviceType: name,
    provider: { '@id': kitchen['@id'] },
    url: origin + localePath(language, page),
    areaServed,
  })
  const graph = [kitchen]
  if (family === 'home' || family === 'events') {
    graph.push(service('events', dictionary.seo?.cateringService || 'Armenian food for events', 'events'))
  }
  if (family === 'home' || family === 'delivery') {
    graph.push({
      ...service('delivery', dictionary.seo?.deliveryService || 'Armenian food delivery', 'delivery'),
      '@id': `${origin}/#delivery`,
    })
  }
  if (family === 'about') {
    graph.push({
      '@type': 'AboutPage', '@id': `${canonical}#about`, url: canonical, inLanguage: language,
      name: pageMetadata.title, description: pageMetadata.description, mainEntity: { '@id': kitchen['@id'] },
    })
  }
  if (family === 'about' || family === 'delivery') {
    const label = family === 'about' ? 'About us' : 'Delivery'
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: { en: 'Home', hy: 'Գլխավոր', ru: 'Главная' }[language], item: origin + localePath(language) },
        { '@type': 'ListItem', position: 2, name: dictionary.ui?.[label] || label, item: canonical },
      ],
    })
  }
  const schema = { '@context': 'https://schema.org', '@graph': graph }
  return `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`
}

const iconMarkup = (name) => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`

function interpolate(template, values) {
  return template.replace(/\{(\w+)\}/g, (original, key) => Object.hasOwn(values, key) ? values[key] : original)
}

function menuCardMarkup(item, category, ui) {
  const id = escapeMarkup(item.id)
  const name = escapeMarkup(item.name)
  const priceAttribute = item.pricePending ? 'data-price-pending' : `data-price="${item.priceCents}"`
  const includedLabel = ui['Includes {items}'] || 'Includes {items}'
  const included = item.included
    ? `<p class="card-included">${escapeMarkup(interpolate(includedLabel, { items: item.included }))}</p>`
    : ''
  const addLabel = escapeMarkup(interpolate(ui['Add {name} to cart'] || 'Add {name} to cart', { name: item.name }))
  const price = item.pricePending
    ? `<span class="price-pending">${escapeMarkup(ui['Price to be confirmed'] || 'Price to be confirmed')}</span>`
    : `<span class="price">${MENU_USD.format(item.priceCents / 100)}</span>
      <button type="button" class="add-button" data-add="${id}" aria-label="${addLabel}">${iconMarkup('plus')}</button>`
  const image = item.image
    ? `<img class="dish-photo" src="${escapeMarkup(item.image)}" alt="${name}" width="760" height="484" loading="lazy" decoding="async">`
    : `<div class="photo-placeholder" aria-hidden="true">${iconMarkup('bag')}</div>`
  return `<article class="menu-card" data-id="${id}" data-category="${escapeMarkup(category)}" ${priceAttribute}>
      ${image}
      <div class="card-body">
        <h4 class="dish-name">${name}</h4>
        <p class="card-description">${escapeMarkup(item.description)}</p>
        ${included}
        <div class="card-bottom">${price}</div>
      </div>
    </article>`
}

function menuMarkup(items, dictionary) {
  const ui = dictionary.ui || {}
  if (!items.length) {
    return `<p class="menu-notice">${escapeMarkup(ui['The menu will be updated soon.'] || 'The menu will be updated soon.')}</p>`
  }
  return menuGroups(items).map(([category, dishes], index) => {
    const headingId = 'menu-category-' + (index + 1)
    const label = escapeMarkup(publicCategoryName(category, dictionary))
    const anchor = category === READY_TO_COOK_CATEGORY ? ' id="ready-to-cook"' : ''
    return `<section class="menu-group"${anchor} data-category="${escapeMarkup(category)}" aria-labelledby="${headingId}">
      <h3 class="menu-group-title" id="${headingId}">${label}</h3>
      <div class="menu-grid">${dishes.map((item) => menuCardMarkup(item, category, ui)).join('\n')}</div>
    </section>`
  }).join('\n')
}

function homeFamilyPackMarkup(packs, dictionary, groups = []) {
  const ui = dictionary.ui || {}
  if (!packs?.length) {
    const notice = ui['The family packs will be updated soon.'] || 'The family packs will be updated soon.'
    return `<p class="family-pack-notice">${escapeMarkup(notice)}</p>`
  }
  const groupData = `<template id="family-choice-data">${groups.map((group) =>
    `<select data-family-choice-group="${escapeMarkup(group.key)}">${group.options.map((option) =>
      `<option value="${escapeMarkup(option.id)}">${escapeMarkup(option.name)}</option>`,
    ).join('')}</select>`,
  ).join('')}</template>`
  return groupData + packs.map((pack) => {
    const name = escapeMarkup(pack.name)
    const label = escapeMarkup(interpolate(ui['Add {name} to cart'] || 'Add {name} to cart', { name: pack.name }))
    const includes = interpolate(ui['Includes {items}'] || 'Includes {items}', { items: pack.included })
    const add = pack.available
      ? `<button type="button" class="add-button" data-add="${escapeMarkup(pack.id)}" aria-label="${label}">${iconMarkup('plus')}</button>`
      : `<span class="price-pending">${escapeMarkup(ui.Unavailable || 'Unavailable')}</span>`
    const alt = interpolate(ui['Illustrative photo of {name}'] || 'Illustrative photo of {name}', { name: pack.name })
    const image = pack.image
      ? `<img class="family-pack-photo" src="${escapeMarkup(pack.image)}" alt="${escapeMarkup(alt)}" width="760" height="570" loading="lazy" decoding="async">`
      : ''
    const customizeLabel = interpolate(ui['Customize {name}'] || 'Customize {name}', { name: pack.name })
    const customize = groups.length && pack.available
      ? `<button type="button" class="button button-outline family-pack-customize" data-customize-pack="${escapeMarkup(pack.id)}" aria-haspopup="dialog" aria-label="${escapeMarkup(customizeLabel)}">${escapeMarkup(ui['Customize pack'] || 'Customize pack')}</button>`
      : ''
    return `<article class="family-pack-card" data-id="${escapeMarkup(pack.id)}" data-size="${pack.size}" data-price="${pack.priceCents}" data-included="${escapeMarkup(pack.included)}"${pack.available ? '' : ' data-unavailable'}>
      ${image}
      <div class="family-pack-body">
        <h3 class="family-pack-name">${name}</h3>
        ${pack.included ? `<p class="family-pack-included">${escapeMarkup(includes)}</p>` : ''}
        <div class="card-bottom"><span class="price">${MENU_USD.format(pack.priceCents / 100)}</span>${add}</div>
        ${customize}
      </div>
    </article>`
  }).join('\n')
}

const HERO_IMAGE_ALT = 'An Armenian table with grilled khorovats, grape leaf tolma, lavash, and pomegranate'

function storefrontImageAlt(settings, key, seo = {}) {
  if (key === 'storyImage') {
    if (settings.storyImage === DEFAULT_SETTINGS.storyImage) {
      return seo.storyImageAlt || 'Lavash and fresh Armenian flatbreads on a kitchen table'
    }
    return interpolate(seo.storyCustomImageAlt || 'A photo from {brand}', settings)
  }
  return settings.heroImage === DEFAULT_SETTINGS.heroImage
    ? seo.ogImageAlt || HERO_IMAGE_ALT
    : interpolate(seo.ogCustomImageAlt || 'Armenian home cooking from {brand}', settings)
}

function contactMarkup(template, settings, dictionary) {
  const phoneDigits = (value) => {
    const digits = typeof value === 'string' ? value.replace(/[+\s().-]/g, '') : ''
    return /^[1-9]\d{7,14}$/.test(digits) ? digits : ''
  }
  const httpsUrl = (value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && !url.username && !url.password ? url : null
    } catch {
      return null
    }
  }
  const show = (tag) => tag.replace(/\shidden(?=\s|>)/, '')
  const linked = (tag, href) => show(tag).replace(/>$/, () => ` href="${escapeMarkup(href)}">`)
  const phoneLabel = (digits) => digits ? '+' + digits.replace(/^1(\d{3})(\d{3})(\d{4})$/, '1 ($1) $2-$3') : ''
  const whatsapp = phoneDigits(settings.whatsapp)
  const phone = phoneDigits(settings.phone) || whatsapp
  const rawEmail = typeof settings.email === 'string' ? settings.email.trim() : ''
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : ''
  const handle = typeof settings.instagram === 'string' ? settings.instagram.trim().replace(/^@/, '') : ''
  const instagram = /^[A-Za-z0-9_.]{1,30}$/.test(handle) ? handle : ''
  const facebook = httpsUrl(settings.facebook)
  const call = phone && `tel:+${phone}`
  const links = {
    'quick-contact-phone': call,
    'quick-contact-whatsapp': whatsapp && `https://wa.me/${whatsapp}`,
    'footer-phone': call,
    'footer-contact-invite': call,
    'footer-whatsapp': whatsapp && `https://wa.me/${whatsapp}`,
    'footer-email': email && `mailto:${encodeURIComponent(email).replace('%40', '@')}`,
    'footer-instagram': instagram && `https://www.instagram.com/${instagram}/`,
    'footer-facebook': facebook && ['facebook.com', 'www.facebook.com', 'm.facebook.com'].includes(facebook.hostname) ? facebook.href : '',
  }
  const labels = {
    'footer-phone': phoneLabel(phone),
    'footer-whatsapp': phoneLabel(whatsapp),
    'footer-email': email,
    'footer-instagram': instagram && `@${instagram}`,
  }
  const extraTemplate = template.match(/<template id="footer-contact-extra">\s*(<a\b[\s\S]*?<\/a>)/)?.[1]
  const extraLinks = extraTemplate && Array.isArray(settings.socialLinks)
    ? settings.socialLinks.flatMap((entry) => {
      const label = typeof entry?.label === 'string' ? entry.label.trim() : ''
      const url = httpsUrl(entry?.url)
      if (!label || !url) return []
      return [extraTemplate.replace(/<a\b[^>]*>/, (tag) => linked(tag, url.href))
        .replace(/(<span class="footer-contact-label">)[^<]*/, (_, tag) => tag + escapeMarkup(label))]
    }).join('\n')
    : ''
  if (!extraLinks && !Object.values(links).some(Boolean)) return template
  return template
    .replace(/<(?:nav|section)\b[^>]*\bid="(?:quick-contacts|footer-contact)"[^>]*>/g, show)
    .replace(/<a\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/a>/g, (element, id) => {
      if (!Object.hasOwn(links, id) || !links[id]) return element
      return element.replace(/<a\b[^>]*>/, (tag) => linked(tag, links[id]))
        .replace(/(<bdi\b[^>]*class="footer-contact-value"[^>]*>)[^<]*/, (_, tag) => tag + escapeMarkup(labels[id] || ''))
    })
    .replace(/(<bdi id="quick-contact-number"[^>]*>)[^<]*/, (_, tag) => tag + escapeMarkup(phoneLabel(phone)))
    .replace(/(<p\b[^>]*\bid="quick-contact-note"[^>]*>)[^<]*/, (element, tag) => {
      if (!phone) return element
      const key = whatsapp ? 'For custom orders, call us by phone or on WhatsApp.' : 'Call us to discuss a custom order.'
      return show(tag).replace(/data-i18n="[^"]*"/, () => `data-i18n="${escapeMarkup(key)}"`)
        + escapeMarkup(dictionary.ui?.[key] || key)
    })
    .replace(/<span\b[^>]*\bid="footer-contact-fallback"[^>]*>/, (tag) => phone ? tag : show(tag))
    .replace('<template id="footer-contact-extra">', () => extraLinks + '<template id="footer-contact-extra">')
}

function storefrontMarkup(template, settings, dictionary) {
  return contactMarkup(template, settings, dictionary)
    .replace(/(<span data-brand>)[^<]*/g, (_, tag) => tag + escapeMarkup(settings.brand))
    .replace(/(<p id="footer-tagline">)[^<]*/, (_, tag) => tag + escapeMarkup(settings.tagline))
    .replace(/(<h3 id="(local|other)-delivery-minimum"[^>]*>)[^<]*/g, (_, tag, tier) => {
      const amount = MENU_USD.format(settings[`${tier}DeliveryMinimumCents`] / 100)
      const text = dictionary.ui?.['Free delivery from {minimum}'] || 'Free delivery from {minimum}'
      return tag + escapeMarkup(interpolate(text, { minimum: amount }))
    })
    .replace(/(<p id="local-delivery-cities">)[^<]*/, (_, tag) =>
      tag + escapeMarkup(settings.deliveryCities.join(' · ')),
    )
    .replace(/<p\b[^>]*\bid="pause-notice"[^>]*>/, (tag) =>
      settings.ordersPaused ? tag.replace(/\shidden(?=\s|>)/, '') : tag,
    )
    .replace(/<!-- store-(hero|story)-(title|accent|description) -->[\s\S]*?<!-- \/store-\1-\2 -->/g, (_, section, part) => {
      const field = section + part[0].toUpperCase() + part.slice(1)
      return escapeMarkup(settings[field])
    })
    .replace(/<img data-setting="(heroImage|storyImage)" src="[^"]*"[^>]*>/g, (tag, key) => {
      const photo = tag.replace(/src="[^"]*"/, () => `src="${escapeMarkup(settings[key])}"`)
      return photo.replace(/alt="[^"]*"/, () => `alt="${escapeMarkup(storefrontImageAlt(settings, key, dictionary.seo))}"`)
    })
}

function unescapeMarkup(value) {
  return value.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, entity) => ({
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'",
  })[entity])
}

function localizeMarkup(template, language, dictionary, family) {
  const ui = dictionary.ui || {}
  const attributeNames = { placeholder: 'placeholder', label: 'aria-label', alt: 'alt' }
  return template
    .replace(/(<html\b[^>]*\blang=")[^"]*"/, (_, open) => `${open}${language}"`)
    .replace(/(<([a-z][a-z\d-]*)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/\2>)/gi, (tag, open, _type, key, close) => {
      const translation = ui[unescapeMarkup(key)]
      return typeof translation === 'string' ? `${open}${escapeMarkup(translation)}${close}` : tag
    })
    .replace(/<[a-z][a-z\d-]*\b[^>]*\bdata-i18n-(?:placeholder|label|alt)="[^"]*"[^>]*>/gi, (tag) => {
      let localized = tag
      for (const [suffix, attribute] of Object.entries(attributeNames)) {
        const key = tag.match(new RegExp(`\\bdata-i18n-${suffix}="([^"]*)"`))?.[1]
        if (!key || typeof ui[unescapeMarkup(key)] !== 'string') continue
        const value = escapeMarkup(ui[unescapeMarkup(key)])
        localized = localized.replace(new RegExp(`(\\s${attribute}=")[^"]*"`), (_, open) => `${open}${value}"`)
      }
      return localized
    })
    .replace(/<a\b[^>]*\bdata-locale="(en|hy|ru)"[^>]*>/g, (tag, locale) => {
      const cleaned = tag.replace(/\saria-current="page"/, '')
        .replace(/href="[^"]*"/, () => `href="${localePath(locale, family)}"`)
      return locale === language ? cleaned.replace(/>$/, ' aria-current="page">') : cleaned
    })
    .replace(/<a\b[^>]*\bdata-(?:event|catering)-link\b[^>]*>/g, (tag) =>
      tag.replace(/href="[^"?#]*([?#][^"]*)?"/, (_, suffix = '') => `href="${localePath(language, 'events')}${suffix}"`),
    )
    .replace(/<a\b[^>]*\bdata-home-link\b[^>]*>/g, (tag) =>
      tag.replace(/href="[^"?#]*([?#][^"]*)?"/, (_, suffix = '') => `href="${localePath(language)}${suffix}"`),
    )
    .replace(/<a\b[^>]*\bdata-about-link\b[^>]*>/g, (tag) =>
      tag.replace(/href="[^"#?]*([?#][^"]*)?"/, (_, suffix = '') => `href="${localePath(language, 'about')}${suffix}"`),
    )
    .replace(/<a\b[^>]*\bdata-delivery-link\b[^>]*>/g, (tag) =>
      tag.replace(/href="[^"?#]*([?#][^"]*)?"/, (_, suffix = '') => `href="${localePath(language, 'delivery')}${suffix}"`),
    )
    .replace(/(<[a-z][a-z\d-]*\b[^>]*\bid="current-language"[^>]*>)[^<]*/i, (_, open) => open + language.toUpperCase())
}

function seoHtml(template, settings, items, canonical, origin, language, dictionary, family) {
  const events = family === 'events'
  const area = [settings.city, settings.state].filter(Boolean).join(', ')
  const seo = dictionary.seo || {}
  const about = family === 'about'
  const delivery = family === 'delivery'
  const titleKey = { home: 'title', events: 'cateringTitle', about: 'aboutTitle', delivery: 'deliveryTitle' }[family]
  const descriptionKey = { home: 'description', events: 'cateringDescription', about: 'aboutDescription', delivery: 'deliveryDescription' }[family]
  const location = area ? ' in {location}' : ''
  const titleDefaults = {
    home: `{brand} | Armenian Food Delivery and Event Orders${location}`,
    events: `{brand} | Order Armenian Food for Your Event${location}`,
    about: 'About {brand} | Armenian Home Cooking',
    delivery: `Armenian Food Delivery${location} | {brand}`,
  }
  const descriptionDefaults = {
    home: `Order homemade Armenian food for delivery from {brand}${location}, or request a quote for your next event.`,
    events: `Request homemade Armenian food from {brand}${location} for a party, family gathering or group event.`,
    about: 'Meet the Armenian home kitchen behind {brand}. Explore home-cooked meals, family orders and dishes for celebrations.',
    delivery: `Check the delivery area and order minimums for Armenian home cooking and family packs from {brand}${location}.`,
  }
  const locationSuffix = area && !about ? 'WithLocation' : ''
  const title = interpolate(
    seo[titleKey + locationSuffix] || (delivery && seo[titleKey]) || titleDefaults[family],
    { brand: settings.brand, location: area },
  )
  const description = interpolate(
    seo[descriptionKey + locationSuffix] || (delivery && seo[descriptionKey]) || descriptionDefaults[family],
    { brand: settings.brand, location: area },
  )
  const cities = (delivery ? settings.deliveryCities?.slice(0, 3) : settings.deliveryCities)?.join(', ')
  const includeCities = cities && !area && !about && (!delivery || language === 'en')
  const localDescription = includeCities ? description + ' ' + ({en:'Delivery',hy:'Առաքում',ru:'Доставка'})[language] + ': ' + cities + '.' : description
  const canonicalMarkup = canonical
    ? [
      `<link rel="canonical" href="${escapeMarkup(canonical)}">`,
      ...languageAlternates(canonical, family).map(([locale, url]) => `<link rel="alternate" hreflang="${locale}" href="${escapeMarkup(url)}">`),
      `<meta property="og:url" content="${escapeMarkup(canonical)}">`,
    ].join('\n')
    : '<meta name="robots" content="noindex, nofollow">'
  const image = escapeMarkup(new URL(events ? '/assets/catering-table.webp' : settings[about ? 'storyImage' : 'heroImage'], canonical || origin).href)
  const imageAlt = events
    ? seo.cateringImageAlt || 'Armenian dishes laid out on a table for a gathering'
    : storefrontImageAlt(settings, about ? 'storyImage' : 'heroImage', seo)
  const shareMarkup = [
    `<meta property="og:site_name" content="${escapeMarkup(settings.brand)}">`,
    `<meta property="og:locale" content="${{ en: 'en_US', hy: 'hy_AM', ru: 'ru_RU' }[language]}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:alt" content="${escapeMarkup(imageAlt)}">`,
    `<meta name="twitter:image" content="${image}">`,
  ].join('\n')
  return storefrontMarkup(localizeMarkup(template, language, dictionary, family), settings, dictionary)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeMarkup(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escapeMarkup(localDescription)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, () => `<meta property="og:title" content="${escapeMarkup(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, () => `<meta property="og:description" content="${escapeMarkup(localDescription)}">`)
    .replace('<!-- store-canonical -->', () => `${canonicalMarkup}\n${shareMarkup}`)
    .replace('<!-- store-schema -->', () => canonical ? kitchenSchema(settings, items, canonical, language, dictionary, family, { title, description: localDescription }) : '')
    .replace(/<!-- store-menu-start -->[\s\S]*?<!-- store-menu-end -->/, () => menuMarkup(items, dictionary))
    .replace(/<!-- store-family-start -->[\s\S]*?<!-- store-family-end -->/, () => homeFamilyPackMarkup(settings.familyPacks, dictionary, settings.familyChoiceGroups))
}

function plain(body, contentType = 'text/plain; charset=utf-8', status = 200) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

async function fetchAsset(request, env, assetPath) {
  if (!env.ASSETS) throw unavailable('Site assets are not connected.')
  const url = new URL(request.url)
  url.pathname = assetPath
  return env.ASSETS.fetch(new Request(url, { method: 'GET', headers: request.headers }))
}

function withRobots(response, body = response.body) {
  const headers = new Headers(response.headers)
  headers.set('X-Robots-Tag', 'noindex, nofollow')
  return new Response(body, { status: response.status, headers })
}

async function serveStorefrontImage(request, env, section) {
  const key = section + 'Image'
  const settings = await readSettings(requireDb(env))
  const image = settings[key]
  const upload = inlineImage(image)
  if (!upload) return plain('Image not found.', undefined, 404)
  const version = settings[`${key}Version`] || (await digest(image)).slice(0, 20)
  const versioned = new URL(request.url).searchParams.get('v') === version
  const tag = `"${version}"`
  const headers = {
    'Cache-Control': versioned ? 'public, max-age=86400, immutable' : 'no-cache',
    'Content-Type': upload[1],
    'ETag': tag,
    'X-Content-Type-Options': 'nosniff',
  }
  if (request.headers.get('If-None-Match') === tag) return new Response(null, { status: 304, headers })
  const body = request.method === 'HEAD' ? null : decodeImageBase64(upload[2])
  return new Response(body, { headers })
}

async function handlePage(request, env, path) {
  const head = request.method === 'HEAD'
  if (request.method !== 'GET' && !head) return plain('Method not allowed.', undefined, 405)
  const legacyEventRoute = path.match(/^\/(?:(hy|ru)\/)?catering(?:\/|\.html)?$/)
  const pageFile = path.match(/^\/(?:(hy|ru)\/)?(about|delivery)\.html$/)
  if (legacyEventRoute || pageFile) {
    const destination = localePath(normalizeLanguage((legacyEventRoute || pageFile)[1]), pageFile?.[2] || 'events')
    return new Response(null, {
      status: 308,
      headers: { Location: destination + new URL(request.url).search },
    })
  }
  const storefrontImage = path.match(/^\/media\/storefront\/(hero|story)$/)
  if (storefrontImage) return serveStorefrontImage(request, env, storefrontImage[1])
  if (path === '/robots.txt' || path === '/sitemap.xml') {
    const settings = env.DB ? await readSettings(env.DB) : DEFAULT_SETTINGS
    const canonical = canonicalUrl(settings, env)
    if (path === '/robots.txt') {
      return plain(head ? null : canonical
        ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${canonical}sitemap.xml\n`
        : 'User-agent: *\nDisallow: /\n')
    }
    if (!canonical) return plain(head ? null : 'Sitemap unavailable.', undefined, 404)
    const entries = Object.keys(PUBLIC_PAGE_ASSETS).map((family) => {
      const alternates = languageAlternates(canonical, family)
      const links = alternates.map(([locale, url]) =>
        `<xhtml:link rel="alternate" hreflang="${locale}" href="${escapeMarkup(url)}"/>`,
      ).join('')
      return alternates.slice(0, LANGUAGES.length).map(([, url]) =>
        `<url><loc>${escapeMarkup(url)}</loc>${links}</url>`,
      ).join('')
    }).join('')
    return plain(
      head ? null : `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries}</urlset>`,
      'application/xml; charset=utf-8',
    )
  }
  if (path === '/admin' || path === '/admin/' || path === '/admin.html') {
    const page = await fetchAsset(request, env, '/admin.html')
    return withRobots(page, head ? null : page.body)
  }
  const homeRoute = path.match(/^\/(?:(hy|ru)\/?|index\.html)?$/)
  const subpageRoute = path.match(/^\/(?:(hy|ru)\/)?(events|about|delivery)\/?$/)
  const pageRoute = subpageRoute || homeRoute
  if (pageRoute) {
    const family = subpageRoute?.[2] || 'home'
    const page = await fetchAsset(request, env, PUBLIC_PAGE_ASSETS[family])
    if (!page.ok) return page
    const language = normalizeLanguage(pageRoute[1])
    const needsMenu = family === 'home' || family === 'events'
    const [store, dictionary] = await Promise.all([
      env.DB
        ? needsMenu
          ? readStore(env.DB, env)
          : readSettings(env.DB).then(settings => ({ settings: presentedSettings(settings, env), items: [] }))
        : { settings: DEFAULT_SETTINGS, items: needsMenu ? STARTER_MENU : [] },
      localeDictionary(request, env, language),
    ])
    const { settings, items } = localizeStore(store, language, dictionary)
    const canonical = canonicalUrl(settings, env, language, family)
    const headers = new Headers(page.headers)
    headers.delete('Content-Length')
    headers.delete('Content-Encoding')
    headers.delete('ETag')
    headers.set('Cache-Control', 'no-cache')
    headers.set('Content-Language', language)
    if (!canonical) headers.set('X-Robots-Tag', 'noindex, nofollow')
    return new Response(head ? null : seoHtml(await page.text(), settings, items, canonical, new URL(request.url).origin, language, dictionary, family), {
      status: page.status,
      headers,
    })
  }
  if (head) {
    if (!env.ASSETS) throw unavailable('Site assets are not connected.')
    return env.ASSETS.fetch(request)
  }
  return fetchAsset(request, env, path)
}

async function sendKitchenMail(env, id) {
  if (!env.KITCHEN_MAIL || !env.DB) return
  const db = env.DB
  const now = Date.now()
  const lock = await db.prepare('UPDATE kitchen_mail_queue SET next_try=?, attempts=attempts+1 WHERE order_id=? AND sent_at IS NULL AND next_try<=? AND attempts<72 RETURNING attempts')
    .bind(now+300000, id, now).first()
  if (!lock) return
  const row = await db.prepare("SELECT * FROM order_requests WHERE id=? AND channel='website' AND preview=0").bind(id).first()
  if (!row) return
  const {message, order} = orderResponse(row)
  const subject = 'HomeFlavor | ' + (order.kind === 'catering' ? 'Event request ' : 'New order ') + row.number
  const dashboard = 'https://home-flavor.com/admin#orders'
  const text = subject + '\n' + row.created_at + '\n\n' + message + '\n\n' + dashboard
  try {
    await env.KITCHEN_MAIL.send({
      from: 'kitchen@orders.home-flavor.com', to: 'edgar.ghazaryan@yahoo.com', subject, text,
      html: '<h2>' + escapeMarkup(subject) + '</h2><p>' + escapeMarkup(row.created_at) +
        '</p><pre style="white-space:pre-wrap;font:16px/1.5 Arial">' + escapeMarkup(message) +
        '</pre><a href="' + dashboard + '">Open kitchen dashboard</a>'
    })
  } catch (error) {
    const delay = Math.min(3600000, 60000 * 2 ** Math.min(lock.attempts,6))
    const code = String(error?.code || 'mail_failed').slice(0,60)
    await db.prepare('UPDATE kitchen_mail_queue SET next_try=?, last_error=? WHERE order_id=?').bind(now+delay,code,id).run()
    console.error('Kitchen notification deferred', code)
    return
  }
  await db.prepare('UPDATE kitchen_mail_queue SET sent_at=?, last_error=NULL WHERE order_id=?').bind(Date.now(),id).run()
}

async function retryKitchenMail(env) {
  if (!env.DB || !env.KITCHEN_MAIL) return
  const {results} = await env.DB.prepare('SELECT order_id FROM kitchen_mail_queue WHERE sent_at IS NULL AND attempts<72 AND next_try<=? ORDER BY next_try LIMIT 8').bind(Date.now()).all()
  for (const row of results) await sendKitchenMail(env,row.order_id)
}

function protectResponse(response, path) {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options','nosniff')
  headers.set('Referrer-Policy','strict-origin-when-cross-origin')
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  headers.set('X-Frame-Options','DENY')
  headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'")
  if (path.startsWith('/admin') || path.startsWith('/api/')) {
    headers.set('X-Robots-Tag','noindex, nofollow')
    headers.set('Cache-Control','no-store')
  }
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers})
}

export default {
  async scheduled(event, env) { await retryKitchenMail(env) },
  async fetch(request, env, context) {
    const url = new URL(request.url)
    const legacyLink = url.hostname === 'homeflavor.vilensahakyan4.workers.dev' &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      !url.pathname.startsWith('/api/') &&
      !['frame', 'iframe'].includes(request.headers.get('sec-fetch-dest'))
    if (legacyLink || url.hostname === 'www.home-flavor.com' || (url.hostname === 'home-flavor.com' && url.protocol === 'http:')) {
      url.hostname = 'home-flavor.com'
      url.protocol = 'https:'
      return Response.redirect(url.href, request.method === 'GET' || request.method === 'HEAD' ? 301 : 308)
    }
    const path = url.pathname
    const isApi = path.startsWith('/api/')
    try {
      const limiter = /^\/api\/(orders|events|catering|admin\/login|admin\/password)$/.test(path)
        ? env.WRITE_LIMIT : isApi ? env.API_LIMIT : undefined
      if (limiter) {
        const key = request.headers.get('CF-Connecting-IP') || 'unknown'
        if (!(await limiter.limit({key})).success) return json({error:'Please try again in a minute.'},429,{'Retry-After':'60'})
      }
      const response = await (isApi ? handleApi(request, env, path, context) : handlePage(request, env, path))
      return protectResponse(response, path)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const message = error instanceof HttpError
        ? error.message
        : 'Something went wrong. Please try again shortly.'
      if (status === 500) console.error('HomeFlavor request failed:', error)
      const details = error instanceof HttpError ? error.details : undefined
      return isApi ? json({ error: message, ...details }, status) : plain(message, undefined, status)
    }
  },
}
