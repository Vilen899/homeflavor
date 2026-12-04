const DEFAULT_SETTINGS = {
  brand: 'Apricot & Lavash',
  tagline: 'Armenian food, made at home.',
  city: '',
  state: '',
  address: '',
  email: '',
  whatsapp: '',
  instagram: '',
  facebook: '',
  domain: '',
  locale: 'en-US',
  fulfillment: 'Pickup by arrangement',
  announcement: '',
}

const STARTER_MENU = [
  { id: 'khorovats', name: 'Armenian Beef Khorovats', category: 'Mains', priceCents: 2400, description: 'Charcoal-grilled beef, sweet onions and fresh herbs, served with lavash.' },
  { id: 'tolma', name: 'Grape Leaf Tolma', category: 'Mains', priceCents: 1800, description: 'Tender grape leaves rolled around savory beef, rice and fragrant herbs.' },
  { id: 'lahmajun', name: 'Lahmajun', category: 'Bakery', priceCents: 1200, description: 'Thin, crisp flatbread with spiced ground beef, tomato and parsley.' },
  { id: 'jingyalov', name: 'Jingyalov Hats', category: 'Bakery', priceCents: 1100, description: 'Hand-rolled flatbread stuffed with a generous mix of fresh greens.' },
  { id: 'gata', name: 'Armenian Gata', category: 'Desserts', priceCents: 1000, description: 'Golden Armenian pastry with a tender, buttery sugar filling.' },
  { id: 'salad', name: 'Pomegranate & Herb Salad', category: 'Sides', priceCents: 900, description: 'Fresh herbs and crisp vegetables with ruby pomegranate and lemon.' },
].map((item, index) => ({
  ...item,
  image: `/assets/${item.id}.webp`,
  available: true,
  featured: index === 0,
  sortOrder: index + 1,
}))

const CHANNELS = ['email', 'whatsapp', 'instagram']
const STATUSES = ['requested', 'confirmed', 'completed', 'cancelled']
const COOKIE = 'apricot_admin'
const SECOND = 1000
const MINUTE = 60 * SECOND
const DAY = 24 * 60 * MINUTE
const SESSION_SECONDS = 8 * 60 * 60
const MAX_BODY_BYTES = 400_000
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const MENU_USD = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
})
const encoder = new TextEncoder()

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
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
    image: row.image,
    available: Boolean(row.available),
    featured: Boolean(row.featured),
    sortOrder: row.sort_order,
  }
}

function menuValues(item) {
  return [
    item.name, item.description, item.category, item.priceCents, item.image,
    Number(item.available), Number(item.featured), item.sortOrder,
  ]
}

async function readSettings(db) {
  const lookup = () => db.prepare('SELECT data FROM site_settings WHERE id = 1').first()
  let row = await lookup()
  if (!row) {
    await db.batch([
      ...STARTER_MENU.map((item) => db.prepare(
        `INSERT OR IGNORE INTO menu_items
          (id, name, description, category, price_cents, image, available, featured, sort_order)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE id = 1)`,
      ).bind(item.id, ...menuValues(item))),
      db.prepare('INSERT OR IGNORE INTO site_settings (id, data) VALUES (1, ?)')
        .bind(JSON.stringify(DEFAULT_SETTINGS)),
    ])
    row = await lookup()
  }
  return { ...DEFAULT_SETTINGS, ...JSON.parse(row.data) }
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

async function readStore(db, env, forAdmin = false) {
  const settings = await readSettings(db)
  const items = await readMenu(db, forAdmin)
  return { settings: { ...settings, previewOrders: isPreview(env) }, items }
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

function validateSettings(data, current) {
  const field = (key, label, max, options) =>
    boundedText(Object.hasOwn(data, key) ? data[key] : current[key], label, max, options)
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
  return {
    brand: field('brand', 'Business name', 90, { required: true }),
    tagline: field('tagline', 'Tagline', 160),
    city: field('city', 'City', 80),
    state: field('state', 'State', 80),
    address: field('address', 'Pickup address', 200),
    email,
    whatsapp,
    instagram: normalizeInstagram(field('instagram', 'Instagram profile', 150)),
    facebook: normalizeFacebook(field('facebook', 'Facebook page URL', 220)),
    domain: normalizeDomain(field('domain', 'Domain', 220)),
    locale,
    fulfillment: field('fulfillment', 'Pickup details', 220),
    announcement: field('announcement', 'Announcement', 220),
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

function validateItem(data, oldItem) {
  const source = { ...oldItem, ...data }
  const category = boundedText(source.category, 'Category', 45, { required: true })
  if (typeof source.available !== 'boolean' || typeof source.featured !== 'boolean') {
    throw invalid('Availability and featured must be checkboxes.')
  }
  return {
    id: oldItem.id,
    name: boundedText(source.name, 'Dish name', 100, { required: true }),
    description: boundedText(source.description, 'Description', 500),
    category,
    priceCents: integer(source.priceCents, 'Price in cents', 0, 1_000_000),
    image: validateImage(source.image),
    available: source.available,
    featured: source.featured,
    sortOrder: integer(source.sortOrder, 'Display order', 0, 10_000),
  }
}

function orderRecord(row) {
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
  }
}

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) =>
  byte.toString(16).padStart(2, '0')).join('')

async function digest(value) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

function orderResponse(row) {
  const order = orderRecord(row)
  const lines = [
    `Hello ${row.brand}! I’d like to request order ${order.number}.`,
    '',
    ...order.items.map((item) => `${item.quantity} × ${item.name} — ${USD.format(item.priceCents * item.quantity / 100)}`),
    '',
    `Total: ${USD.format(order.totalCents / 100)}`,
  ]
  if (order.name) lines.push(`Name: ${order.name}`)
  if (order.contact) lines.push(`Contact: ${order.contact}`)
  if (order.note) lines.push(`Pickup request or note: ${order.note}`)
  const message = lines.join('\n')
  let url = null
  if (!order.preview) {
    if (order.channel === 'email') {
      const address = encodeURIComponent(row.recipient).replace('%40', '@')
      const subject = encodeURIComponent(`Order request ${order.number}`)
      url = `mailto:${address}?subject=${subject}&body=${encodeURIComponent(message.replaceAll('\n', '\r\n'))}`
    } else if (order.channel === 'whatsapp') {
      url = `https://wa.me/${row.recipient}?text=${encodeURIComponent(message)}`
    } else {
      url = `https://ig.me/m/${encodeURIComponent(row.recipient)}`
    }
  }
  return { order, message, url }
}

function normalizeOrder(data) {
  const requestId = boundedText(data.requestId, 'Request ID', 100, { required: true })
  if (!/^[a-zA-Z0-9_-]{12,100}$/.test(requestId)) throw invalid('Enter a valid request ID.')
  if (!CHANNELS.includes(data.channel)) throw invalid('Choose how to send your order.')
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > 30) {
    throw invalid('Choose 1 to 30 dishes for your order.')
  }
  const quantities = new Map()
  for (const entry of data.items) {
    if (!entry || typeof entry !== 'object') throw invalid('Choose a valid dish.')
    const id = boundedText(entry.id, 'Dish ID', 80, { required: true })
    const quantity = integer(entry.quantity, 'Quantity', 1, 99)
    const total = (quantities.get(id) || 0) + quantity
    if (total > 99) throw invalid('Choose at most 99 portions of a dish.')
    quantities.set(id, total)
  }
  return {
    requestId,
    channel: data.channel,
    name: boundedText(data.name, 'Name', 100),
    contact: boundedText(data.contact, 'Contact details', 160),
    note: boundedText(data.note, 'Order note', 600),
    selection: [...quantities].sort(([left], [right]) => left.localeCompare(right)),
  }
}

async function submitOrder(request, env, db) {
  const data = normalizeOrder(await readBody(request, 16_000))
  const requestHash = await digest(JSON.stringify(data))
  const findExisting = () => db.prepare('SELECT * FROM order_requests WHERE request_id = ?')
    .bind(data.requestId).first()
  const respond = (row, status) => {
    if (row.request_hash !== requestHash) throw new HttpError(409, 'Start a new request when you change your order.')
    return json(orderResponse(row), status)
  }

  const existing = await findExisting()
  if (existing) return respond(existing, 200)

  const settings = await readSettings(db)
  const recipient = settings[data.channel]
  const preview = !recipient && isPreview(env)
  if (!recipient && !preview) {
    throw new HttpError(409, 'This ordering channel is not set up. Choose another available option.')
  }
  const placeholders = data.selection.map(() => '?').join(', ')
  const { results } = await db.prepare(
    `SELECT id, name, price_cents FROM menu_items WHERE available = 1 AND id IN (${placeholders})`,
  ).bind(...data.selection.map(([id]) => id)).all()
  const dishes = new Map(results.map((item) => [item.id, item]))
  const items = data.selection.map(([id, quantity]) => {
    const item = dishes.get(id)
    if (!item) throw new HttpError(409, 'A dish is no longer available. Check the menu and try again.')
    return { id, name: item.name, priceCents: item.price_cents, quantity }
  })
  const total = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0)
  const id = crypto.randomUUID()
  const number = `AL-${id.replaceAll('-', '').slice(0, 10).toUpperCase()}`
  const inserted = await db.prepare(
    `INSERT INTO order_requests (
      id, request_id, request_hash, number, customer_name, contact, note, channel,
      recipient, brand, status, preview, total_cents, items, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?)
    ON CONFLICT(request_id) DO NOTHING RETURNING *`,
  ).bind(
    id, data.requestId, requestHash, number, data.name, data.contact, data.note, data.channel,
    recipient, settings.brand, Number(preview), total, JSON.stringify(items), new Date().toISOString(),
  ).first()
  return inserted ? respond(inserted, 201) : respond(await findExisting(), 200)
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

function cookie(request, value, maxAge = SESSION_SECONDS) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${COOKIE}=${value}; Path=/api/admin; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`
}

async function login(request, env, db) {
  const configured = configuredPassword(env)
  const data = await readBody(request, 5_000)
  if (typeof data.password !== 'string' || data.password.length > 500) throw invalid('Enter your password.')
  const key = await secretKey(configured)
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
  if (result.attempts > 8) {
    return json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' }, 429, { 'Retry-After': '900' })
  }
  const expected = await crypto.subtle.sign('HMAC', key, encoder.encode(configured))
  const valid = await crypto.subtle.verify('HMAC', key, expected, encoder.encode(data.password))
  if (!valid) throw new HttpError(401, 'Incorrect password.')

  await db.prepare('DELETE FROM login_attempts WHERE visitor = ? AND bucket = ?').bind(visitor, bucket).run()
  const expiry = Math.floor(Date.now() / SECOND) + SESSION_SECONDS
  const token = `${expiry}.${crypto.randomUUID()}`
  const signature = await sign(key, `session:${token}`)
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(request, `${token}.${signature}`) })
}

async function requireAdmin(request, env) {
  const password = configuredPassword(env)
  const cookies = request.headers.get('Cookie') || ''
  const value = cookies.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  const denied = () => new HttpError(401, 'Sign in to open the owner panel.')
  if (!value || !/^\d{10,12}\.[a-f\d-]{36}\.[a-f\d]{64}$/.test(value)) throw denied()
  const [expiry, nonce, signature] = value.split('.')
  if (Number(expiry) <= Math.floor(Date.now() / SECOND)) throw denied()
  const signatureBytes = Uint8Array.from(signature.match(/../g), (byte) => Number.parseInt(byte, 16))
  const key = await secretKey(password)
  const valid = await crypto.subtle.verify(
    'HMAC', key, signatureBytes, encoder.encode(`session:${expiry}.${nonce}`),
  )
  if (!valid) throw denied()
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
      `SELECT COUNT(*) AS count,
        COALESCE(SUM(CASE WHEN status = 'requested' THEN total_cents ELSE 0 END), 0) AS requested,
        COALESCE(SUM(CASE WHEN status IN ('confirmed', 'completed') THEN total_cents ELSE 0 END), 0) AS confirmed
      FROM order_requests WHERE preview = 0 AND created_at >= ?`,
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
    orders: orderRows.results.map(orderRecord),
    stats: {
      periodDays,
      visits: visits.visits,
      visitors: visits.visitors,
      orders: totals.count,
      requestedCents: totals.requested,
      confirmedCents: totals.confirmed,
      byDay,
      bySource: sources.results,
    },
  })
}

async function updateSettings(request, env, db) {
  const data = await readBody(request, 20_000)
  const current = await readSettings(db)
  const settings = validateSettings(data, current)
  await db.prepare('UPDATE site_settings SET data = ? WHERE id = 1').bind(JSON.stringify(settings)).run()
  return json({ settings: { ...settings, previewOrders: isPreview(env) } })
}

async function createItem(request, db) {
  const data = await readBody(request)
  await readSettings(db)
  const oldItem = {
    id: crypto.randomUUID(),
    description: '',
    image: '',
    available: true,
    featured: false,
    sortOrder: 100,
  }
  const item = validateItem(data, oldItem)
  await db.prepare(
    `INSERT INTO menu_items
    (id, name, description, category, price_cents, image, available, featured, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(item.id, ...menuValues(item)).run()
  return json({ item }, 201)
}

async function updateItem(request, db, id) {
  const data = await readBody(request)
  const current = await db.prepare('SELECT * FROM menu_items WHERE id = ?').bind(id).first()
  if (!current) throw new HttpError(404, 'That dish was not found.')
  const item = validateItem(data, menuItem(current))
  const row = await db.prepare(
    `UPDATE menu_items SET name = ?, description = ?, category = ?, price_cents = ?,
    image = ?, available = ?, featured = ?, sort_order = ? WHERE id = ? RETURNING *`,
  ).bind(...menuValues(item), id).first()
  if (!row) throw new HttpError(404, 'That dish was not found.')
  return json({ item: menuItem(row) })
}

async function updateOrder(request, db, id) {
  const data = await readBody(request, 5_000)
  if (!STATUSES.includes(data.status)) throw invalid('Choose a valid order status.')
  const row = await db.prepare('UPDATE order_requests SET status = ? WHERE id = ? RETURNING *')
    .bind(data.status, id).first()
  if (!row) throw new HttpError(404, 'That order was not found.')
  return json({ order: orderRecord(row) })
}

function verifyOrigin(request) {
  const origin = request.headers.get('Origin')
  if (origin && origin !== new URL(request.url).origin) {
    throw new HttpError(403, 'Open the site directly to make this request.')
  }
}

async function handleApi(request, env, path) {
  const { method } = request
  if (method !== 'GET' && method !== 'HEAD') verifyOrigin(request)
  if (path === '/api/store' && method === 'GET') return json(await readStore(requireDb(env), env))
  if (path === '/api/visit' && method === 'POST') return recordVisit(request, requireDb(env))
  if (path === '/api/orders' && method === 'POST') return submitOrder(request, env, requireDb(env))
  if (path === '/api/admin/login' && method === 'POST') return login(request, env, requireDb(env))
  if (path === '/api/admin/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(request, '', 0) })
  }
  if (path.startsWith('/api/admin/')) {
    await requireAdmin(request, env)
    const db = requireDb(env)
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

function canonicalUrl(settings, env) {
  return settings.domain && !isPreview(env) ? `https://${settings.domain}/` : ''
}

function menuSchema(settings, items, canonical) {
  const groups = new Map()
  for (const item of items) {
    if (!groups.has(item.category)) groups.set(item.category, [])
    const dish = {
      '@type': 'MenuItem',
      name: item.name,
      description: item.description,
      offers: { '@type': 'Offer', price: (item.priceCents / 100).toFixed(2), priceCurrency: 'USD' },
    }
    if (item.image.startsWith('/') || item.image.startsWith('https://')) {
      dish.image = new URL(item.image, canonical).href
    }
    groups.get(item.category).push(dish)
  }
  const sameAs = [
    settings.instagram && `https://www.instagram.com/${settings.instagram}/`,
    settings.facebook,
  ].filter(Boolean)
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FoodEstablishment',
    '@id': `${canonical}#kitchen`,
    name: settings.brand,
    url: canonical,
    description: settings.tagline,
    servesCuisine: 'Armenian',
    hasMenu: {
      '@type': 'Menu',
      url: `${canonical}#menu`,
      hasMenuSection: [...groups].map(([name, hasMenuItem]) => ({ '@type': 'MenuSection', name, hasMenuItem })),
    },
  }
  if (sameAs.length) schema.sameAs = sameAs
  if (settings.email) schema.email = settings.email
  if (settings.whatsapp) schema.telephone = `+${settings.whatsapp}`
  if (settings.city || settings.state) {
    schema.areaServed = {
      '@type': 'Place',
      name: [settings.city, settings.state].filter(Boolean).join(', '),
    }
  }
  if (settings.address) {
    schema.address = {
      '@type': 'PostalAddress',
      streetAddress: settings.address,
      addressLocality: settings.city || undefined,
      addressRegion: settings.state || undefined,
      addressCountry: 'US',
    }
  }
  return `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`
}

const iconMarkup = (name) => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`

function menuMarkup(items) {
  if (!items.length) return '<p class="menu-notice">The menu will be updated soon.</p>'
  return items.map((item) => {
    const id = escapeMarkup(item.id)
    const name = escapeMarkup(item.name)
    const category = escapeMarkup(item.category)
    const description = escapeMarkup(item.description)
    const image = item.image
      ? `<img class="dish-photo" src="${escapeMarkup(item.image)}" alt="${name}" width="800" height="600" loading="lazy">`
      : `<div class="photo-placeholder" aria-hidden="true">${iconMarkup('bag')}</div>`
    return `<article class="menu-card" data-id="${id}" data-category="${category}" data-price="${item.priceCents}">
      ${image}
      <div class="card-body">
        <p class="card-category">${category}</p>
        <h3>${name}</h3>
        <p class="card-description">${description}</p>
        <div class="card-bottom">
          <span class="price">${MENU_USD.format(item.priceCents / 100)}</span>
          <button type="button" class="add-button" data-add="${id}" aria-label="Add ${name} to cart">${iconMarkup('plus')}</button>
        </div>
      </div>
    </article>`
  }).join('\n')
}

function seoHtml(template, settings, items, canonical, origin) {
  const area = [settings.city, settings.state].filter(Boolean).join(', ')
  const title = `${settings.brand} | Armenian Home Cooking${area ? ` in ${area}` : ''}`
  const description = `Browse the menu and request an order from ${settings.brand}, a small-batch Armenian home kitchen${area ? ` in ${area}` : ''}.`
  const canonicalMarkup = canonical
    ? `<link rel="canonical" href="${escapeMarkup(canonical)}">\n<meta property="og:url" content="${escapeMarkup(canonical)}">`
    : '<meta name="robots" content="noindex, nofollow">'
  const image = escapeMarkup(new URL('/assets/hero.webp', canonical || origin).href)
  const shareMarkup = [
    `<meta property="og:site_name" content="${escapeMarkup(settings.brand)}">`,
    `<meta property="og:image" content="${image}">`,
    '<meta property="og:image:alt" content="An Armenian table with grilled meat, grape leaf tolma, lavash, and fresh herbs">',
    `<meta name="twitter:image" content="${image}">`,
  ].join('\n')
  return template
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeMarkup(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escapeMarkup(description)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, () => `<meta property="og:title" content="${escapeMarkup(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, () => `<meta property="og:description" content="${escapeMarkup(description)}">`)
    .replace('<!-- store-canonical -->', () => `${canonicalMarkup}\n${shareMarkup}`)
    .replace('<!-- store-schema -->', () => canonical ? menuSchema(settings, items, canonical) : '')
    .replace(/<!-- store-menu-start -->[\s\S]*?<!-- store-menu-end -->/, () => menuMarkup(items))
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

async function handlePage(request, env, path) {
  const head = request.method === 'HEAD'
  if (request.method !== 'GET' && !head) return plain('Method not allowed.', undefined, 405)
  if (path === '/robots.txt' || path === '/sitemap.xml') {
    const settings = env.DB ? await readSettings(env.DB) : DEFAULT_SETTINGS
    const canonical = canonicalUrl(settings, env)
    if (path === '/robots.txt') {
      return plain(head ? null : canonical
        ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${canonical}sitemap.xml\n`
        : 'User-agent: *\nDisallow: /\n')
    }
    if (!canonical) return plain(head ? null : 'Sitemap unavailable.', undefined, 404)
    return plain(
      head ? null : `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${escapeMarkup(canonical)}</loc></url></urlset>`,
      'application/xml; charset=utf-8',
    )
  }
  if (path === '/admin' || path === '/admin/' || path === '/admin.html') {
    const page = await fetchAsset(request, env, '/admin.html')
    return withRobots(page, head ? null : page.body)
  }
  if (path === '/' || path === '/index.html') {
    const page = await fetchAsset(request, env, '/index.html')
    if (!page.ok) return page
    const { settings, items } = env.DB
      ? await readStore(env.DB, env)
      : { settings: DEFAULT_SETTINGS, items: STARTER_MENU }
    const canonical = canonicalUrl(settings, env)
    const headers = new Headers(page.headers)
    headers.delete('Content-Length')
    headers.delete('Content-Encoding')
    headers.delete('ETag')
    headers.set('Cache-Control', 'no-cache')
    if (!canonical) headers.set('X-Robots-Tag', 'noindex, nofollow')
    return new Response(head ? null : seoHtml(await page.text(), settings, items, canonical, new URL(request.url).origin), {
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

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    const isApi = path.startsWith('/api/')
    try {
      return await (isApi ? handleApi(request, env, path) : handlePage(request, env, path))
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const message = error instanceof HttpError
        ? error.message
        : 'Something went wrong. Please try again shortly.'
      if (status === 500) console.error('Apricot & Lavash request failed:', error)
      return isApi ? json({ error: message }, status) : plain(message, undefined, status)
    }
  },
}
