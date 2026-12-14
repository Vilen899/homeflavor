const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const formatMoney = cents => money.format((Number(cents) || 0) / 100);
const count = new Intl.NumberFormat('en-US');
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const calendarDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const localDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const statusLabels = { requested: 'Requested', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
const channelLabels = { website: 'Website', email: 'Email', whatsapp: 'WhatsApp', instagram: 'Instagram' };
const orderKindLabels = { delivery: 'Delivery order', family: 'Family order', catering: 'Event order' };
const deliveryMinimumFields = ['localDeliveryMinimumCents', 'otherDeliveryMinimumCents'];
const translationLanguages = ['hy', 'ru'];
const familyPackSizes = [5, 10, 20];
const familyPackLanguages = ['en', ...translationLanguages];
const familyChoiceLabels = { grill: 'Grill', khachapuri: 'Khachapuri', salad: 'Salad' };
const suggestedDishCategories = ['Mains', 'Bakery & Desserts', 'Breads', 'Sides', 'Ready to Cook'];
const maxSocialLinks = 10;
const views = ['overview', 'orders', 'menu', 'storefront', 'settings'];
const settingsForm = $('#settings-form');
const socialLinkRows = $('#social-link-rows');
const addSocialLink = $('#add-social-link');
const passwordForm = $('#password-form');
const familyPackForm = $('#family-pack-form');
const storefrontForm = $('#storefront-form');
const storefrontSections = $$('[data-editor]', storefrontForm).map(section => {
  const key = section.dataset.editor;
  const photo = $('[data-preview-photo]', section);
  return {
    section,
    key,
    photo,
    original: photo.getAttribute('src'),
    file: $('[data-photo-file]', section),
    url: storefrontForm.elements[key + 'Image'],
    message: $('[data-photo-state]', section),
    reset: $('[data-reset-photo]', section),
    upload: '',
    version: 0,
    pending: false,
  };
});
const storefrontTextFields = storefrontSections.flatMap(({ key }) =>
  ['Title', 'Accent', 'Description'].map(suffix => key + suffix));
const dishDialog = $('#dish-dialog');
const dishForm = $('#dish-form');
const orderDialog = $('#order-dialog');
const orderForm = $('#order-form');
const loginForm = $('#login-form');
const loginButton = $('#login-button');
const fileInput = $('#dish-photo-file');
let state;
let dishId;
let activeOrder;
let orderKindFilter = '';
let uploadedPhoto = '';
let photoVersion = 0;
let photoPreparing = false;
let savedStorefront = {};
let savedSettings = {};
let savedFamilyPackValues = {};
let storefrontLanguage = 'en';
let storefrontDraft = {};
let storefrontDictionary = {};
let dictionaryRequest;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function api(path, method = 'GET', payload) {
  let response;
  try {
    response = await fetch('/api/admin/' + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(0, 'Connection lost. Try again when your connection is back.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error || 'The kitchen dashboard is temporarily unavailable. Please try again.';
    throw new ApiError(response.status, message);
  }
  return data;
}

function text(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

function icon(name) {
  return '<svg aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
}

function photoSource(value, allowStorefrontMedia = false) {
  if (typeof value !== 'string') return '';
  if (/^\/assets\/[a-z\d./_-]+$/i.test(value) && !value.includes('//') && !value.split('/').includes('..')) return value;
  if (/^data:image\/(webp|jpeg|png);base64,[a-z0-9+/=]+$/i.test(value)) return value;
  if (allowStorefrontMedia && /^\/media\/storefront\/(hero|story)(\?v=[\w-]+)?$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return value;
  } catch {
    return '';
  }
  return '';
}

function notice(element, message = '', isError = false) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('error', isError);
}

function feedback(message, isError = false) {
  notice($('#dashboard-notice'), message, isError);
}

function markBusy(form, busy) {
  form.dataset.busy = String(busy);
  form.setAttribute('aria-busy', String(busy));
  for (const control of $$('button', form)) control.disabled = busy;
  if (form === dishForm && photoPreparing) $('#save-item').disabled = true;
}

function showLogin(message = '') {
  for (const dialog of $$('dialog[open]')) dialog.close();
  clearPasswordForm();
  $('#password-settings').open = false;
  state = null;
  $('#workspace').hidden = true;
  $('#entry').hidden = false;
  loginButton.textContent = 'Sign in';
  markBusy(loginForm, false);
  notice($('#login-error'), message, Boolean(message));
  $('#admin-password').value = '';
}

function showDashboard(data) {
  state = data;
  $('#entry').hidden = true;
  $('#workspace').hidden = false;
  feedback('');
  renderSettings();
  renderFamilyPacks();
  renderStorefront();
  loadStorefrontDictionary();
  renderDashboard();
  goToView(location.hash.slice(1));
}

function adminError(error, target = $('#dashboard-notice')) {
  if (error.status === 401) {
    showLogin('Your session expired. Sign in to continue.');
    $('#admin-password').focus();
    return;
  }
  notice(target, error.message, true);
}

function goToView(view, moveFocus = false) {
  const name = views.includes(view) ? view : 'overview';
  for (const key of views) $('#view-' + key).hidden = key !== name;
  for (const button of $$('#dashboard-nav button')) {
    if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (moveFocus) {
    feedback('');
    $('#view-' + name + ' h1').focus();
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-view]');
  if (!button || !state) return;
  const name = button.dataset.view;
  history.replaceState(null, '', '#' + name);
  goToView(name, true);
});
window.addEventListener('hashchange', () => {
  if (state) goToView(location.hash.slice(1), true);
});

$('#toggle-password').addEventListener('click', event => {
  const button = event.currentTarget;
  const password = $('#admin-password');
  const makeVisible = password.type === 'password';
  password.type = makeVisible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(makeVisible));
  button.setAttribute('aria-label', makeVisible ? 'Hide password' : 'Show password');
});

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  notice($('#login-error'));
  markBusy(loginForm, true);
  loginButton.textContent = 'Signing in…';
  try {
    await api('login', 'POST', { password: $('#admin-password').value });
    showDashboard(await api('dashboard'));
    goToView(location.hash.slice(1), true);
  } catch (error) {
    const message = error.status === 401 ? 'That password did not match. Try again.' : accessMessage(error);
    notice($('#login-error'), message, true);
  } finally {
    markBusy(loginForm, false);
    loginButton.textContent = 'Sign in';
    loginForm.reset();
  }
});

function accessMessage(error) {
  if (error.status === 503 && error.message === 'The owner sign-in is not set up yet.') return 'Owner sign-in is unavailable. Ask the site administrator to configure access.';
  return error.message;
}

function clearPasswordForm() {
  passwordForm.reset();
  notice($('#password-error'));
  notice($('#password-status'));
}

passwordForm.addEventListener('input', () => {
  notice($('#password-error'));
  notice($('#password-status'));
});

passwordForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (passwordForm.dataset.busy === 'true') return;
  const fields = passwordForm.elements;
  const currentPassword = fields.currentPassword.value;
  const newPassword = fields.newPassword.value;
  const errorNotice = $('#password-error');
  notice(errorNotice);
  notice($('#password-status'));

  if (newPassword.length < 12 || newPassword.length > 128) {
    notice(errorNotice, 'Use 12 to 128 characters for the new password.', true);
    fields.newPassword.focus();
    return;
  }
  if (newPassword !== fields.confirmPassword.value) {
    notice(errorNotice, 'The new passwords do not match.', true);
    fields.confirmPassword.focus();
    return;
  }

  const button = $('#save-password');
  const logout = $('#logout');
  const inputs = $$('input', passwordForm);
  markBusy(passwordForm, true);
  button.textContent = 'Changing password…';
  logout.disabled = true;
  for (const input of inputs) input.readOnly = true;
  try {
    await api('password', 'PUT', { currentPassword, newPassword });
    clearPasswordForm();
    notice($('#password-status'), 'Password changed. This browser stays signed in.');
  } catch (error) {
    if (error.status === 403 && error.message === 'Incorrect current password.') fields.currentPassword.focus();
    adminError(error, errorNotice);
  } finally {
    for (const input of inputs) input.readOnly = false;
    logout.disabled = false;
    button.textContent = 'Change password';
    markBusy(passwordForm, false);
  }
});

$('#logout').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api('logout', 'POST');
    showLogin();
    $('#admin-password').focus();
  } catch (error) {
    adminError(error);
  } finally {
    button.disabled = false;
  }
});

$('#refresh').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    state = await api('dashboard');
    renderDashboard();
    feedback('Dashboard updated.');
  } catch (error) {
    adminError(error);
  } finally {
    button.disabled = false;
  }
});

function renderDashboard() {
  const brand = state.settings.brand;
  $('#sidebar-brand').textContent = brand;
  document.title = 'Kitchen dashboard | ' + brand;
  renderStats();
  renderChannels();
  renderOrders();
  updateCategories();
  renderDishes();
}

function renderChannels() {
  const settings = state.settings;
  const channels = Object.entries(channelLabels).filter(([key]) => key !== 'website' || settings.websiteOrders);
  $('#channel-list').innerHTML = channels.map(([key, label]) => {
    const configured = key === 'website' ? settings.websiteOrders : settings[key];
    const preview = settings.previewOrders && (key === 'website' || !configured);
    let status = ['Ready', 'available'];
    if (!configured && !preview) status = ['Needs contact', 'unavailable'];
    else if (settings.ordersPaused) status = ['Paused', 'unavailable'];
    else if (preview) status = ['Test', 'test'];
    return '<li><strong>' + label + '</strong><span class="pill ' + status[1] + '">' + status[0] + '</span></li>';
  }).join('');
  const help = $('#channel-help');
  if (settings.ordersPaused) help.textContent = 'New order requests are paused. Resume them in Settings.';
  else if (settings.previewOrders) help.textContent = 'Channels marked Test save practice requests in your inbox. Sales totals exclude test requests.';
  else help.textContent = 'Website orders go directly to your Orders inbox.';
}

function renderStats() {
  const stats = state.stats;
  const days = Number(stats.periodDays) || 30;
  const cards = [
    ['Page views', count.format(stats.visits), 'Last ' + days + ' days', 'eye'],
    ['Visitors', count.format(stats.visitors), 'Unique browser sessions', 'users'],
    [Number.isInteger(stats.deliveryOrders) ? 'Delivery orders' : 'Requests',
      count.format(stats.deliveryOrders ?? stats.orders), 'Last ' + days + ' days', 'orders'],
    ['Requested value', formatMoney(stats.requestedCents), 'Awaiting confirmation', 'dollar'],
    ['Confirmed sales', formatMoney(stats.confirmedCents), 'Confirmed and completed', 'dollar'],
  ];
  if (Number.isInteger(stats.cateringRequests)) {
    cards.splice(3, 0, ['Event requests', count.format(stats.cateringRequests), 'Last ' + days + ' days', 'orders']);
  }
  $('#metrics').innerHTML = cards.map(([title, value, caption, symbol]) =>
    '<article class="metric"><div class="metric-head"><span>' + title + '</span>' + icon(symbol) +
    '</div><strong>' + text(value) + '</strong><p>' + caption + '</p></article>').join('');

  const visitDays = stats.byDay || [];
  const maximum = Math.max(1, ...visitDays.flatMap(day => [Number(day.visits), Number(day.orders)]));
  if (visitDays.some(day => day.visits || day.orders)) {
    const plot = document.createElement('div');
    plot.className = 'plot';
    plot.setAttribute('aria-label', 'Daily visits and requests for the last ' + days + ' days');
    plot.setAttribute('role', 'list');
    for (const day of visitDays) {
      const column = document.createElement('div');
      column.className = 'plot-day';
      column.setAttribute('role', 'listitem');
      column.title = labelDate(day.date) + ' · ' + day.visits + ' visits · ' + day.orders + ' requests';
      column.setAttribute('aria-label', column.title);
      for (const key of ['visits', 'orders']) {
        const bar = document.createElement('div');
        bar.className = key === 'orders' ? 'bar order' : 'bar';
        bar.style.height = 100 * Number(day[key]) / maximum + '%';
        column.append(bar);
      }
      plot.append(column);
    }
    $('#chart').innerHTML = '<div class="chart"><div class="chart-labels"><span>' +
      text(labelDate(visitDays[0].date)) + '</span><span>' +
      text(labelDate(visitDays.at(-1).date)) + '</span></div></div>';
    $('.chart', $('#chart')).prepend(plot);
  } else {
    $('#chart').innerHTML = '<p class="empty">Daily visits and requests will appear here as customers use the storefront.</p>';
  }

  const sources = stats.bySource || [];
  if (!sources.length) {
    $('#sources').innerHTML = '<p class="empty">Referral sources will appear after your first visits.</p>';
    return;
  }
  const list = document.createElement('ol');
  list.className = 'source-list';
  const visits = Math.max(1, stats.visits, ...sources.map(source => source.visits));
  for (const source of sources) {
    const item = document.createElement('li');
    const label = source.source.toLowerCase() === 'direct' ? 'Direct or unknown' : source.source;
    item.innerHTML = '<div class="source-caption"><span>' + text(label) + '</span><strong>' +
      count.format(source.visits) + '</strong></div><div class="source-track"><div class="source-bar"></div></div>';
    $('.source-bar', item).style.width = 100 * Number(source.visits) / visits + '%';
    list.append(item);
  }
  $('#sources').replaceChildren(list);
}

function labelDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? shortDate.format(date) : '';
}

function orderDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? localDate.format(date) : '';
}

function orderNumber(order) {
  return order.number ?? order.id;
}

function orderKind(order) {
  if (order.kind === 'catering') return 'catering';
  const family = (order.items || []).some(item =>
    familyPackSizes.includes(item.familyPackSize ?? item.size) || /^family-pack-(5|10|20)$/.test(item.id ?? ''));
  return family ? 'family' : 'delivery';
}

function orderAmount(order) {
  if (order.kind !== 'catering') return formatMoney(order.totalCents);
  if (Number.isInteger(order.quoteCents)) return '<span class="amount-label">Quote</span> ' + formatMoney(order.quoteCents);
  return '<span class="amount-label">Quote requested</span>';
}

function orderTable(orders, empty) {
  if (!orders.length) return '<p class="empty">' + text(empty) + '</p>';
  const rows = orders.map(order => {
    const number = text(orderNumber(order));
    const previewPill = order.preview ? ' <span class="pill test">Test</span>' : '';
    const status = statusLabels[order.status] || 'Requested';
    return '<tr><td><strong>' + number + '</strong>' + previewPill +
      '<span class="request-type">' + orderKindLabels[orderKind(order)] + '</span>' +
      '</td><td class="name-cell">' + text(order.name || 'Guest') + '</td><td>' + text(orderDate(order.createdAt)) +
      '</td><td>' + text(channelLabels[order.channel] || 'Storefront') + '</td><td><span class="pill ' +
      (statusLabels[order.status] ? order.status : 'requested') + '">' + status + '</span></td><td>' +
      orderAmount(order) + '</td><td><button type="button" class="text-button" data-order="' +
      text(order.id) + '" aria-label="View request ' + number + '">View</button></td></tr>';
  }).join('');
  return '<div class="table-frame" tabindex="0" aria-label="Requests table"><table><thead><tr><th scope="col">Request</th><th scope="col">Customer</th><th scope="col">Received</th>' +
    '<th scope="col">Channel</th><th scope="col">Status</th><th scope="col">Amount</th><th scope="col">Details</th></tr></thead><tbody>' +
    rows + '</tbody></table></div>';
}

function renderOrders() {
  $('#recent-orders').innerHTML = orderTable(state.orders.slice(0, 5), 'New orders and event requests will appear here.');
  filterOrders();
}

function filterOrders() {
  const query = $('#order-query').value.trim().toLowerCase();
  const status = $('#order-status').value;
  const matching = state.orders.filter(order =>
    (!orderKindFilter || orderKind(order) === orderKindFilter) &&
    (!status || order.status === status) &&
    [orderNumber(order), order.name, order.contact, order.deliveryCity, order.deliveryZip, order.occasion, channelLabels[order.channel]]
      .some(value => String(value ?? '').toLowerCase().includes(query)));
  $('#order-list').innerHTML = orderTable(matching, state.orders.length ? 'No requests match these filters.' : 'There are no requests yet.');
}

for (const button of $$('[data-order-kind]')) {
  button.addEventListener('click', () => {
    orderKindFilter = button.dataset.orderKind;
    for (const choice of $$('[data-order-kind]')) choice.setAttribute('aria-pressed', String(choice === button));
    filterOrders();
  });
}

$('#order-query').addEventListener('input', filterOrders);
$('#order-status').addEventListener('change', filterOrders);

function orderChoiceList(choices) {
  if (!Array.isArray(choices)) return '';
  const rows = choices.map(choice => {
    const name = choice?.name || choice?.messageName;
    if (!name) return '';
    const key = typeof choice.key === 'string' ? choice.key : '';
    const label = Object.hasOwn(familyChoiceLabels, key) ? familyChoiceLabels[key] : key.replace(/[-_]+/g, ' ').trim();
    return '<div><dt>' + text(label || 'Selection') + '</dt><dd>' + text(name) + '</dd></div>';
  }).join('');
  return rows ? '<p class="order-line-choice-label">Selected substitutions</p>' +
    '<dl class="order-line-choices" aria-label="Selected substitutions">' + rows + '</dl>' : '';
}

function showOrder(order) {
  activeOrder = order;
  const kind = orderKind(order);
  const event = kind === 'catering';
  const type = orderKindLabels[kind];
  $('#order-dialog-title').textContent = type + ' ' + orderNumber(order);
  const preview = order.preview
    ? '<p class="notice">Test request, excluded from sales totals.</p>'
    : '<p class="field-help">Confirm the request here after you agree on the details with the customer.</p>';
  const meta = [['Customer', order.name || 'Guest'], ['Contact', order.contact || '—'],
    ['Received', orderDate(order.createdAt)], ['Order channel', channelLabels[order.channel] || 'Storefront']];
  if (order.deliveryCity) meta.push(['Delivery city', order.deliveryCity]);
  if (order.deliveryZip) meta.push(['Delivery ZIP code', order.deliveryZip]);
  if (order.deliveryDate) {
    const day = new Date(order.deliveryDate);
    meta.push([event ? 'Event date' : 'Requested delivery date',
      Number.isFinite(day.valueOf()) ? calendarDate.format(day) : order.deliveryDate]);
  }
  if (Number.isInteger(order.guests)) meta.push(['Guests', count.format(order.guests)]);
  if (order.occasion) meta.push(['Occasion', order.occasion]);
  const lines = (order.items || []).map(item => {
    const bundle = item.included ? '<p class="order-line-included">' + text(item.included) + '</p>' : '';
    return '<li><div>' + count.format(item.quantity) + ' × ' + text(item.name) + bundle + orderChoiceList(item.choices) +
      '</div><span>' + formatMoney(item.quantity * item.priceCents) + '</span></li>';
  }).join('');
  const summary = event ? '' : '<ul class="order-items">' + lines + '</ul><div class="order-total"><span>Order total</span><strong>' +
    formatMoney(order.totalCents) + '</strong></div>';
  $('#order-details').innerHTML = preview + '<dl class="order-meta">' + meta.map(([name, value]) =>
    '<div><dt>' + name + '</dt><dd>' + text(value) + '</dd></div>').join('') +
    '</dl>' + (order.note ? '<p class="order-note">' + text(order.note) + '</p>' : '') + summary;
  $('#event-quote').hidden = !event;
  const quote = orderForm.elements.quote;
  quote.disabled = !event;
  quote.value = Number.isInteger(order.quoteCents) ? (order.quoteCents / 100).toFixed(2) : '';
  orderForm.elements.status.value = order.status;
  notice($('#order-error'));
  orderDialog.showModal();
}

for (const container of ['#recent-orders', '#order-list']) {
  $(container).addEventListener('click', event => {
    const button = event.target.closest('[data-order]');
    const order = button && state.orders.find(value => String(value.id) === button.dataset.order);
    if (order) showOrder(order);
  });
}

orderForm.addEventListener('submit', async event => {
  event.preventDefault();
  const changes = {};
  const fields = orderForm.elements;
  if (fields.status.value !== activeOrder.status) changes.status = fields.status.value;
  if (orderKind(activeOrder) === 'catering') {
    const cents = fields.quote.value === '' ? null : Math.round(Number(fields.quote.value) * 100);
    if (cents !== (activeOrder.quoteCents ?? null)) changes.quoteCents = cents;
  }
  if (!Object.keys(changes).length) {
    orderDialog.close();
    return;
  }
  markBusy(orderForm, true);
  notice($('#order-error'));
  try {
    const { order } = await api('orders/' + encodeURIComponent(activeOrder.id), 'PATCH', changes);
    state.orders = state.orders.map(current => current.id === order.id ? order : current);
    renderOrders();
    orderDialog.close();
    feedback('Request updated.');
    try {
      const refreshed = await api('dashboard');
      if (state) {
        state.stats = refreshed.stats;
        renderStats();
      }
    } catch (error) {
      adminError(error);
    }
  } catch (error) {
    adminError(error, $('#order-error'));
  } finally {
    markBusy(orderForm, false);
  }
});

function sortedCategories() {
  return [...new Set(state.items.map(item => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function updateCategories() {
  const select = $('#dish-category');
  const selected = select.value;
  const categories = sortedCategories();
  select.replaceChildren(new Option('All categories', ''), ...categories.map(name => new Option(name, name)));
  if (categories.includes(selected)) select.value = selected;
  $('#categories').replaceChildren(...suggestedDishCategories.map(name => new Option(name, name)));
}

function renderDishes() {
  const query = $('#dish-query').value.trim().toLowerCase();
  const category = $('#dish-category').value;
  const items = state.items.filter(item => (!category || item.category === category) &&
    [item.name, item.description, item.included, item.category].some(value => String(value || '').toLowerCase().includes(query)));
  if (!items.length) {
    $('#dish-list').innerHTML = '<p class="empty">' +
      (state.items.length ? 'No dishes match these filters.' : 'Add your first dish to start building the menu.') + '</p>';
    return;
  }
  $('#dish-list').innerHTML = items.map(item => {
    const image = photoSource(item.image);
    const placeholder = '<div class="photo-placeholder"' + (image ? ' hidden' : '') + '>' + icon('photo') + '</div>';
    const photo = image ? '<img src="' + text(image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '';
    const price = item.pricePending ? '<span class="pill test">Price pending</span>' : '<strong>' + formatMoney(item.priceCents) + '</strong>';
    const availability = item.pricePending ? 'Visible' : 'Available';
    return '<article class="dish">' + photo + placeholder + '<div class="dish-body"><div class="dish-head"><h2>' +
      text(item.name) + '</h2>' + price + '</div><p>' + text(item.category) +
      '</p><div class="dish-footer"><div class="dish-badges">' +
      (item.available ? '<span class="pill available">' + availability + '</span>' : '<span class="pill unavailable">Unavailable</span>') +
      (item.featured ? '<span class="pill">Featured</span>' : '') + '</div><button type="button" class="text-button" data-dish="' +
      text(item.id) + '" aria-label="Edit ' + text(item.name) + '">Edit</button></div></div></article>';
  }).join('');
  for (const image of $$('.dish > img')) {
    image.addEventListener('error', () => {
      image.hidden = true;
      image.nextElementSibling.hidden = false;
    }, { once: true });
  }
}

$('#dish-query').addEventListener('input', renderDishes);
$('#dish-category').addEventListener('change', renderDishes);

function renderPreview(value) {
  const source = photoSource(value);
  const image = $('#dish-photo-preview');
  image.hidden = !source;
  $('#dish-photo-placeholder').hidden = Boolean(source);
  $('#remove-photo').hidden = !source;
  if (source) image.src = source;
  else image.removeAttribute('src');
}

$('#dish-photo-preview').addEventListener('error', () => {
  $('#dish-photo-preview').hidden = true;
  $('#dish-photo-placeholder').hidden = false;
});

function showDish(item) {
  dishId = item?.id;
  dishForm.reset();
  photoVersion += 1;
  photoPreparing = false;
  uploadedPhoto = item?.image?.startsWith('data:') ? item.image : '';
  $('#dish-dialog-title').textContent = item ? 'Edit dish' : 'Add dish';
  $('#delete-item').hidden = !item;
  const fields = dishForm.elements;
  fields.name.value = item?.name || '';
  fields.description.value = item?.description || '';
  fields.included.value = item?.included ?? '';
  for (const language of translationLanguages) {
    fields[language + 'Name'].value = item?.translations?.[language]?.name ?? '';
    fields[language + 'Description'].value = item?.translations?.[language]?.description ?? '';
    fields[language + 'Included'].value = item?.translations?.[language]?.included ?? '';
  }
  for (const details of $$('details', dishForm)) details.open = false;
  fields.category.value = item?.category || '';
  fields.price.value = item && !item.pricePending ? (item.priceCents / 100).toFixed(2) : '';
  fields.image.value = uploadedPhoto ? '' : item?.image || '';
  fields.sortOrder.value = item?.sortOrder ?? 0;
  fields.available.checked = item ? item.available : true;
  fields.featured.checked = Boolean(item?.featured);
  notice($('#photo-file-state'), uploadedPhoto ? 'Uploaded photo.' : '');
  notice($('#dish-error'));
  renderPreview(item?.image);
  markBusy(dishForm, false);
  dishDialog.showModal();
}

$('#add-item').addEventListener('click', () => showDish());
$('#dish-list').addEventListener('click', event => {
  const button = event.target.closest('[data-dish]');
  const item = button && state.items.find(value => String(value.id) === button.dataset.dish);
  if (item) showDish(item);
});

function usePhotoUrl() {
  photoVersion += 1;
  photoPreparing = false;
  uploadedPhoto = '';
  fileInput.value = '';
  notice($('#photo-file-state'));
  if (dishForm.dataset.busy !== 'true') $('#save-item').disabled = false;
  renderPreview(dishForm.elements.image.value.trim());
}

dishForm.elements.image.addEventListener('input', usePhotoUrl);
$('#remove-photo').addEventListener('click', () => {
  dishForm.elements.image.value = '';
  usePhotoUrl();
  dishForm.elements.image.focus();
});

async function resizePhoto(file, limits = [950, 720, 500]) {
  if (file.size > 20_000_000) throw new Error('Choose a photo smaller than 20 MB.');
  const preview = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = preview;
    await image.decode().catch(() => { throw new Error('Choose a photo your browser can open, such as JPEG, PNG or WebP.'); });
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const limit of limits) {
      const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fffdf9';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let encoded = canvas.toDataURL('image/webp', 0.79);
      if (!encoded.startsWith('data:image/webp')) encoded = canvas.toDataURL('image/jpeg', 0.76);
      if (encoded.length <= 345_000) return encoded;
    }
    throw new Error('This photo could not be resized. Choose a smaller image.');
  } finally {
    URL.revokeObjectURL(preview);
  }
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  const version = ++photoVersion;
  photoPreparing = true;
  $('#save-item').disabled = true;
  notice($('#photo-file-state'), 'Preparing photo…');
  try {
    const image = await resizePhoto(file);
    if (version !== photoVersion) return;
    uploadedPhoto = image;
    dishForm.elements.image.value = '';
    notice($('#photo-file-state'), 'Photo ready to save.');
    renderPreview(image);
  } catch (error) {
    if (version !== photoVersion) return;
    fileInput.value = '';
    notice($('#photo-file-state'), error.message, true);
  } finally {
    if (version === photoVersion) {
      photoPreparing = false;
      if (dishForm.dataset.busy !== 'true') $('#save-item').disabled = false;
    }
  }
});

dishForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (photoPreparing) return;
  notice($('#dish-error'));
  const fields = dishForm.elements;
  const pricePending = fields.price.value === '';
  const item = {
    name: fields.name.value.trim(),
    description: fields.description.value.trim(),
    included: fields.included.value.trim(),
    category: fields.category.value.trim(),
    pricePending,
    ...(pricePending ? {} : { priceCents: Math.round(fields.price.valueAsNumber * 100) }),
    image: uploadedPhoto || fields.image.value.trim(),
    available: fields.available.checked,
    featured: fields.featured.checked,
    sortOrder: Number(fields.sortOrder.value) || 0,
    translations: Object.fromEntries(translationLanguages.map(language => [language, {
      name: fields[language + 'Name'].value.trim(),
      description: fields[language + 'Description'].value.trim(),
      included: fields[language + 'Included'].value.trim(),
    }])),
  };
  if (item.image && !photoSource(item.image)) {
    notice($('#dish-error'), 'Enter an HTTPS photo URL, a storefront asset path or upload a photo.', true);
    fields.image.focus();
    return;
  }
  markBusy(dishForm, true);
  try {
    const method = dishId ? 'PUT' : 'POST';
    const path = dishId ? 'items/' + encodeURIComponent(dishId) : 'items';
    const { item: saved } = await api(path, method, item);
    state.items = [...state.items.filter(current => current.id !== saved.id), saved]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    updateCategories();
    renderDishes();
    dishDialog.close();
    feedback('Dish saved.');
  } catch (error) {
    adminError(error, $('#dish-error'));
  } finally {
    markBusy(dishForm, false);
  }
});

$('#delete-item').addEventListener('click', async () => {
  const dish = state.items.find(item => item.id === dishId);
  if (!dish || !window.confirm('Delete “' + dish.name + '” from the menu?')) return;
  markBusy(dishForm, true);
  notice($('#dish-error'));
  try {
    await api('items/' + encodeURIComponent(dishId), 'DELETE');
    state.items = state.items.filter(item => item.id !== dishId);
    updateCategories();
    renderDishes();
    dishDialog.close();
    feedback('Dish deleted.');
  } catch (error) {
    adminError(error, $('#dish-error'));
  } finally {
    markBusy(dishForm, false);
  }
});

function storefrontValues() {
  for (const name of storefrontTextFields) {
    storefrontDraft[storefrontLanguage][name] = storefrontForm.elements[name].value.trim();
  }
  const values = { ...storefrontDraft.en };
  for (const controls of storefrontSections) {
    values[controls.key + 'Image'] = controls.upload || controls.url.value.trim() || controls.original;
  }
  values.translations = Object.fromEntries(translationLanguages.map(language => [language, { ...storefrontDraft[language] }]));
  return values;
}

function storefrontChanges() {
  const { translations, ...values } = storefrontValues();
  const changes = Object.fromEntries(Object.entries(values)
    .filter(([key, value]) => value !== savedStorefront[key]));
  for (const language of translationLanguages) {
    const localized = Object.fromEntries(Object.entries(translations[language])
      .filter(([key, value]) => value !== savedStorefront.translations[language][key]));
    if (!Object.keys(localized).length) continue;
    changes.translations ??= {};
    changes.translations[language] = localized;
  }
  return changes;
}

function swapStorefrontLanguage(language) {
  storefrontLanguage = language;
  const translate = language !== 'en';
  $('#translation-help').hidden = !translate;
  for (const button of $$('[data-editor-language]', storefrontForm)) {
    button.setAttribute('aria-pressed', String(button.dataset.editorLanguage === language));
  }
  for (const name of storefrontTextFields) {
    const field = storefrontForm.elements[name];
    field.value = storefrontDraft[language][name];
    field.required = !translate && name.endsWith('Title');
    field.lang = language;
  }
}

function loadStorefrontDictionary() {
  dictionaryRequest ??= fetch('/assets/storefront-locales.json', { cache: 'no-cache' })
    .then(response => response.ok ? response.json() : {})
    .then(dictionary => {
      storefrontDictionary = dictionary;
      if (state) updateStorefrontPreview();
    })
    .catch(() => {});
}

function renderStorefront() {
  storefrontForm.reset();
  storefrontDraft = Object.fromEntries(['en', ...translationLanguages].map(language => [language,
    Object.fromEntries(storefrontTextFields.map(name => [name, (language === 'en'
      ? state.settings[name]
      : state.settings.translations?.[language]?.[name]) ?? ''])),
  ]));
  swapStorefrontLanguage(storefrontLanguage);
  for (const controls of storefrontSections) {
    controls.version += 1;
    controls.pending = false;
    controls.upload = '';
    controls.url.value = state.settings[controls.key + 'Image'] ?? '';
    notice(controls.message);
  }
  savedStorefront = storefrontValues();
  notice($('#storefront-error'));
  updateStorefrontPreview();
}

function updateStorefrontPreview() {
  const values = storefrontValues();
  const busy = storefrontForm.dataset.busy === 'true';
  for (const controls of storefrontSections) {
    const { key, section, photo, original } = controls;
    const source = photoSource(values[key + 'Image'], true) || original;
    if (photo.getAttribute('src') !== source) photo.src = source;
    for (const suffix of ['Title', 'Accent', 'Description']) {
      const name = key + suffix;
      const localized = storefrontDraft[storefrontLanguage][name];
      const preview = $('[data-preview-' + suffix.toLowerCase() + ']', section);
      const stock = values[name] === state?.defaultContent?.[name]
        ? storefrontDictionary[storefrontLanguage]?.settings?.[name]
        : '';
      preview.textContent = localized || stock || values[name];
      preview.lang = localized || stock ? storefrontLanguage : 'en';
      storefrontForm.elements[name].placeholder = storefrontLanguage === 'en' ? '' : stock || values[name];
    }
    controls.reset.disabled = busy || (!controls.pending && values[key + 'Image'] === original);
  }
  const pending = storefrontSections.some(controls => controls.pending);
  const dirty = Object.keys(storefrontChanges()).length > 0;
  $('#save-storefront').disabled = busy || pending || !dirty;
  $('#discard-storefront').disabled = busy || (!dirty && !pending);
  const status = $('#storefront-state');
  const message = busy ? 'Saving changes…' : pending ? 'Preparing photo…' : dirty ? 'Unsaved changes' : 'All changes saved';
  if (status.textContent !== message) status.textContent = message;
}

function editStorefrontPhoto(controls) {
  controls.version += 1;
  controls.pending = false;
  controls.upload = '';
  controls.file.value = '';
  notice(controls.message);
  updateStorefrontPreview();
}

for (const controls of storefrontSections) {
  controls.url.addEventListener('input', () => editStorefrontPhoto(controls));
  controls.reset.addEventListener('click', () => {
    controls.url.value = controls.original;
    editStorefrontPhoto(controls);
    controls.url.focus();
  });
  controls.photo.addEventListener('error', () => {
    if (controls.photo.getAttribute('src') === controls.original) return;
    controls.photo.src = controls.original;
    notice(controls.message, 'Photo preview unavailable. Check the image URL or upload the file.', true);
  });
  controls.file.addEventListener('change', async () => {
    const file = controls.file.files[0];
    if (!file) return;
    const version = ++controls.version;
    controls.pending = true;
    notice(controls.message, 'Preparing photo…');
    updateStorefrontPreview();
    try {
      const image = await resizePhoto(file, [1440, 1100, 850, 650]);
      if (version !== controls.version) return;
      controls.upload = image;
      controls.url.value = '';
      notice(controls.message, 'Photo ready to save.');
    } catch (error) {
      if (version !== controls.version) return;
      controls.file.value = '';
      notice(controls.message, error.message, true);
    } finally {
      if (version === controls.version) {
        controls.pending = false;
        updateStorefrontPreview();
      }
    }
  });
}

for (const button of $$('[data-editor-language]', storefrontForm)) {
  button.addEventListener('click', () => {
    if (button.dataset.editorLanguage === storefrontLanguage) return;
    storefrontValues();
    swapStorefrontLanguage(button.dataset.editorLanguage);
    updateStorefrontPreview();
  });
}

storefrontForm.addEventListener('input', event => {
  const { name } = event.target;
  if (!name || name.endsWith('Image')) return;
  updateStorefrontPreview();
});

$('#discard-storefront').addEventListener('click', renderStorefront);

storefrontForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (storefrontSections.some(controls => controls.pending)) return;
  const errorNotice = $('#storefront-error');
  notice(errorNotice);
  const changes = storefrontChanges();
  if (!Object.keys(changes).length) return;
  const missingTitle = storefrontTextFields.find(name => name.endsWith('Title') && !storefrontDraft.en[name]);
  if (missingTitle) {
    swapStorefrontLanguage('en');
    updateStorefrontPreview();
    notice(errorNotice, 'Enter an English headline for both sections.', true);
    storefrontForm.elements[missingTitle].focus();
    return;
  }
  for (const controls of storefrontSections) {
    const value = changes[controls.key + 'Image'];
    if (value && !photoSource(value, true)) {
      notice(controls.message, 'Enter an HTTPS image URL or upload a photo.', true);
      controls.url.focus();
      return;
    }
  }
  markBusy(storefrontForm, true);
  const fields = $$('input,textarea', storefrontForm);
  for (const field of fields) field.disabled = true;
  updateStorefrontPreview();
  try {
    const { settings } = await api('settings', 'PUT', changes);
    if (!state) return;
    state.settings = settings;
    renderStorefront();
  } catch (error) {
    adminError(error, errorNotice);
  } finally {
    for (const field of fields) field.disabled = false;
    markBusy(storefrontForm, false);
    updateStorefrontPreview();
  }
});

function familyPackField(size, suffix) {
  return familyPackForm.elements['pack' + size + suffix];
}

function renderFamilyPacks() {
  const packs = state.settings.familyPacks || [];
  for (const size of familyPackSizes) {
    const pack = packs.find(value => value.size === size);
    const price = familyPackField(size, 'price');
    price.value = Number.isInteger(pack?.priceCents) ? (pack.priceCents / 100).toFixed(2) : '';
    savedFamilyPackValues[price.name] = pack?.priceCents;
    for (const language of familyPackLanguages) {
      const field = familyPackField(size, language);
      const contents = language === 'en' ? pack?.included : pack?.translations?.[language]?.included;
      field.value = contents ?? '';
      savedFamilyPackValues[field.name] = field.value;
    }
  }
  notice($('#family-pack-status'));
}

function changedFamilyPacks() {
  const changes = [];
  for (const size of familyPackSizes) {
    const pack = { size };
    const price = familyPackField(size, 'price');
    const priceCents = Math.round(price.valueAsNumber * 100);
    if (priceCents !== savedFamilyPackValues[price.name]) pack.priceCents = priceCents;
    for (const language of familyPackLanguages) {
      const field = familyPackField(size, language);
      const included = field.value.trim();
      if (included === savedFamilyPackValues[field.name]) continue;
      if (language === 'en') {
        pack.included = included;
      } else {
        pack.translations ??= {};
        pack.translations[language] = { included };
      }
    }
    if (Object.keys(pack).length > 1) changes.push(pack);
  }
  return changes;
}

familyPackForm.addEventListener('input', () => notice($('#family-pack-status')));
familyPackForm.addEventListener('submit', async event => {
  event.preventDefault();
  const status = $('#family-pack-status');
  const familyPacks = changedFamilyPacks();
  if (!familyPacks.length) {
    notice(status, 'Family packs are up to date.');
    return;
  }
  markBusy(familyPackForm, true);
  const fields = $$('input,textarea', familyPackForm);
  for (const field of fields) field.disabled = true;
  try {
    const { settings } = await api('settings', 'PUT', { familyPacks });
    if (!state) return;
    state.settings = settings;
    renderFamilyPacks();
    notice(status, 'Family packs saved.');
  } catch (error) {
    adminError(error, status);
  } finally {
    for (const field of fields) field.disabled = false;
    markBusy(familyPackForm, false);
  }
});

function socialLinkRow(link = {}) {
  const row = $('#social-link-template').content.firstElementChild.cloneNode(true);
  $('[data-social-label]', row).value = link.label ?? '';
  $('[data-social-url]', row).value = link.url ?? '';
  return row;
}

function updateSocialLinkRows() {
  const rows = [...socialLinkRows.children];
  rows.forEach((row, index) => {
    row.setAttribute('aria-label', 'Additional social link ' + (index + 1));
    $('[data-remove-social-link]', row).setAttribute('aria-label', 'Remove link ' + (index + 1));
  });
  socialLinkRows.hidden = !rows.length;
  addSocialLink.disabled = rows.length >= maxSocialLinks || settingsForm.dataset.busy === 'true';
}

function readSocialLinks() {
  return [...socialLinkRows.children].map(row => ({
    label: $('[data-social-label]', row).value.trim(),
    url: $('[data-social-url]', row).value.trim(),
  })).filter(link => link.label || link.url);
}

function validateSocialLinks() {
  const error = $('#social-links-error');
  notice(error);
  for (const row of socialLinkRows.children) {
    const label = $('[data-social-label]', row);
    const url = $('[data-social-url]', row);
    const name = label.value.trim();
    const address = url.value.trim();
    if (!name && !address) continue;
    if (!name || name.length > 40) {
      notice(error, 'Enter a link name of up to 40 characters.', true);
      label.focus();
      return false;
    }
    try {
      const parsed = new URL(address);
      if (/^https:\/\//i.test(address) && address.length <= 500 && parsed.href.length <= 500
        && !parsed.username && !parsed.password) continue;
    } catch {
      // An incomplete or relative URL uses the same field message.
    }
    notice(error, 'Enter a complete HTTPS link of up to 500 characters.', true);
    url.focus();
    return false;
  }
  return true;
}

addSocialLink.addEventListener('click', () => {
  if (addSocialLink.disabled) return;
  const row = socialLinkRow();
  socialLinkRows.append(row);
  updateSocialLinkRows();
  $('[data-social-label]', row).focus();
});

socialLinkRows.addEventListener('click', event => {
  const button = event.target.closest('[data-remove-social-link]');
  if (!button) return;
  const row = button.closest('[data-social-link]');
  const neighbor = row.nextElementSibling || row.previousElementSibling;
  row.remove();
  notice($('#social-links-error'));
  updateSocialLinkRows();
  (neighbor ? $('[data-social-label]', neighbor) : addSocialLink).focus();
});

socialLinkRows.addEventListener('input', () => notice($('#social-links-error')));

function readSettingsForm() {
  const values = Object.fromEntries(new FormData(settingsForm));
  values.deliveryCities = values.deliveryCities.split(/[\n,]+/).map(city => city.trim()).filter(Boolean);
  values.ordersPaused = settingsForm.elements.ordersPaused.checked;
  values.socialLinks = readSocialLinks();
  for (const name of deliveryMinimumFields) {
    values[name] = Math.round(settingsForm.elements[name].valueAsNumber * 100);
  }
  return values;
}

function renderSettings() {
  for (const field of $$('input[name],textarea[name]', settingsForm)) {
    const value = state.settings[field.name];
    if (field.type === 'checkbox') field.checked = Boolean(value);
    else if (field.name === 'deliveryCities') field.value = Array.isArray(value) ? value.join('\n') : '';
    else if (deliveryMinimumFields.includes(field.name)) field.value = Number.isInteger(value) ? (value / 100).toFixed(2) : '';
    else field.value = value ?? '';
  }
  const links = Array.isArray(state.settings.socialLinks) ? state.settings.socialLinks : [];
  socialLinkRows.replaceChildren(...links.map(socialLinkRow));
  updateSocialLinkRows();
  notice($('#social-links-error'));
  savedSettings = readSettingsForm();
}

settingsForm.addEventListener('submit', async event => {
  event.preventDefault();
  const errorNotice = $('#settings-error');
  notice(errorNotice);
  if (!validateSocialLinks()) return;
  const values = readSettingsForm();
  if (values.deliveryCities.length > 50 || values.deliveryCities.some(city => city.length > 100)) {
    notice(errorNotice, 'Enter up to 50 cities, with up to 100 characters per city.', true);
    settingsForm.elements.deliveryCities.focus();
    return;
  }
  for (const name of deliveryMinimumFields) {
    const field = settingsForm.elements[name];
    if (!field.checkValidity()) {
      notice(errorNotice, 'Enter a minimum from $0 to $1,000,000 with up to two decimal places.', true);
      field.focus();
      return;
    }
  }
  const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => {
    if (key === 'deliveryCities') return value.join('\n') !== savedSettings.deliveryCities?.join('\n');
    if (key === 'socialLinks') return JSON.stringify(value) !== JSON.stringify(savedSettings.socialLinks);
    return value !== savedSettings[key];
  }));
  if (!Object.keys(changes).length) {
    feedback('Settings are up to date.');
    return;
  }
  markBusy(settingsForm, true);
  try {
    const { settings } = await api('settings', 'PUT', changes);
    state.settings = settings;
    renderSettings();
    renderDashboard();
    feedback('Settings saved.');
  } catch (error) {
    adminError(error, errorNotice);
  } finally {
    markBusy(settingsForm, false);
    updateSocialLinkRows();
  }
});

for (const dialog of $$('dialog')) {
  dialog.addEventListener('cancel', event => {
    if ($('form', dialog).dataset.busy === 'true') event.preventDefault();
  });
  for (const closer of $$('[data-close]', dialog)) {
    closer.addEventListener('click', () => dialog.close());
  }
}

try {
  showDashboard(await api('dashboard'));
} catch (error) {
  showLogin(error.status === 401 ? '' : accessMessage(error));
}

const passwordShortcut = document.createElement('button');
passwordShortcut.type = 'button';
passwordShortcut.textContent = 'Change password';
passwordShortcut.addEventListener('click', () => {
  goToView('settings');
  $('#password-settings').open = true;
  $('#current-password').focus();
  $('#password-settings').scrollIntoView({block:'center'});
});
$('#logout').before(passwordShortcut);
const accessHelp = document.createElement('details');
const accessLabel = document.createElement('summary');
accessLabel.textContent = 'First sign-in or changing your password?';
accessHelp.append(accessLabel, 'For first access, the site owner sets ADMIN_PASSWORD in Cloudflare Worker secrets. Sign in with that password, then choose Change password. If you already changed it, use your latest password.');
$('#login-form').after(accessHelp);
