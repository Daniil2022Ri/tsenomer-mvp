/* Ценомер — логика демо-витрины.
 * Единственный внешний слой: без сборки, без бэкенда, без сетевых запросов.
 * Каталог, корзина, демо-аккаунт и заказы живут в localStorage браузера.
 */
(function () {
  'use strict';

  const {
    CITY,
    CATALOG_TOTAL,
    PICKUP_POINTS,
    STORES,
    CATEGORIES,
    GROUPS,
    GROUP_OF_CATEGORY,
    FURNITURE_CATEGORIES,
    FOOD_CATEGORIES,
    DINING_CATEGORIES,
    TECH_CATEGORIES,
    PRODUCTS,
    PRODUCT_MAP,
    CATEGORY_MAP,
    STORE_MAP,
    PARSED_AT,
    formatPrice,
    formatNumber,
    categoryCount
  } = window.SHOP;

  const DNS_DATE = String(PARSED_AT || '').split('-').reverse().join('.');
  const REAL_DATE = '21.12.2026';

  const STORAGE_KEY = 'tsenomer_demo_v1';
  const THEME_KEY = 'tsenomer_theme';
  const DEMO_CREDENTIALS = { email: 'demo@tsenomer.ru', password: 'demo1234', salt: 'tsenomer-demo-salt' };
  const FREE_DELIVERY_FROM = 5000;
  const DELIVERY_LABELS = { courier: 'Курьером', pickup: 'Самовывоз' };
  const STOCK_LABELS = { many: 'В наличии', few: 'Осталось мало', none: 'Нет в наличии' };
  const PAYMENT_LABELS = { card: 'Картой онлайн (демо)', cash: 'При получении' };
  const SORT_OPTIONS = [
    { value: 'popular', label: 'По популярности' },
    { value: 'price-asc', label: 'Сначала дешевле' },
    { value: 'price-desc', label: 'Сначала дороже' },
    { value: 'rating', label: 'По рейтингу' },
    { value: 'benefit', label: 'По размеру выгоды' }
  ];

  const view = document.getElementById('view');
  const scrim = document.getElementById('scrim');
  const cartDrawer = document.getElementById('cartDrawer');
  const cartContent = document.getElementById('cartContent');
  const modalRoot = document.getElementById('modalRoot');
  const toastRoot = document.getElementById('toastRoot');
  const searchForm = document.getElementById('searchForm');
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  const accountBtn = document.getElementById('accountBtn');
  const accountIcon = document.getElementById('accountIcon');
  const accountLabel = document.getElementById('accountLabel');
  const cartBtn = document.getElementById('cartBtn');
  const cartCount = document.getElementById('cartCount');
  const catNav = document.getElementById('catNav');

  let db = emptyDb();
  let currentModal = null;
  let lastFocused = null;
  let pendingCheckout = false;
  let cartOpen = false;
  let filtersOpen = false;
  let accountTab = 'orders';
  let scrimTimer = null;
  let pickup = { delivery: 'courier', pointId: null, origin: null, views: [] };
  const pickupMaps = {};

  const CATALOG_PAGE = 24;
  const GROUP_PAGE = 12;
  const groupLimits = {};
  const catalogSectionLimits = {};
  const subFilters = {};
  const ui = {
    route: { name: 'home', q: '' },
    catalogTotal: Number(CATALOG_TOTAL) || 0,
    catalogLimit: 24,
    filters: {
      q: '',
      stores: new Set(STORES.map((store) => store.id)),
      min: null,
      max: null,
      sort: 'popular'
    }
  };

  /* ------------------------------------------------------------------ */
  /* Утилиты                                                             */
  /* ------------------------------------------------------------------ */

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.from((root || document).querySelectorAll(selector));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[character]));
  }

  function icon(name, extraClass) {
    return '<svg class="icon' + (extraClass ? ' ' + extraClass : '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function storeMark(store, size) {
    return '<span class="store-mark store-mark--' + store.id + (size ? ' store-mark--' + size : '') + '">' + escapeHtml(store.mark) + '</span>';
  }

  function plural(number, forms) {
    const abs = Math.abs(number);
    const lastTwo = abs % 100;
    const lastOne = abs % 10;
    if (lastTwo >= 11 && lastTwo <= 19) return forms[2];
    if (lastOne === 1) return forms[0];
    if (lastOne >= 2 && lastOne <= 4) return forms[1];
    return forms[2];
  }

  function countLabel(number, one, few, many) {
    return formatNumber(number) + ' ' + plural(number, [one, few, many]);
  }

  function normalize(value) {
    return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function firstName(fullName) {
    return String(fullName || '').trim().split(/\s+/)[0] || 'друг';
  }

  function initials(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Ц';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function formatDate(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }

  function formatDateTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function randomSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  async function hashPassword(password, salt) {
    const material = salt + ':' + password;
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      const encoded = new TextEncoder().encode(material);
      const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
    let hash = 2166136261;
    for (let index = 0; index < material.length; index += 1) {
      hash ^= material.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return 'fnv-' + (hash >>> 0).toString(16);
  }

  /* ------------------------------------------------------------------ */
  /* Хранилище и демо-аккаунт                                            */
  /* ------------------------------------------------------------------ */

  function emptyDb() {
    return {
      version: 1,
      users: [],
      sessionEmail: null,
      carts: { guest: [] },
      orderSeq: 0
    };
  }

  function loadDb() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyDb();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.users)) return emptyDb();
      return {
        version: 1,
        users: parsed.users,
        sessionEmail: parsed.sessionEmail || null,
        carts: parsed.carts || { guest: [] },
        orderSeq: Number(parsed.orderSeq) || 0
      };
    } catch (error) {
      return emptyDb();
    }
  }

  function saveDb() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (error) {
      showToast('Не удалось сохранить данные в браузере. Проверьте настройки приватности.', 'error');
    }
  }

  function currentUser() {
    if (!db.sessionEmail) return null;
    return db.users.find((user) => user.email === db.sessionEmail) || null;
  }

  function currentUserOrders() {
    const user = currentUser();
    return user && Array.isArray(user.orders) ? user.orders : [];
  }

  function makeOrderItem(product, offer, quantity) {
    return {
      productId: product.id,
      storeId: offer.storeId,
      storeName: STORE_MAP[offer.storeId].name,
      title: product.title,
      image: product.image,
      imageFit: product.imageFit,
      price: offer.price,
      qty: quantity
    };
  }

  function makeSeedOrder(user) {
    const first = PRODUCT_MAP['apple-airpods-pro-3-belyy-2025'];
    const second = PRODUCT_MAP['xiaomi-smart-band-10'];
    if (!first || !second) return null;
    const items = [
      makeOrderItem(first, first.bestOffer, 1),
      makeOrderItem(second, second.bestOffer, 1)
    ];
    const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    return {
      id: 'order-demo-seed',
      number: 'CM-' + new Date().getFullYear() + '-0001',
      createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      status: 'Доставлен',
      statusType: 'done',
      items,
      total,
      delivery: 'courier',
      deliveryLabel: DELIVERY_LABELS.courier,
      payment: 'card',
      paymentLabel: PAYMENT_LABELS.card,
      customer: { name: user.name, phone: user.phone, address: user.address }
    };
  }

  async function seedDemoUser() {
    if (db.users.some((user) => user.email === DEMO_CREDENTIALS.email)) return;
    const demoUser = {
      id: 'demo-user',
      name: 'Демо Покупатель',
      email: DEMO_CREDENTIALS.email,
      phone: '+7 900 000-00-00',
      address: 'Москва, ул. Демонстрационная, 1',
      salt: DEMO_CREDENTIALS.salt,
      passwordHash: await hashPassword(DEMO_CREDENTIALS.password, DEMO_CREDENTIALS.salt),
      isDemo: true,
      createdAt: new Date().toISOString(),
      orders: []
    };
    const seedOrder = makeSeedOrder(demoUser);
    if (seedOrder) {
      demoUser.orders.push(seedOrder);
      db.orderSeq = Math.max(db.orderSeq, 1);
    }
    db.users.push(demoUser);
    saveDb();
  }

  /* ------------------------------------------------------------------ */
  /* Корзина                                                             */
  /* ------------------------------------------------------------------ */

  function cartKey() {
    return db.sessionEmail || 'guest';
  }

  function getCart() {
    if (!Array.isArray(db.carts[cartKey()])) db.carts[cartKey()] = [];
    return db.carts[cartKey()];
  }

  function findLine(productId, storeId) {
    return getCart().find((line) => line.productId === productId && line.storeId === storeId) || null;
  }

  function cartDetails() {
    return getCart().map((line) => {
      const product = PRODUCT_MAP[line.productId];
      const offer = product ? product.offers.find((item) => item.storeId === line.storeId) : null;
      if (!product || !offer) return null;
      return {
        line,
        product,
        offer,
        store: STORE_MAP[line.storeId],
        total: offer.price * line.qty
      };
    }).filter(Boolean);
  }

  function cartTotals() {
    const details = cartDetails();
    const count = details.reduce((sum, item) => sum + item.line.qty, 0);
    const subtotal = details.reduce((sum, item) => sum + item.total, 0);
    const savings = details.reduce((sum, item) => sum + Math.max(0, (item.product.maxPrice - item.offer.price) * item.line.qty), 0);
    return { details, count, subtotal, savings, delivery: subtotal >= FREE_DELIVERY_FROM || subtotal === 0 ? 0 : 399 };
  }

  function mergeGuestCart(email) {
    const guest = Array.isArray(db.carts.guest) ? db.carts.guest : [];
    if (!guest.length) return;
    if (!Array.isArray(db.carts[email])) db.carts[email] = [];
    const target = db.carts[email];
    guest.forEach((line) => {
      const existing = target.find((item) => item.productId === line.productId && item.storeId === line.storeId);
      if (existing) existing.qty = Math.min(99, existing.qty + line.qty);
      else target.push({ productId: line.productId, storeId: line.storeId, qty: line.qty });
    });
    db.carts.guest = [];
  }

  function addToCart(productId, storeId, quantity, options) {
    const opts = options || {};
    const product = PRODUCT_MAP[productId];
    if (!product) return;
    const offer = product.offers.find((item) => item.storeId === storeId) || product.bestOffer;
    const qty = Math.max(1, Number(quantity) || 1);
    const cart = getCart();
    const existing = cart.find((line) => line.productId === product.id && line.storeId === offer.storeId);
    if (existing) existing.qty = Math.min(99, existing.qty + qty);
    else cart.push({ productId: product.id, storeId: offer.storeId, qty });
    saveDb();
    updateHeader(true);
    renderCart();
    if (!opts.silent && !opts.openCart) {
      showToast(product.title + ' — в корзине · ' + STORE_MAP[offer.storeId].name);
    }
    if (opts.openCart) {
      closeModal(false);
      openCart();
    }
  }

  function changeCartQty(productId, storeId, delta) {
    const cart = getCart();
    const line = cart.find((item) => item.productId === productId && item.storeId === storeId);
    if (!line) return;
    line.qty = Math.min(99, line.qty + delta);
    if (line.qty <= 0) removeCartLine(productId, storeId);
    else {
      saveDb();
      updateHeader();
      renderCart();
    }
  }

  function removeCartLine(productId, storeId) {
    db.carts[cartKey()] = getCart().filter((line) => !(line.productId === productId && line.storeId === storeId));
    saveDb();
    updateHeader();
    renderCart();
  }

  function clearCart() {
    db.carts[cartKey()] = [];
    saveDb();
    updateHeader();
    renderCart();
  }

  function repeatOrder(orderId) {
    const order = currentUserOrders().find((item) => item.id === orderId);
    if (!order) return;
    let added = 0;
    order.items.forEach((item) => {
      const product = PRODUCT_MAP[item.productId];
      if (!product) return;
      const offer = product.offers.find((entry) => entry.storeId === item.storeId) || product.bestOffer;
      addToCart(product.id, offer.storeId, item.qty, { silent: true });
      added += 1;
    });
    if (!added) {
      showToast('Товары из этого заказа больше не представлены в каталоге.', 'error');
      return;
    }
    openCart();
  }

  /* ------------------------------------------------------------------ */
  /* Пункты выдачи: наличие, расстояния, карта                           */
  /* ------------------------------------------------------------------ */

  function hashString(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function pointStock(product, point) {
    if (product.storeId && product.storeId === point.storeId) return 'many';
    const score = hashString(product.id + '|' + point.id) % 100;
    if (score < 48) return 'many';
    if (score < 74) return 'few';
    return 'none';
  }

  function distanceKm(from, to) {
    const rad = (deg) => (deg * Math.PI) / 180;
    const dLat = rad(to.lat - from.lat);
    const dLng = rad(to.lng - from.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
    return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
  }

  function buildPickupViews(products, origin) {
    const from = origin || CITY;
    return PICKUP_POINTS.map((point) => {
      const levels = products.map((product) => ({ product, level: pointStock(product, point) }));
      const availableCount = levels.filter((entry) => entry.level !== 'none').length;
      return { point, store: STORE_MAP[point.storeId], levels, availableCount, total: products.length, distance: distanceKm(from, point) };
    }).sort((a, b) => b.availableCount - a.availableCount || a.distance - b.distance);
  }

  function pickupAvailability(view) {
    if (view.total === 1) {
      const level = view.levels[0].level;
      return { text: STOCK_LABELS[level], tone: level === 'many' ? 'ok' : level === 'few' ? 'warn' : 'bad' };
    }
    if (!view.availableCount) return { text: 'Товаров нет в наличии', tone: 'bad' };
    if (view.availableCount === view.total) return { text: 'Все ' + countLabel(view.total, 'товар', 'товара', 'товаров') + ' в наличии', tone: 'ok' };
    return { text: 'В наличии ' + view.availableCount + ' из ' + view.total, tone: 'warn' };
  }

  function pickupItemMarkup(view, options) {
    const opts = options || {};
    const avail = pickupAvailability(view);
    const point = view.point;
    const tag = opts.interactive ? 'button' : 'div';
    const attrs = opts.interactive
      ? ' type="button" data-action="pickup-select" data-point-id="' + point.id + '" aria-pressed="' + Boolean(opts.selected) + '"'
      : '';
    return '<' + tag + ' class="pickup-item' + (opts.selected ? ' is-active' : '') + (opts.compact ? ' pickup-item--compact' : '') + '"' + attrs + '>' +
      '<span class="pickup-item__top">' + storeMark(view.store, 'xs') + '<strong>' + escapeHtml(point.name) + '</strong>' +
        (opts.closest ? '<em class="pickup-item__badge">ближайший</em>' : '') +
        '<span class="pickup-item__distance">' + view.distance.toFixed(1).replace('.', ',') + ' км</span>' +
      '</span>' +
      '<span class="pickup-item__address">' + escapeHtml(point.address) + ' · м. ' + escapeHtml(point.metro) + ' · ' + escapeHtml(point.hours) + '</span>' +
      '<span class="pickup-item__meta"><em class="pickup-item__avail pickup-item__avail--' + avail.tone + '">' + escapeHtml(avail.text) + '</em></span>' +
    '</' + tag + '>';
  }

  function pickupListMarkup(views, options) {
    const opts = options || {};
    const closest = views.filter((view) => view.availableCount > 0).sort((a, b) => a.distance - b.distance)[0];
    return views.map((view) => pickupItemMarkup(view, {
      interactive: opts.interactive,
      compact: opts.compact,
      selected: opts.selectedId === view.point.id,
      closest: Boolean(closest) && closest.point.id === view.point.id
    })).join('');
  }

  function destroyPickupMaps() {
    Object.keys(pickupMaps).forEach((id) => {
      pickupMaps[id].remove();
      delete pickupMaps[id];
    });
  }

  function ensurePickupMap(containerId, views, selectedId, onSelect) {
    const container = document.getElementById(containerId);
    if (!container) return null;
    if (pickupMaps[containerId]) return pickupMaps[containerId];
    if (!window.L) {
      container.classList.add('pickup-map--fallback');
      container.innerHTML = '<span>' + icon('map-pin') + 'Карта недоступна — выберите пункт из списка.</span>';
      return null;
    }
    const map = window.L.map(container, { scrollWheelZoom: false, zoomControl: true });
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(map);
    const bounds = [];
    const markers = {};
    views.forEach((view) => {
      const avail = pickupAvailability(view);
      const marker = window.L.marker([view.point.lat, view.point.lng], {
        title: view.point.name,
        keyboard: false,
        icon: window.L.divIcon({
          className: 'pickup-marker pickup-marker--' + avail.tone + (view.point.id === selectedId ? ' is-active' : ''),
          html: '<span>' + escapeHtml(view.store.short) + '</span>',
          iconSize: [32, 32],
          iconAnchor: [16, 16]
        })
      });
      if (onSelect) marker.on('click', () => onSelect(view.point.id));
      marker.addTo(map);
      markers[view.point.id] = marker;
      bounds.push([view.point.lat, view.point.lng]);
    });
    if (bounds.length) map.fitBounds(bounds, { padding: [26, 26], maxZoom: 12 });
    map.selectPoint = (pointId, pan) => {
      Object.keys(markers).forEach((id) => {
        const element = markers[id].getElement();
        if (element) element.classList.toggle('is-active', id === pointId);
        markers[id].setZIndexOffset(id === pointId ? 500 : 0);
      });
      const view = views.find((item) => item.point.id === pointId);
      if (view && pan) map.panTo([view.point.lat, view.point.lng], { animate: true });
    };
    pickupMaps[containerId] = map;
    window.setTimeout(() => map.invalidateSize(), 60);
    return map;
  }

  function checkoutPickupViews() {
    const details = cartTotals().details;
    const storeIds = new Set(details.map((item) => item.store.id));
    const views = buildPickupViews(details.map((item) => item.product), pickup.origin);
    return views.filter((view) => storeIds.has(view.point.storeId));
  }

  function ensureCheckoutPickupMap(rebuild) {
    if (rebuild && pickupMaps.pickupMap) {
      pickupMaps.pickupMap.remove();
      delete pickupMaps.pickupMap;
    }
    const map = ensurePickupMap('pickupMap', pickup.views, pickup.pointId, selectPickupPoint);
    if (map) map.selectPoint(pickup.pointId, true);
  }

  function updateCheckoutSummary() {
    const totals = cartTotals();
    const isPickup = pickup.delivery === 'pickup';
    const deliveryCost = isPickup ? 0 : totals.delivery;
    const total = totals.subtotal + deliveryCost;
    const cost = document.getElementById('checkoutDeliveryCost');
    if (cost) cost.textContent = isPickup ? 'Самовывоз · бесплатно' : (deliveryCost === 0 ? 'Бесплатно' : formatPrice(deliveryCost));
    const totalEl = document.getElementById('checkoutTotal');
    if (totalEl) totalEl.textContent = formatPrice(total);
    const submitEl = document.getElementById('checkoutSubmitTotal');
    if (submitEl) submitEl.textContent = formatPrice(total);
    const note = document.getElementById('pickupSummary');
    if (note) {
      const view = pickup.views.find((item) => item.point.id === pickup.pointId);
      note.textContent = view ? view.point.name + ' · ' + view.point.address + ' · ' + view.point.hours : 'Выберите пункт на карте или в списке';
      note.classList.toggle('is-empty', !view);
    }
  }

  function selectPickupPoint(pointId) {
    const view = pickup.views.find((item) => item.point.id === pointId);
    if (!view) return;
    pickup.pointId = pointId;
    const input = document.getElementById('pickupId');
    if (input) input.value = pointId;
    $$('#pickupList .pickup-item').forEach((element) => {
      const active = element.dataset.pointId === pointId;
      element.classList.toggle('is-active', active);
      element.setAttribute('aria-pressed', String(active));
    });
    if (pickupMaps.pickupMap) pickupMaps.pickupMap.selectPoint(pointId, true);
    updateCheckoutSummary();
  }

  function ensureDeliveryMap() {
    const container = document.getElementById('deliveryMap');
    if (!container) return null;
    if (pickupMaps.deliveryMap) return pickupMaps.deliveryMap;
    if (!window.L) {
      container.classList.add('pickup-map--fallback');
      container.innerHTML = '<span>' + icon('map-pin') + 'Карта недоступна — доставка по Москве и области.</span>';
      return null;
    }
    const map = window.L.map(container, { scrollWheelZoom: false, zoomControl: true }).setView([CITY.lat, CITY.lng], 11);
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    window.L.circle([CITY.lat, CITY.lng], { radius: 14000, color: '#2357ff', weight: 2, fillColor: '#2357ff', fillOpacity: 0.08, interactive: false }).addTo(map);
    window.L.marker([CITY.lat, CITY.lng], {
      title: 'Курьерская доставка — Москва',
      keyboard: false,
      icon: window.L.divIcon({ className: 'pickup-marker pickup-marker--ok', html: '<span>🚚</span>', iconSize: [32, 32], iconAnchor: [16, 16] })
    }).addTo(map).bindTooltip('Курьер доставит заказ по Москве', { direction: 'top', offset: [0, -12] });
    pickupMaps.deliveryMap = map;
    window.setTimeout(() => map.invalidateSize(), 60);
    return map;
  }

  function setDeliveryMethod(value) {
    const canPickup = cartTotals().details.every((item) => !item.store.deliveryOnly) && pickup.views.length > 0;
    if (value === 'pickup' && !canPickup) value = 'courier';
    pickup.delivery = value === 'pickup' ? 'pickup' : 'courier';
    const isPickup = pickup.delivery === 'pickup';
    const block = document.getElementById('pickupBlock');
    const courierBlock = document.getElementById('courierBlock');
    const addressField = document.getElementById('addressField');
    if (block) block.hidden = !isPickup;
    if (courierBlock) courierBlock.hidden = isPickup;
    if (addressField) addressField.hidden = isPickup;
    if (isPickup) ensureCheckoutPickupMap(false);
    else ensureDeliveryMap();
    updateCheckoutSummary();
  }

  function paintCheckoutPickup() {
    const list = document.getElementById('pickupList');
    const input = document.getElementById('pickupId');
    if (!list) return;
    list.innerHTML = pickupListMarkup(pickup.views, { interactive: true, selectedId: pickup.pointId });
    if (input) input.value = pickup.pointId || '';
    updateCheckoutSummary();
  }

  function locatePickup() {
    if (!navigator.geolocation) {
      showToast('Геолокация недоступна — пункты отсортированы от центра города.', 'error');
      return;
    }
    const apply = (origin) => {
      pickup.origin = origin;
      pickup.views = checkoutPickupViews();
      const preferred = pickup.views.find((view) => view.availableCount === view.total) || pickup.views[0];
      pickup.pointId = preferred ? preferred.point.id : null;
      paintCheckoutPickup();
      ensureCheckoutPickupMap(true);
      if (preferred) showToast('Ближайший пункт: ' + preferred.point.name + ' · ' + preferred.distance.toFixed(1).replace('.', ',') + ' км');
    };
    showToast('Определяем местоположение…');
    navigator.geolocation.getCurrentPosition(
      (position) => apply({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => {
        showToast('Не удалось определить местоположение — считаем расстояния от центра города.', 'error');
        if (!pickup.origin) apply(null);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }

  /* ------------------------------------------------------------------ */
  /* Модальные окна и оверлеи                                             */
  /* ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ */
  /* Тема: светлая / тёмная                                              */
  /* ------------------------------------------------------------------ */

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#080e1a' : '#0c1424');
    const button = document.getElementById('themeBtn');
    if (button) {
      const label = next === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.setAttribute('aria-pressed', String(next === 'dark'));
    }
    const text = document.getElementById('themeLabel');
    if (text) text.textContent = next === 'dark' ? 'Тёмная' : 'Светлая';
  }

  function toggleTheme() {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch (error) { /* приватный режим — тема просто не запомнится */ }
  }

  function initTheme() {
    applyTheme(currentTheme());
  }

  function updateBodyLock() {
    const locked = Boolean(currentModal) || cartOpen || filtersOpen;
    document.body.classList.toggle('no-scroll', locked);
    if (cartOpen || filtersOpen) showScrim();
    else hideScrim();
  }

  function showScrim() {
    window.clearTimeout(scrimTimer);
    scrim.hidden = false;
    window.requestAnimationFrame(() => scrim.classList.add('is-visible'));
  }

  function hideScrim() {
    scrim.classList.remove('is-visible');
    window.clearTimeout(scrimTimer);
    scrimTimer = window.setTimeout(() => {
      if (!cartOpen && !filtersOpen) scrim.hidden = true;
    }, 260);
  }

  function openCart() {
    if (filtersOpen) closeFilters(false);
    cartOpen = true;
    renderCart();
    cartDrawer.classList.add('is-open');
    cartDrawer.setAttribute('aria-hidden', 'false');
    updateBodyLock();
    window.requestAnimationFrame(() => {
      const closeButton = $('.cart__close', cartContent);
      if (closeButton) closeButton.focus({ preventScroll: true });
    });
  }

  function closeCart(focusAfter) {
    if (!cartOpen) {
      if (focusAfter === false) return;
    }
    cartOpen = false;
    cartDrawer.classList.remove('is-open');
    cartDrawer.setAttribute('aria-hidden', 'true');
    updateBodyLock();
    if (focusAfter !== false) {
      window.setTimeout(() => cartBtn.focus({ preventScroll: true }), 20);
    }
  }

  function openFilters() {
    filtersOpen = true;
    const panel = $('#filtersPanel');
    if (panel) panel.classList.add('is-open');
    updateBodyLock();
    window.requestAnimationFrame(() => {
      const closeButton = $('.filters__mobile-head .icon-btn', panel || document);
      if (closeButton) closeButton.focus({ preventScroll: true });
    });
  }

  function closeFilters(focusAfter) {
    filtersOpen = false;
    const panel = $('#filtersPanel');
    if (panel) panel.classList.remove('is-open');
    updateBodyLock();
    if (focusAfter !== false) {
      const trigger = $('.filter-open');
      if (trigger) window.setTimeout(() => trigger.focus({ preventScroll: true }), 20);
    }
  }

  function openModal(modal) {
    closeCart(false);
    closeFilters(false);
    const hadModal = Boolean(currentModal);
    if (!hadModal) lastFocused = document.activeElement;
    currentModal = modal;
    renderModal();
    updateBodyLock();
  }

  function closeModal(restoreFocus) {
    if (!currentModal) return;
    const closing = currentModal;
    if (closing.type === 'auth') pendingCheckout = false;
    destroyPickupMaps();
    currentModal = null;
    modalRoot.innerHTML = '';
    updateBodyLock();
    if (restoreFocus !== false && lastFocused && document.contains(lastFocused)) {
      window.setTimeout(() => lastFocused.focus({ preventScroll: true }), 20);
    }
  }

  function modalLayer(options) {
    return '<div class="modal-layer">' +
      '<div class="modal-backdrop" data-action="close-modal"></div>' +
      '<section class="modal ' + (options.className || '') + '" role="dialog" aria-modal="true" aria-labelledby="' + options.titleId + '" tabindex="-1">' +
      '<button class="modal__close" type="button" data-action="close-modal" aria-label="Закрыть окно">' + icon('x') + '</button>' +
      options.body +
      '</section>' +
      '</div>';
  }

  function renderModal() {
    if (!currentModal) {
      modalRoot.innerHTML = '';
      return;
    }
    let markup = '';
    switch (currentModal.type) {
      case 'product':
        markup = renderProductModal();
        break;
      case 'auth':
        markup = renderAuthModal();
        break;
      case 'checkout':
        markup = renderCheckoutModal();
        break;
      case 'success':
        markup = renderSuccessModal();
        break;
      default:
        markup = '';
    }
    destroyPickupMaps();
    modalRoot.innerHTML = markup;
    if (!markup) return;
    afterModalRender();
    window.requestAnimationFrame(() => {
      const target = modalRoot.querySelector('[data-autofocus]') || modalRoot.querySelector('.modal__close');
      if (target) target.focus({ preventScroll: true });
    });
  }

  function afterModalRender() {
    if (!currentModal) return;
    if (currentModal.type === 'product') {
      const product = PRODUCT_MAP[currentModal.productId];
      if (product) {
        const offerStores = new Set((product.offers || []).map((offer) => offer.storeId));
        const inStock = buildPickupViews([product]).filter((view) => offerStores.has(view.point.storeId) && view.availableCount > 0).slice(0, 4);
        if (inStock.length) ensurePickupMap('productPickupMap', inStock, null, null);
      }
    }
    if (currentModal.type === 'checkout') {
      const checked = modalRoot.querySelector('input[name="delivery"]:checked');
      setDeliveryMethod(checked ? checked.value : 'courier');
    }
  }

  function handleTabKey(event) {
    if (event.key !== 'Tab' || !currentModal) return;
    const modal = modalRoot.querySelector('.modal');
    if (!modal) return;
    const focusable = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', modal)
      .filter((element) => element.offsetParent !== null);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Тосты                                                               */
  /* ------------------------------------------------------------------ */

  function showToast(message, type) {
    if (!toastRoot) return;
    const toast = document.createElement('div');
    toast.className = 'toast' + (type === 'error' ? ' toast--error' : '');
    toast.setAttribute('role', 'status');
    toast.innerHTML = '<span class="toast__icon">' + icon(type === 'error' ? 'info' : 'check') + '</span><span class="toast__text">' + escapeHtml(message) + '</span>';
    toastRoot.appendChild(toast);
    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    }, 2800);
    while (toastRoot.children.length > 3) {
      toastRoot.firstElementChild.remove();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Шапка, навигация, подвал                                             */
  /* ------------------------------------------------------------------ */

  function updateHeader(bump) {
    const user = currentUser();
    const totals = cartTotals();
    cartCount.textContent = String(totals.count);
    cartCount.hidden = totals.count === 0;
    if (bump) {
      cartCount.classList.remove('is-bumped');
      void cartCount.offsetWidth;
      cartCount.classList.add('is-bumped');
    }
    accountBtn.classList.toggle('is-authed', Boolean(user));
    if (user) {
      accountIcon.innerHTML = escapeHtml(initials(user.name));
      accountLabel.textContent = firstName(user.name);
      accountBtn.setAttribute('aria-label', 'Личный кабинет: ' + user.name);
    } else {
      accountIcon.innerHTML = icon('user');
      accountLabel.textContent = 'Войти';
      accountBtn.setAttribute('aria-label', 'Личный кабинет');
    }
  }

  function renderCatNav() {
    const route = ui.route;
    const allActive = route.name === 'catalog';
    const fullActive = route.name === 'full';
    const items = [
      '<a class="catnav__link catnav__link--all' + (allActive ? ' is-active' : '') + '" href="#/catalog">' + icon('sparkles') + 'Все категории</a>'
    ];
    GROUPS.forEach((group) => {
      const active = route.name === 'category' && route.slug === group.slug;
      items.push('<a class="catnav__link' + (active ? ' is-active' : '') + '" href="#/category/' + group.slug + '">' + escapeHtml(group.name) + '</a>');
    });
    items.push('<a class="catnav__link catnav__link--full' + (fullActive ? ' is-active' : '') + '" href="#/full">' + icon('package') + 'Каталог DNS</a>');
    catNav.innerHTML = items.join('');
  }

  function renderFooter() {
    const footerStores = document.getElementById('footerStores');
    const footerCats = document.getElementById('footerCats');
    const footerYear = document.getElementById('footerYear');
    if (footerStores) {
      footerStores.innerHTML = STORES.map((store) =>
        '<span class="footer__store">' + storeMark(store, 'xs') + escapeHtml(store.name) + (store.real ? '' : ' · демо') + '</span>'
      ).join('');
    }
    if (footerCats) {
      footerCats.innerHTML = GROUPS.map((group) =>
        '<a href="#/category/' + group.slug + '">' + escapeHtml(group.name) + '</a>'
      ).join('');
    }
    if (footerYear) footerYear.textContent = String(new Date().getFullYear());
  }

  function updateSearchClear() {
    if (!searchClear) return;
    searchClear.hidden = !searchInput.value;
  }

  function submitSearch(rawValue) {
    const query = String(rawValue || '').replace(/\s+/g, ' ').trim();
    navigate(query ? '#/catalog?q=' + encodeURIComponent(query) : '#/catalog');
  }

  function parseHash() {
    const raw = window.location.hash.replace(/^#\/?/, '');
    const parts = raw.split('?');
    const path = parts[0];
    const params = new URLSearchParams(parts[1] || '');
    const segments = path.split('/').filter(Boolean).map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch (error) {
        return segment;
      }
    });
    const q = params.get('q') || '';
    if (!segments.length) return { name: 'home', q };
    if (segments[0] === 'catalog') return { name: 'catalog', q };
    if (segments[0] === 'category' && segments[1]) return { name: 'category', slug: segments[1], q };
    if (segments[0] === 'account') return { name: 'account', q };
    if (segments[0] === 'about') return { name: 'about', q };
    if (segments[0] === 'full') return { name: 'full', q };
    return { name: 'notfound', q };
  }

  function navigate(hash) {
    if (window.location.hash === hash) {
      renderRoute();
    } else {
      window.location.hash = hash;
    }
  }

  function resetScroll() {
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previous;
  }

  function animateView() {
    view.classList.remove('view-enter');
    void view.offsetWidth;
    view.classList.add('view-enter');
  }

  /* ------------------------------------------------------------------ */
  /* Роутинг                                                             */
  /* ------------------------------------------------------------------ */

  function renderRoute() {
    closeModal(false);
    closeCart(false);
    closeFilters(false);
    ui.route = parseHash();
    ui.catalogLimit = CATALOG_PAGE;
    Object.keys(subFilters).forEach((key) => delete subFilters[key]);
    Object.keys(catalogSectionLimits).forEach((key) => delete catalogSectionLimits[key]);
    ui.filters = {
      q: ui.route.q || '',
      stores: new Set(STORES.map((store) => store.id)),
      min: null,
      max: null,
      sort: 'popular'
    };
    filtersOpen = false;
    accountTab = accountTab || 'orders';

    if (searchInput) searchInput.value = ui.route.q || '';
    updateSearchClear();
    renderCatNav();

    const route = ui.route;
    if (route.name === 'home') {
      renderHome();
      document.title = 'Ценомер — один товар, цены всех магазинов';
    } else if (route.name === 'catalog') {
      renderCatalogPage(route);
      document.title = route.q ? 'Поиск: ' + route.q + ' — Ценомер' : 'Все товары — Ценомер';
    } else if (route.name === 'category') {
      const category = CATEGORY_MAP[route.slug];
      if (!category) {
        renderNotFound();
      } else if (category.kind === 'group') {
        renderGroupPage(category);
        document.title = category.name + ' — разделы магазинов — Ценомер';
      } else {
        renderCatalogPage(route);
        document.title = category.name + ' — сравнение цен — Ценомер';
      }
    } else if (route.name === 'account') {
      renderAccountPage();
      document.title = 'Личный кабинет — Ценомер';
    } else if (route.name === 'about') {
      renderAboutPage();
      document.title = 'Как это работает — Ценомер';
    } else if (route.name === 'full') {
      renderFullPage();
      document.title = 'Каталог DNS — все товары — Ценомер';
    } else {
      renderNotFound();
      document.title = 'Страница не найдена — Ценомер';
    }
    updateHeader();
    animateView();
    resetScroll();
  }

  /* ------------------------------------------------------------------ */
  /* Общие фрагменты                                                     */
  /* ------------------------------------------------------------------ */

  function breadcrumbs(items) {
    return '<nav class="breadcrumbs" aria-label="Хлебные крошки">' + items.map((item) => {
      if (item.href) {
        return '<a href="' + item.href + '">' + escapeHtml(item.label) + '</a>' + icon('chevron-right');
      }
      return '<span aria-current="page">' + escapeHtml(item.label) + '</span>';
    }).join('') + '</nav>';
  }

  function ratingMarkup(product, extraClass) {
    return '<div class="rating ' + (extraClass || '') + '">' +
      icon('star') +
      '<strong>' + Number(product.rating).toFixed(1) + '</strong>' +
      '<span class="rating__dot"></span>' +
      '<span>' + formatNumber(product.reviews) + ' ' + plural(product.reviews, ['отзыв', 'отзыва', 'отзывов']) + '</span>' +
      '</div>';
  }

  function catalogTotalLabel() {
    return countLabel(ui.catalogTotal, 'товар', 'товара', 'товаров');
  }

  function productGroup(product) {
    return GROUP_OF_CATEGORY[product.category] || product.category;
  }

  function offersFor(product, storeIds) {
    if (!product.offers || !product.offers.length) return [];
    if (!storeIds || storeIds.size === STORES.length) return product.offers;
    const filtered = product.offers.filter((offer) => storeIds.has(offer.storeId));
    return filtered.length ? filtered : product.offers;
  }

  function offerView(product, storeIds) {
    const offers = offersFor(product, storeIds);
    if (!offers.length) {
      return { offers: [], best: null, bestStore: null, maxPrice: 0, benefit: 0, benefitPercent: 0 };
    }
    const best = offers[0];
    const highest = offers[offers.length - 1];
    const benefit = highest.price - best.price;
    const benefitPercent = highest.price > 0 ? Math.round((benefit / highest.price) * 100) : 0;
    return {
      offers,
      best,
      bestStore: STORE_MAP[best.storeId],
      maxPrice: highest.price,
      benefit,
      benefitPercent
    };
  }

  function fallbackAttr(product) {
    if (!product || !product.imageFallback || product.image === product.imageFallback) return '';
    return ' data-fallback="' + escapeHtml(product.imageFallback) + '" onerror="this.onerror=null;this.src=this.dataset.fallback"';
  }

  function productCard(product, storeIds) {
    const category = CATEGORY_MAP[product.category];
    const viewData = offerView(product, storeIds);
    const bestStore = viewData.bestStore;
    const fitClass = product.imageFit === 'contain' ? ' is-contain' : '';
    const badges = [];
    if (product.hit) badges.push('<span class="pill pill--hit">Хит</span>');
    const benefitBadge = viewData.offers.length > 1 ? viewData.benefitPercent : (product.benefitPercent || 0);
    if (benefitBadge > 0) {
      badges.push('<span class="pill pill--sale" title="Разница между лучшей и самой высокой ценой">−' + benefitBadge + '%</span>');
    }
    const dnsLink = escapeHtml(product.dnsUrl);
    const linkOffer = (product.offers || []).find((offer) => offer.storeId === viewData.best.storeId);
    const linkUrl = (linkOffer && linkOffer.url) || product.storeUrl;
    const linkLabel = (product.source === 'demo' || product.source === 'shared') ? 'Найти на ' : 'Открыть на ';
    const priceRow = viewData.best
      ? '<div class="product-card__price-row">' +
          '<div class="price-block"><span class="price-block__from">от</span><span class="price-block__value">' + formatPrice(viewData.best.price) + '</span></div>' +
          '<button type="button" class="compare-link" data-action="open-product" data-product-id="' + product.id + '" aria-label="Сравнить цены на ' + escapeHtml(product.title) + '">' + icon('chart') + 'Сравнить</button>' +
        '</div>' +
        '<div class="product-card__best">' + storeMark(bestStore, 'xs') + '<span>' + (product.storeUrl ? 'цена магазина' : 'лучшая цена') + ' · <strong>' + escapeHtml(bestStore.name) + '</strong></span></div>' +
        '<div class="product-card__actions">' +
          '<button type="button" class="btn btn--primary btn--block" data-action="add-to-cart" data-product-id="' + product.id + '" data-store-id="' + viewData.best.storeId + '">' + icon('cart') + 'В корзину</button>' +
          (linkUrl ? '<a class="btn btn--outline btn--block" href="' + escapeHtml(linkUrl) + '" target="_blank" rel="noopener">' + icon('arrow-up-right') + linkLabel + escapeHtml(bestStore.name) + '</a>' : '') +
        '</div>'
      : '<div class="product-card__price-row">' +
          '<div class="price-block"><span class="price-block__value price-block__value--text">Цена на сайте DNS</span></div>' +
          '<a class="compare-link" href="' + dnsLink + '" target="_blank" rel="noopener" aria-label="Открыть ' + escapeHtml(product.title) + ' на DNS">' + icon('arrow-up-right') + 'DNS</a>' +
        '</div>' +
        '<div class="product-card__best"><span>Цену и наличие уточняйте в карточке DNS</span></div>' +
        '<div class="product-card__actions">' +
          '<a class="btn btn--outline btn--block" href="' + dnsLink + '" target="_blank" rel="noopener">' + icon('arrow-up-right') + 'Открыть на DNS</a>' +
        '</div>';
    return '<article class="product-card">' +
      '<button type="button" class="product-card__media" data-action="open-product" data-product-id="' + product.id + '" aria-label="Открыть ' + escapeHtml(product.title) + '">' +
        '<img src="' + escapeHtml(product.image) + '" alt="' + escapeHtml(product.title) + '" loading="lazy"' + fallbackAttr(product) + ' class="' + fitClass.trim() + '">' +
        '<span class="product-card__badges">' + badges.join('') + '</span>' +
      '</button>' +
      '<div class="product-card__body">' +
        '<div class="product-card__cat">' + escapeHtml(category.name) + '</div>' +
        '<h3 class="product-card__title"><button type="button" data-action="open-product" data-product-id="' + product.id + '"><span>' + escapeHtml(product.title) + '</span></button></h3>' +
        '<p class="product-card__specs">' + escapeHtml(product.specs.join(' · ')) + '</p>' +
        ratingMarkup(product, 'product-card__rating') +
        priceRow +
      '</div>' +
    '</article>';
  }

  function emptyCatalogMarkup(query) {
    return '<div class="empty-state">' +
      '<span class="empty-state__icon">' + icon('search') + '</span>' +
      '<h2>Ничего не нашлось</h2>' +
      '<p>' + (query ? 'По запросу «' + escapeHtml(query) + '» пока нет товаров. Попробуйте изменить формулировку или сбросить фильтры.' : 'Под текущие фильтры не попал ни один товар. Попробуйте расширить диапазон цены или выбрать больше магазинов.') + '</p>' +
      '<button type="button" class="btn btn--primary" data-action="reset-filters">Сбросить фильтры</button>' +
    '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* Главная                                                             */
  /* ------------------------------------------------------------------ */

  function renderHome() {
    const deal = PRODUCT_MAP['playstation-5-slim'] || PRODUCTS.find((product) => product.hit) || PRODUCTS[0];
    const dealView = offerView(deal);
    const dealMini = dealView.offers.slice(0, 3).map((offer, index) => {
      const store = STORE_MAP[offer.storeId];
      return '<div class="deal-mini' + (index === 0 ? ' is-best' : '') + '">' +
        storeMark(store, 'xs') +
        '<span class="deal-mini__name">' + escapeHtml(store.name) + (offer.demo ? ' <em>демо</em>' : '') + '</span>' +
        '<span class="deal-mini__price">' + formatPrice(offer.price) + '</span>' +
      '</div>';
    }).join('');
    const hits = PRODUCTS.filter((product) => product.hit)
      .sort((first, second) => second.benefitPercent - first.benefitPercent)
      .slice(0, 8);

    const categories = GROUPS.map((group) => {
      const count = categoryCount(group.slug);
      const storeChips = group.sections.map((section) => STORE_MAP[section.storeId]).filter(Boolean)
        .map((store) => '<span class="group-card__store">' + storeMark(store, 'xs') + escapeHtml(store.name) + '</span>').join('');
      return '<a class="category-card group-card" href="#/category/' + group.slug + '" style="--tint:' + group.tint + '">' +
        '<span class="category-card__icon">' + icon(group.icon) + '</span>' +
        '<span><span class="category-card__name">' + escapeHtml(group.name) + '</span>' +
        '<span class="group-card__stores">' + storeChips + '</span>' +
        '<span class="category-card__meta"><span>' + countLabel(count, 'товар', 'товара', 'товаров') + ' · ' + group.sections.length + ' ' + plural(group.sections.length, ['раздел', 'раздела', 'разделов']) + '</span><span class="category-card__arrow">' + icon('chevron-right') + '</span></span></span>' +
      '</a>';
    }).join('');

    const steps = [
      { num: '01', icon: 'search', title: 'Выберите категорию', text: 'Четыре больших раздела — Техника, Мебель, Продукты и Кафе с ресторанами. Внутри — 12 категорий DNS, маркетплейсы и магазины, 10 продуктовых сетей и доставка блюд.' },
      { num: '02', icon: 'chart', title: 'Сравните цены', text: 'Цены DNS — реальные, с карточки товара. Предложения Ozon, WB, Техно Склад, Alexpress и продуктовых сетей — демонстрационные.' },
      { num: '03', icon: 'cart', title: 'Соберите корзину', text: 'Добавляйте товары, оформляйте демо-заказ и следите за ним в личном кабинете.' }
    ].map((step) => (
      '<article class="step-card">' +
        '<span class="step-card__num">' + step.num + '</span>' +
        '<span class="step-card__icon">' + icon(step.icon) + '</span>' +
        '<h3>' + step.title + '</h3>' +
        '<p>' + step.text + '</p>' +
      '</article>'
    )).join('');

    view.innerHTML =
      '<section class="hero">' +
        '<div class="container hero__inner">' +
          '<div class="hero__copy">' +
            '<span class="hero__eyebrow"><span class="pulse-dot"></span>Цены DNS на ' + DNS_DATE + ' · остальные магазины — демо</span>' +
            '<h1>Один товар.<br><span class="hero__accent">Пять цен.</span><br>Одна <span class="hero__highlight">выгода.</span></h1>' +
            '<p class="hero__lead">Техника, мебель, продукты и доставка блюд — в одном месте. В каталоге — <span data-catalog-total-label>' + catalogTotalLabel() + '</span> DNS с реальными ценами, реальные каталоги Ситилинка и Divan.ru, разделы маркетплейсов, 10 продуктовых сетей и кафе с ресторанами.</p>' +
            '<form class="hero-search" id="heroSearch" role="search" autocomplete="off">' +
              icon('search') +
              '<input id="heroSearchInput" name="q" type="search" placeholder="Что ищете? Например, iPhone 15 или PlayStation 5" aria-label="Поиск по товарам">' +
              '<button class="btn btn--primary" type="submit">Найти</button>' +
            '</form>' +
            '<div class="hero__chips"><span>Часто ищут:</span>' +
              ['iPhone', 'PlayStation', 'диван', 'наушники', 'молоко', 'пицца'].map((query) => '<button type="button" class="hero__chip" data-action="search-query" data-query="' + query + '">' + query + '</button>').join('') +
            '</div>' +
            '<div class="hero__stats">' +
              '<div class="hero-stat"><strong>' + STORES.length + '</strong><span>магазинов сравнения</span></div>' +
              '<div class="hero-stat"><strong data-catalog-total>' + formatNumber(ui.catalogTotal) + '</strong><span>товаров DNS с реальными ценами</span></div>' +
              '<div class="hero-stat"><strong>' + PRODUCTS.length + '</strong><span>товаров всего в каталоге</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="hero__visual">' +
            '<div class="hero__halo"></div>' +
            '<div class="hero__deco hero__deco--one"></div>' +
            '<div class="hero__deco hero__deco--two"></div>' +
            '<article class="deal-card">' +
              '<div class="deal-card__top"><span class="deal-card__label">' + icon('sparkles') + 'Выбор дня</span></div>' +
              '<button type="button" class="deal-card__media" data-action="open-product" data-product-id="' + deal.id + '" aria-label="Открыть ' + escapeHtml(deal.title) + '">' +
                '<img src="' + deal.image + '" alt="' + escapeHtml(deal.title) + '" class="' + (deal.imageFit === 'contain' ? 'is-contain' : '') + '">' +
              '</button>' +
              '<div class="deal-card__name">' + escapeHtml(deal.title) + '</div>' +
              '<div class="deal-card__sub">' + escapeHtml(deal.subtitle) + '</div>' +
              dealMini +
              '<div class="deal-card__footer">' +
                '<div><small>Цена DNS</small><div class="deal-card__price">' + formatPrice(dealView.best.price) + '</div></div>' +
                '<button type="button" class="deal-card__more" data-action="open-product" data-product-id="' + deal.id + '">Все ' + STORES.length + ' цен ' + icon('arrow-right') + '</button>' +
              '</div>' +
            '</article>' +
            '<div class="float-chip float-chip--one"><span class="float-chip__icon">' + icon('chart') + '</span><div><strong>' + STORES.length + ' магазинов</strong><span>сравниваем в одном месте</span></div></div>' +
            '<div class="float-chip float-chip--two float-chip--dark"><span class="float-chip__icon float-chip__icon--lime">' + icon('tag') + '</span><div><strong>Выгода ' + formatPrice(dealView.benefit) + '</strong><span>к самому дорогому предложению</span></div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="section section--compact"><div class="container">' +
        '<div class="stores-strip">' +
          '<div class="stores-strip__label">Сравниваем предложения магазинов</div>' +
          '<div class="stores-strip__list">' + STORES.map((store) => '<span class="store-chip">' + storeMark(store, 'sm') + escapeHtml(store.name) + '<em class="tag ' + (store.real ? 'tag--real' : 'tag--demo') + '">' + (store.real ? 'реальные цены' : 'демо') + '</em></span>').join('') + '</div>' +
        '</div>' +
      '</div></section>' +

      '<section class="section"><div class="container">' +
        '<div class="section-head">' +
          '<div><span class="eyebrow">Категории</span><h2>Техника, мебель, продукты и кафе</h2><p>Техника разделена по магазинам: <span data-catalog-total-label>' + catalogTotalLabel() + '</span> DNS в ' + CATEGORIES.length + ' категориях, а рядом — Ozon, Wildberries и Ситилинк. Мебель — маркетплейсы и Divan.ru, продукты — 10 сетей, а также кафе и рестораны с доставкой блюд.</p></div>' +
          '<a class="section-link" href="#/catalog">Весь каталог (' + PRODUCTS.length + ') ' + icon('arrow-right', 'icon--sm') + '</a>' +
        '</div>' +
        '<div class="category-grid group-grid">' + categories + '</div>' +
      '</div></section>' +

      '<section class="section"><div class="container">' +
        '<div class="section-head">' +
          '<div><span class="eyebrow">Хиты покупателей</span><h2>Товары, где есть из чего выбрать</h2><p>Самые обсуждаемые модели в каждой категории по версии DNS. Рядом с реальной ценой DNS — демо-предложения других магазинов.</p></div>' +
          '<a class="section-link" href="#/catalog">Смотреть каталог ' + icon('arrow-right', 'icon--sm') + '</a>' +
        '</div>' +
        '<div class="product-grid">' + hits.map((product) => productCard(product)).join('') + '</div>' +
      '</div></section>' +

      '<section class="section"><div class="container">' +
        '<div class="section-head">' +
          '<div><span class="eyebrow">Как это работает</span><h2>Три шага до выгодной покупки</h2></div>' +
          '<a class="section-link" href="#/about">О данных и демо-режиме ' + icon('arrow-right', 'icon--sm') + '</a>' +
        '</div>' +
        '<div class="steps-grid">' + steps + '</div>' +
        '<div class="cta-banner">' +
          '<div><h2>Попробуйте собрать корзину прямо сейчас</h2><p>Цены DNS — реальные, остальные предложения — демо. Меняйте магазин и количество, оформляйте заказ и проверяйте личный кабинет.</p></div>' +
          '<a class="btn btn--primary btn--lg" href="#/catalog">Перейти в каталог ' + icon('arrow-right') + '</a>' +
        '</div>' +
      '</div></section>';
  }

  /* ------------------------------------------------------------------ */
  /* Каталог и фильтры                                                    */
  /* ------------------------------------------------------------------ */

  function productMatchesQuery(product, query) {
    const normalized = normalize(query);
    if (!normalized) return true;
    const category = CATEGORY_MAP[product.category];
    const haystack = normalize([
      product.title,
      product.subtitle,
      category ? category.name : '',
      (product.specs || []).join(' ')
    ].join(' '));
    return normalized.split(' ').every((token) => haystack.includes(token));
  }

  function productPrice(product) {
    const view = offerView(product, ui.filters.stores);
    return view.best ? view.best.price : null;
  }

  function getCatalogProducts(category) {
    const filters = ui.filters;
    const hasPriceFilter = filters.min != null || filters.max != null;
    const list = PRODUCTS.filter((product) => {
      if (category) {
        if (category.kind === 'group') {
          if (productGroup(product) !== category.slug) return false;
        } else if (product.category !== category.slug) return false;
      }
      if (filters.q && !productMatchesQuery(product, filters.q)) return false;
      const price = productPrice(product);
      if (price == null) return !hasPriceFilter;
      if (filters.min != null && price < filters.min) return false;
      if (filters.max != null && price > filters.max) return false;
      return true;
    });

    const sort = filters.sort;
    const sortPrice = (product) => {
      const price = productPrice(product);
      return price == null ? Infinity : price;
    };
    return list.slice().sort((first, second) => {
      if (sort === 'price-asc') {
        const a = sortPrice(first);
        const b = sortPrice(second);
        return a === b ? 0 : a - b;
      }
      if (sort === 'price-desc') {
        const a = sortPrice(first);
        const b = sortPrice(second);
        if (a === b) return 0;
        return a === Infinity ? 1 : b === Infinity ? -1 : b - a;
      }
      if (sort === 'rating') return second.rating - first.rating || second.reviews - first.reviews;
      if (sort === 'benefit') {
        return offerView(second, filters.stores).benefit - offerView(first, filters.stores).benefit;
      }
      const score = (product) => product.rating * Math.log10(product.reviews + 10) + (product.hit ? 0.8 : 0);
      return score(second) - score(first);
    });
  }

  function activeFilterCount(query) {
    let count = query ? 1 : 0;
    if (ui.filters.min != null || ui.filters.max != null) count += 1;
    if (ui.filters.stores.size < STORES.length) count += 1;
    return count;
  }

  function renderFilters(category) {
    const selected = ui.filters.stores;
    const categoryItems = [
      '<a class="filter-cat' + (!category ? ' is-active' : '') + '" href="#/catalog">' + icon('sparkles') + '<span>Все товары</span><em>' + PRODUCTS.length + '</em></a>'
    ];
    [...GROUPS, ...CATEGORIES].forEach((item) => {
      categoryItems.push(
        '<a class="filter-cat' + (item.kind === 'group' ? ' filter-cat--group' : '') + (category && category.slug === item.slug ? ' is-active' : '') + '" href="#/category/' + item.slug + '">' +
          icon(item.icon) + '<span>' + escapeHtml(item.name) + '</span><em>' + categoryCount(item.slug) + '</em>' +
        '</a>'
      );
    });
    const storeItems = STORES.map((store) => (
      '<label class="filter-store">' +
        '<input type="checkbox" data-filter-store="' + store.id + '"' + (selected.has(store.id) ? ' checked' : '') + '>' +
        '<span class="filter-store__check">' + icon('check') + '</span>' +
        '<span class="filter-store__name">' + escapeHtml(store.name) + (store.real ? '' : ' <em class="tag tag--demo">демо</em>') + '</span>' +
        storeMark(store, 'xs') +
      '</label>'
    )).join('');

    return '<aside class="filters' + (filtersOpen ? ' is-open' : '') + '" id="filtersPanel" aria-label="Фильтры каталога">' +
      '<div class="filters__mobile-head"><strong>Фильтры</strong><button type="button" class="icon-btn" data-action="close-filters" aria-label="Закрыть фильтры">' + icon('x') + '</button></div>' +
      '<div class="filters__top"><div><span class="eyebrow">Подбор</span><h2>Фильтры</h2></div><button type="button" class="filters__reset" data-action="reset-filters">Сбросить</button></div>' +
      '<div class="filters__group"><h3>Категории</h3><div class="filters__cat-list">' + categoryItems.join('') + '</div></div>' +
      '<div class="filters__group"><h3>Магазины для сравнения</h3>' + storeItems +
        '<p class="filters__hint">DNS, Ситилинк и Divan.ru — реальные цены из каталогов. Остальные магазины и маркетплейсы — демо-предложения.</p>' +
      '</div>' +
      '<div class="filters__group"><h3>Цена, ₽</h3>' +
        '<div class="price-inputs">' +
          '<label>от<input id="filterMin" type="number" inputmode="numeric" min="0" step="100" placeholder="0" value="' + (ui.filters.min != null ? ui.filters.min : '') + '"></label>' +
          '<label>до<input id="filterMax" type="number" inputmode="numeric" min="0" step="100" placeholder="∞" value="' + (ui.filters.max != null ? ui.filters.max : '') + '"></label>' +
        '</div>' +
        '<p class="filters__hint">В диапазон попадает лучшая цена товара среди выбранных магазинов.</p>' +
      '</div>' +
      '<button type="button" class="btn btn--dark btn--block filters__apply" data-action="apply-filters">Применить фильтры</button>' +
    '</aside>';
  }

  function renderCatalogToolbar(count, category, query) {
    const countActive = activeFilterCount(query);
    const resultText = query
      ? '<strong>' + countLabel(count, 'товар', 'товара', 'товаров') + '</strong> по запросу <em>«' + escapeHtml(query) + '»</em>'
      : '<strong>' + countLabel(count, 'товар', 'товара', 'товаров') + '</strong> ' + (category ? 'в категории' : 'в каталоге');

    const selectOptions = SORT_OPTIONS.map((option) =>
      '<option value="' + option.value + '"' + (ui.filters.sort === option.value ? ' selected' : '') + '>' + option.label + '</option>'
    ).join('');

    return '<div class="catalog-toolbar">' +
      '<p class="catalog-result">' + resultText + '</p>' +
      '<div class="catalog-controls">' +
        '<button type="button" class="btn btn--outline btn--sm filter-open" data-action="open-filters">' + icon('filter') + 'Фильтры' + (countActive ? '<span class="filter-open__count">' + countActive + '</span>' : '') + '</button>' +
        '<label class="sort-control">' + icon('sort') + '<select id="sortSelect" aria-label="Сортировка товаров">' + selectOptions + '</select></label>' +
      '</div>' +
    '</div>';
  }

  function activeChipsMarkup(query) {
    const chips = [];
    if (query) {
      chips.push('<span class="active-chip">Поиск: «' + escapeHtml(query) + '»<button type="button" data-action="clear-query" aria-label="Убрать поиск">' + icon('x') + '</button></span>');
    }
    if (ui.filters.min != null || ui.filters.max != null) {
      const min = ui.filters.min != null ? formatPrice(ui.filters.min) : '0 ₽';
      const max = ui.filters.max != null ? formatPrice(ui.filters.max) : '∞';
      chips.push('<span class="active-chip">Цена: ' + min + ' — ' + max + '<button type="button" data-action="clear-price" aria-label="Убрать фильтр по цене">' + icon('x') + '</button></span>');
    }
    if (ui.filters.stores.size < STORES.length) {
      chips.push('<span class="active-chip">Магазины: ' + ui.filters.stores.size + ' из ' + STORES.length + '<button type="button" data-action="clear-stores" aria-label="Вернуть все магазины">' + icon('x') + '</button></span>');
    }
    return chips.length ? '<div class="catalog-active">' + chips.join('') + '</div>' : '';
  }

  function pageHeadMarkup(category, query) {
    const isSearch = !category && query;
    const title = isSearch ? 'Результаты поиска' : (category ? category.name : 'Все товары');
    const subtitle = isSearch
      ? 'Нашли всё, что подходит под запрос «' + escapeHtml(query) + '».'
      : (category
        ? category.description + (category.kind === 'group' ? '. Цены DNS — реальные, остальных магазинов — демо' : '. Цены и характеристики — из каталога DNS') + ' на ' + DNS_DATE + '.'
        : 'Весь каталог: техника, мебель и продукты — ' + PRODUCTS.length + ' товаров, ' + STORES.length + ' магазинов, цены на ' + DNS_DATE + '.');
    const tint = category ? category.tint : 'var(--lime-soft)';
    const iconName = isSearch ? 'search' : (category ? category.icon : 'sparkles');
    const crumbs = category
      ? [{ label: 'Главная', href: '#/' }, { label: 'Каталог', href: '#/catalog' }, { label: category.name }]
      : (isSearch
        ? [{ label: 'Главная', href: '#/' }, { label: 'Каталог', href: '#/catalog' }, { label: 'Поиск' }]
        : [{ label: 'Главная', href: '#/' }, { label: 'Каталог' }]);

    return '<section class="page-head"><div class="container">' +
      breadcrumbs(crumbs) +
      '<div class="page-head__title">' +
        '<span class="page-head__icon" style="--tint:' + tint + '">' + icon(iconName) + '</span>' +
        '<div><h1>' + escapeHtml(title) + '</h1><p class="page-head__sub">' + subtitle + '</p>' +
          (category && category.dnsUrl
            ? '<p class="page-head__source">' + icon('arrow-up-right', 'icon--sm') + '<span>Раздел DNS: <a href="' + category.dnsUrl + '" target="_blank" rel="noopener">' + escapeHtml(category.dnsParent) + ' → ' + escapeHtml(category.name) + '</a></span></p>'
            : '') +
        '</div>' +
      '</div>' +
    '</div></section>';
  }

  function groupSubcats(group) {
    if (group.slug === 'mebel') return FURNITURE_CATEGORIES;
    if (group.slug === 'eda') return FOOD_CATEGORIES;
    if (group.slug === 'kafe') return DINING_CATEGORIES;
    if (group.slug === 'tehnika') return CATEGORIES.map((category) => ({ slug: category.slug, name: category.name })).concat(TECH_CATEGORIES);
    return [];
  }

  function productSubkey(product, groupSlug) {
    if (groupSlug === 'tehnika') return product.subcategory || product.category;
    return product.subcategory || '';
  }

  function groupChipsMarkup(group) {
    const defs = groupSubcats(group);
    if (!defs.length) return '';
    const counts = {};
    let total = 0;
    PRODUCTS.forEach((product) => {
      if (productGroup(product) !== group.slug) return;
      total += 1;
      const key = productSubkey(product, group.slug);
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    const active = subFilters[group.slug] || '';
    const chips = ['<button type="button" class="catalog-subcat' + (!active ? ' is-active' : '') + '" data-action="sub-filter" data-group="' + group.slug + '" data-sub="">Все товары <em>' + formatNumber(total) + '</em></button>'];
    defs.forEach((def) => {
      if (!counts[def.slug]) return;
      chips.push('<button type="button" class="catalog-subcat' + (active === def.slug ? ' is-active' : '') + '" data-action="sub-filter" data-group="' + group.slug + '" data-sub="' + def.slug + '">' + escapeHtml(def.name) + ' <em>' + formatNumber(counts[def.slug]) + '</em></button>');
    });
    return '<div class="subcat-chips" role="tablist" aria-label="Категории раздела">' + chips.join('') + '</div>';
  }

  function renderGroupPage(group) {
    const head = pageHeadMarkup(group, '');
    const sections = group.sections.map((section) => {
      const store = STORE_MAP[section.storeId];
      if (!store) return '';
      if (section.kind === 'dns') {
        const cats = CATEGORIES.map((category) => {
          const count = categoryCount(category.slug);
          return '<a class="category-card" href="#/category/' + category.slug + '" style="--tint:' + category.tint + '">' +
            '<span class="category-card__icon">' + icon(category.icon) + '</span>' +
            '<span><span class="category-card__name">' + escapeHtml(category.name) + '</span>' +
            '<span class="category-card__meta"><span>' + countLabel(count, 'товар', 'товара', 'товаров') + '</span><span class="category-card__arrow">' + icon('chevron-right') + '</span></span></span>' +
          '</a>';
        }).join('');
        return '<section class="group-section">' +
          '<div class="group-section__head">' +
            '<div class="group-section__title">' + storeMark(store, 'sm') + '<div><h2>' + escapeHtml(store.name) + '</h2><p>' + escapeHtml(section.note || '') + '</p></div></div>' +
            '<a class="section-link" href="#/full">Весь каталог DNS (' + formatNumber(ui.catalogTotal) + ') ' + icon('arrow-right', 'icon--sm') + '</a>' +
          '</div>' +
          '<div class="category-grid">' + cats + '</div>' +
        '</section>';
      }
      const storeIds = new Set([store.id]);
      const activeSub = subFilters[group.slug] || '';
      const sharedGroup = group.slug === 'eda' || group.slug === 'kafe';
      const products = PRODUCTS.filter((product) => product.category === group.slug
        && (sharedGroup ? (product.offers || []).some((offer) => offer.storeId === store.id) : product.storeId === store.id)
        && (!activeSub || productSubkey(product, group.slug) === activeSub));
      if (!products.length) return '';
      const key = group.slug + ':' + store.id;
      const limit = groupLimits[key] || GROUP_PAGE;
      const shown = products.slice(0, limit);
      const moreBtn = products.length > shown.length
        ? '<div class="dns-more-wrap"><button type="button" class="btn btn--outline" data-action="group-more" data-group-key="' + key + '">Показать ещё ' + Math.min(GROUP_PAGE, products.length - shown.length) + ' из ' + formatNumber(products.length) + '</button></div>'
        : '';
      return '<section class="group-section">' +
        '<div class="group-section__head">' +
          '<div class="group-section__title">' + storeMark(store, 'sm') + '<div><h2>' + escapeHtml(store.name) + (store.real ? ' <em class="tag tag--real">реальные цены</em>' : (store.deliveryOnly ? ' <em class="tag tag--demo">только доставка</em>' : ' <em class="tag tag--demo">демо</em>')) + '</h2><p>' + countLabel(products.length, 'товар', 'товара', 'товаров') + ' · ' + escapeHtml(store.delivery) + '</p></div></div>' +
        '</div>' +
        '<div class="product-grid product-grid--catalog">' + shown.map((product) => productCard(product, storeIds)).join('') + '</div>' + moreBtn +
      '</section>';
    }).join('');
    view.innerHTML = head + '<section class="catalog-section"><div class="container group-sections">' + groupChipsMarkup(group) + sections + '</div></section>';
  }

  function renderCatalogGrouped(products) {
    const score = (product) => product.rating * Math.log10(product.reviews + 10);
    return GROUPS.map((group) => {
      let groupProducts = products.filter((product) => productGroup(product) === group.slug);
      const activeSub = subFilters[group.slug] || '';
      if (activeSub) {
        groupProducts = groupProducts.filter((product) => productSubkey(product, group.slug) === activeSub);
      }
      if (!groupProducts.length) return '';
      const sorted = groupProducts.slice().sort((a, b) => score(b) - score(a));
      const sections = group.sections.map((section) => {
        const store = STORE_MAP[section.storeId];
        if (!store) return '';
        const sharedGroup = group.slug === 'eda' || group.slug === 'kafe';
        const sectionProducts = sorted.filter((product) => (store.id === 'dns'
          ? Boolean(GROUP_OF_CATEGORY[product.category])
          : (sharedGroup ? (product.offers || []).some((offer) => offer.storeId === store.id) : product.storeId === store.id)));
        if (!sectionProducts.length) return '';
        const key = 'catalog:' + group.slug + ':' + store.id;
        const limit = catalogSectionLimits[key] || GROUP_PAGE;
        const shownSection = sectionProducts.slice(0, limit);
        const more = sectionProducts.length > shownSection.length
          ? '<div class="dns-more-wrap"><button type="button" class="btn btn--outline" data-action="catalog-section-more" data-key="' + key + '">Показать ещё ' + Math.min(GROUP_PAGE, sectionProducts.length - shownSection.length) + ' из ' + formatNumber(sectionProducts.length) + '</button></div>'
          : '';
        const subcats = section.kind === 'dns'
          ? '<div class="catalog-subcats">' + CATEGORIES.map((category) => '<a class="catalog-subcat" href="#/category/' + category.slug + '"><span>' + escapeHtml(category.name) + '</span><em>' + categoryCount(category.slug) + '</em></a>').join('') + '</div>'
          : '';
        const tag = store.real ? ' <em class="tag tag--real">реальные цены</em>' : (section.kind === 'dns' ? '' : (store.deliveryOnly ? ' <em class="tag tag--demo">только доставка</em>' : ' <em class="tag tag--demo">демо</em>'));
        return '<section class="group-section catalog-store">' +
          '<div class="group-section__head">' +
            '<div class="group-section__title">' + storeMark(store, 'sm') + '<div><h3>' + escapeHtml(store.name) + tag + '</h3><p>' + countLabel(sectionProducts.length, 'товар', 'товара', 'товаров') + ' · ' + escapeHtml(store.delivery) + '</p></div></div>' +
          '</div>' + subcats +
          '<div class="product-grid product-grid--catalog">' + shownSection.map((product) => productCard(product, new Set([store.id]))).join('') + '</div>' + more +
        '</section>';
      }).join('');
      return '<section class="catalog-group">' +
        '<div class="catalog-group__head">' +
          '<span class="page-head__icon catalog-group__icon" style="--tint:' + group.tint + '">' + icon(group.icon) + '</span>' +
          '<div><h2>' + escapeHtml(group.name) + '</h2><p>' + countLabel(sorted.length, 'товар', 'товара', 'товаров') + ' · ' + group.sections.length + ' ' + plural(group.sections.length, ['магазин', 'магазина', 'магазинов']) + '</p></div>' +
          '<a class="section-link" href="#/category/' + group.slug + '">Открыть раздел ' + icon('arrow-right', 'icon--sm') + '</a>' +
        '</div>' + groupChipsMarkup(group) + sections +
      '</section>';
    }).join('');
  }

  function renderCatalogPage(route) {
    const category = route.name === 'category' ? CATEGORY_MAP[route.slug] : null;
    if (route.name === 'category' && !category) {
      renderNotFound();
      return;
    }
    const query = ui.filters.q;
    const products = getCatalogProducts(category);
    const head = pageHeadMarkup(category, query);
    const flatFilters = ui.filters.min != null || ui.filters.max != null || ui.filters.stores.size !== STORES.length || ui.filters.sort !== 'popular';
    const grouped = route.name === 'catalog' && !query && !flatFilters;
    const shown = products.slice(0, ui.catalogLimit);
    const moreBtn = products.length > shown.length
      ? '<div class="dns-more-wrap"><button type="button" class="btn btn--outline" data-action="catalog-more">Показать ещё ' + Math.min(CATALOG_PAGE, products.length - shown.length) + ' из ' + formatNumber(products.length) + '</button></div>'
      : '';
    const grid = grouped
      ? renderCatalogGrouped(products)
      : (products.length
        ? '<div class="product-grid product-grid--catalog">' + shown.map((product) => productCard(product, ui.filters.stores)).join('') + '</div>' + moreBtn
        : emptyCatalogMarkup(query));

    view.innerHTML = head +
      '<section class="catalog-section"><div class="container catalog-layout">' +
        renderFilters(category) +
        '<div class="catalog-main">' +
          renderCatalogToolbar(products.length, category, query) +
          activeChipsMarkup(query) +
          grid +
        '</div>' +
      '</div></section>';
  }

  function renderCatalog() {
    if (ui.route.name !== 'catalog' && ui.route.name !== 'category') return;
    ui.catalogLimit = CATALOG_PAGE;
    renderCatalogPage(ui.route);
  }

  function parsePriceInput(value) {
    const cleaned = String(value == null ? '' : value).replace(/\s/g, '').replace(',', '.');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
  }

  function applyFiltersFromPanel() {
    const minInput = $('#filterMin');
    const maxInput = $('#filterMax');
    const min = minInput ? parsePriceInput(minInput.value) : null;
    const max = maxInput ? parsePriceInput(maxInput.value) : null;
    if (min != null && max != null && min > max) {
      showToast('Минимальная цена не может быть больше максимальной.', 'error');
      return;
    }
    ui.filters.min = min;
    ui.filters.max = max;
    closeFilters(false);
    renderCatalog();
  }

  function resetFilters() {
    const route = ui.route;
    closeFilters(false);
    if (searchInput) searchInput.value = '';
    updateSearchClear();
    const hash = route.name === 'category' ? '#/category/' + route.slug : (route.name === 'catalog' ? '#/catalog' : '#/');
    navigate(hash);
  }

  function clearQuery() {
    const route = ui.route;
    if (route.q) {
      const hash = route.name === 'category' ? '#/category/' + route.slug : '#/catalog';
      navigate(hash);
      return;
    }
    ui.filters.q = '';
    if (searchInput) searchInput.value = '';
    updateSearchClear();
    renderCatalog();
  }

  /* ------------------------------------------------------------------ */
  /* Карточка товара: сравнение цен                                      */
  /* ------------------------------------------------------------------ */

  function offerRowsMarkup(product, offers) {
    const bestPrice = offers[0].price;
    return offers.map((offer, index) => {
      const store = STORE_MAP[offer.storeId];
      const inCart = Boolean(findLine(product.id, offer.storeId));
      const delta = offer.price - bestPrice;
      let priceNote = '+ ' + formatPrice(delta) + ' к лучшей';
      if (index === 0) priceNote = 'лучшая цена';
      if (delta === 0 && index > 0) priceNote = 'цена как лучшая';
      const tag = offer.real
        ? '<em class="tag tag--real">реальная цена</em>'
        : '<em class="tag tag--demo">демо</em>';
      const sourceLink = offer.url
        ? '<a class="btn btn--outline btn--icon offer-row__add offer-row__source" href="' + escapeHtml(offer.url) + '" target="_blank" rel="noopener" aria-label="Открыть ' + escapeHtml(product.title) + ' на DNS" title="Открыть товар на DNS">' + icon('arrow-up-right') + '</a>'
        : '';
      return '<div class="offer-row' + (index === 0 ? ' is-best' : '') + (offer.real ? ' is-real' : '') + '">' +
        storeMark(store) +
        '<div class="offer-row__info"><strong>' + escapeHtml(store.name) + ' ' + tag + '</strong><span>' + escapeHtml(offer.delivery) + '</span></div>' +
        '<div class="offer-row__price"><strong>' + formatPrice(offer.price) + '</strong><span>' + priceNote + '</span></div>' +
        sourceLink +
        '<button type="button" class="btn btn--icon offer-row__add ' + (index === 0 ? 'btn--primary' : 'btn--outline') + (inCart ? ' is-added' : '') + '" data-action="add-to-cart" data-product-id="' + product.id + '" data-store-id="' + offer.storeId + '" data-open-cart="true" aria-label="' + (inCart ? 'Добавить ещё одну единицу' : 'Добавить в корзину') + ': ' + escapeHtml(store.name) + ', ' + formatPrice(offer.price) + '" title="' + (inCart ? 'Уже в корзине — добавить ещё' : 'В корзину') + '">' + icon(inCart ? 'check' : 'plus') + '</button>' +
      '</div>';
    }).join('');
  }

  function renderProductModal() {
    const product = PRODUCT_MAP[currentModal.productId];
    if (!product) {
      closeModal(false);
      return '';
    }
    const category = CATEGORY_MAP[product.category];
    const viewData = offerView(product);
    const fitClass = product.imageFit === 'contain' ? 'is-contain' : '';
    const badges = [];
    if (product.hit) badges.push('<span class="pill pill--hit">Хит</span>');
    if (viewData.benefitPercent > 0) badges.push('<span class="pill pill--sale">−' + viewData.benefitPercent + '%</span>');
    const specTable = product.specPairs && product.specPairs.length
      ? '<dl class="spec-table">' + product.specPairs.map((pair) => '<div class="spec-table__row"><dt>' + escapeHtml(pair[0]) + '</dt><dd>' + escapeHtml(pair[1]) + '</dd></div>').join('') + '</dl>'
      : '<div class="spec-list">' + (product.specs || []).map((spec) => '<span class="spec-chip">' + escapeHtml(spec) + '</span>').join('') + '</div>';
    const multipleOffers = viewData.offers.length > 1;
    const offerBlock = viewData.best
      ? '<div class="best-offer">' +
          '<div>' +
            '<div class="best-offer__label">' + icon('sparkles') + (multipleOffers ? 'Лучшая цена · ' : 'Цена магазина · ') + escapeHtml(viewData.bestStore.name) + '</div>' +
            '<div class="best-offer__price">' + formatPrice(viewData.best.price) + '</div>' +
            '<div class="best-offer__store">' + storeMark(viewData.bestStore, 'xs') + escapeHtml(viewData.bestStore.name) + ' · ' + escapeHtml(viewData.best.delivery) + '</div>' +
          '</div>' +
          (multipleOffers
            ? '<div class="best-offer__saving">' + (viewData.benefit > 0 ? 'до ' + formatPrice(viewData.benefit) : 'лучшая цена') + '<span>' + (viewData.benefit > 0 ? 'экономия к самому дорогому' : 'среди магазинов') + '</span></div>'
            : '<div class="best-offer__saving">в наличии<span>у магазина</span></div>') +
        '</div>' +
        (multipleOffers
          ? '<div class="offer-list__head"><h3>Сравнение магазинов</h3><span>' + (viewData.offers.some((offer) => offer.real) ? 'DNS — реальная цена, остальные — демо' : 'Цены магазинов — демо-данные') + '</span></div>' +
            '<div class="offer-list">' + offerRowsMarkup(product, viewData.offers) + '</div>'
          : '')
      : '<div class="best-offer best-offer--noprice">' +
          '<div>' +
            '<div class="best-offer__label">' + icon('info') + 'Цена не указана</div>' +
            '<div class="best-offer__store">DNS не показал цену в каталоге — уточните её и наличие в карточке товара</div>' +
          '</div>' +
          '<a class="btn btn--primary" href="' + escapeHtml(product.dnsUrl) + '" target="_blank" rel="noopener">Открыть на DNS ' + icon('arrow-up-right') + '</a>' +
        '</div>';
    const offerStoreIds = new Set(viewData.offers.map((offer) => offer.storeId));
    const pickupList = buildPickupViews([product]).filter((entry) => offerStoreIds.has(entry.point.storeId));
    const pickupInStock = pickupList.filter((entry) => entry.availableCount > 0);
    const pickupSection = pickupInStock.length
      ? '<div class="pickup-note">' +
          '<div class="pickup-note__head"><h3>Забрать в пункте выдачи</h3><span>В наличии: ' + countLabel(pickupInStock.length, 'пункт', 'пункта', 'пунктов') + ' из ' + pickupList.length + '</span></div>' +
          '<div class="pickup pickup--compact">' +
            '<div class="pickup__map pickup__map--compact" id="productPickupMap"></div>' +
            '<div class="pickup__list pickup__list--compact">' + pickupListMarkup(pickupInStock.slice(0, 4), { compact: true }) + '</div>' +
          '</div>' +
          '<p class="pickup-note__hint">' + icon('info') + 'Пункт самовывоза можно выбрать при оформлении заказа — доставка в него бесплатная.</p>' +
        '</div>'
      : '';

    const body =
      '<div class="product-modal">' +
        '<div class="product-modal__media" style="--tint:' + category.tint + '">' +
          '<div class="product-modal__badges">' + badges.join('') + '</div>' +
          '<div class="product-modal__img-wrap"><img src="' + escapeHtml(product.image) + '" alt="' + escapeHtml(product.title) + '"' + fallbackAttr(product) + ' class="' + fitClass + '"></div>' +
        '</div>' +
        '<div class="product-modal__content">' +
          '<div class="eyebrow eyebrow--muted">' + escapeHtml(category.name) + '</div>' +
          '<h2 id="productModalTitle">' + escapeHtml(product.title) + '</h2>' +
          '<p class="product-modal__subtitle">' + escapeHtml(product.subtitle) + '</p>' +
          ratingMarkup(product, 'product-modal__rating') +
          (product.dnsUrl
            ? '<p class="product-modal__source">' + icon('check') + '<span>Данные DNS на ' + DNS_DATE + ' · <a href="' + escapeHtml(product.dnsUrl) + '" target="_blank" rel="noopener">открыть товар на DNS ' + icon('arrow-up-right') + '</a></span></p>'
            : '<p class="product-modal__source">' + icon('check') + '<span>' + (product.source === 'real' ? 'Данные магазина на ' + REAL_DATE : 'Демо-данные') + ' · ' + escapeHtml(product.subtitle) + (product.storeUrl ? ' · <a href="' + escapeHtml(product.storeUrl) + '" target="_blank" rel="noopener">' + (product.source === 'real' ? 'открыть товар на сайте магазина' : 'найти товар на сайте магазина') + ' ' + icon('arrow-up-right') + '</a>' : '') + '</span></p>') +
          specTable +
          '<p class="product-modal__description">' + escapeHtml(product.description) + '</p>' +
          offerBlock +
          pickupSection +
          (product.source === 'dns'
            ? '<p class="modal__note">' + icon('info') + 'Цена и характеристики DNS спарсены с dns-shop.ru ' + DNS_DATE + '. Предложения остальных магазинов — демонстрационные, для сравнения. Фото товаров — из каталога DNS.</p>'
            : product.source === 'real'
              ? '<p class="modal__note">' + icon('info') + 'Цена, характеристики, рейтинг, отзывы и фото — из каталога магазина на ' + REAL_DATE + '. Доставка, наличие и оплата — демонстрационные данные.</p>'
              : '<p class="modal__note">' + icon('info') + 'Название, цены, рейтинг, отзывы, характеристики и наличие — демонстрационные данные для примера сравнения магазинов. Цены DNS — из каталога dns-shop.ru на ' + DNS_DATE + '.</p>') +
        '</div>' +
      '</div>';

    return modalLayer({
      className: 'modal--product',
      titleId: 'productModalTitle',
      body
    });
  }

  /* ------------------------------------------------------------------ */
  /* Авторизация                                                         */
  /* ------------------------------------------------------------------ */

  function authFormError(id, message) {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message;
    element.hidden = false;
  }

  function setButtonBusy(button, busy, busyLabel) {
    if (!button) return;
    if (busy) {
      button.dataset.idleLabel = button.textContent;
      button.disabled = true;
      button.textContent = busyLabel || 'Подождите…';
    } else {
      button.disabled = false;
      if (button.dataset.idleLabel) button.textContent = button.dataset.idleLabel;
    }
  }

  function renderAuthModal() {
    const tab = currentModal.tab === 'register' ? 'register' : 'login';
    const isLogin = tab === 'login';
    const loginForm =
      '<form class="auth-form" id="loginForm" novalidate>' +
        '<label class="field"><span class="field__label">Email</span><input type="email" name="email" id="loginEmail" placeholder="you@example.com" autocomplete="email" data-autofocus required></label>' +
        '<label class="field"><span class="field__label">Пароль</span><input type="password" name="password" id="loginPassword" placeholder="Введите пароль" autocomplete="current-password" required></label>' +
        '<div class="form-error" id="loginError" role="alert" hidden></div>' +
        '<button class="btn btn--primary btn--lg btn--block" type="submit">Войти</button>' +
      '</form>';

    const registerForm =
      '<form class="auth-form" id="registerForm" novalidate>' +
        '<label class="field"><span class="field__label">Как вас зовут</span><input type="text" name="name" id="registerName" placeholder="Имя и фамилия" autocomplete="name" data-autofocus required></label>' +
        '<label class="field"><span class="field__label">Email</span><input type="email" name="email" id="registerEmail" placeholder="you@example.com" autocomplete="email" required></label>' +
        '<label class="field"><span class="field__label">Пароль</span><input type="password" name="password" id="registerPassword" placeholder="Минимум 6 символов" autocomplete="new-password" minlength="6" required></label>' +
        '<label class="checkbox-line"><input type="checkbox" name="agreement" id="registerAgreement"><span class="checkbox-line__check">' + icon('check') + '</span><span>Я понимаю, что это демо, и согласен с условиями тестового сервиса.</span></label>' +
        '<div class="form-error" id="registerError" role="alert" hidden></div>' +
        '<button class="btn btn--primary btn--lg btn--block" type="submit">Создать аккаунт</button>' +
      '</form>';

    const demoBox =
      '<div class="auth__demo">' +
        '<span class="auth__demo-icon">' + icon('sparkles') + '</span>' +
        '<div class="auth__demo-text"><strong>Демо-доступ</strong><span>demo@tsenomer.ru · пароль demo1234</span></div>' +
        '<button type="button" class="btn btn--dark" data-action="demo-login">Войти</button>' +
      '</div>';

    const content =
      '<div class="auth">' +
        '<div class="auth__brand"><span class="logo__mark">₽</span><span>ценомер<span class="logo__dot">.</span></span></div>' +
        '<h2 id="authTitle">' + (isLogin ? 'С возвращением' : 'Создайте аккаунт') + '</h2>' +
        '<p class="auth__lead">' + (isLogin ? 'Войдите, чтобы оформлять заказы и видеть их историю.' : 'Аккаунт создаётся за минуту. Данные останутся только в этом браузере.') + '</p>' +
        '<div class="auth__tabs" role="tablist" aria-label="Вход или регистрация">' +
          '<button type="button" role="tab" aria-selected="' + isLogin + '" class="auth__tab' + (isLogin ? ' is-active' : '') + '" data-action="auth-tab" data-tab="login">Вход</button>' +
          '<button type="button" role="tab" aria-selected="' + (!isLogin) + '" class="auth__tab' + (!isLogin ? ' is-active' : '') + '" data-action="auth-tab" data-tab="register">Регистрация</button>' +
        '</div>' +
        (isLogin ? loginForm : registerForm) +
        (isLogin ? demoBox : '') +
        '<p class="auth__fine">Пароли хешируются и хранятся только в вашем браузере. Это демо — не используйте реальные пароли.</p>' +
      '</div>';

    return modalLayer({
      className: 'modal--auth',
      titleId: 'authTitle',
      body: content
    });
  }

  function openAuth(tab, intent) {
    pendingCheckout = intent === 'checkout';
    openModal({ type: 'auth', tab: tab || 'login', intent: intent || null });
  }

  async function performLogin(email, password) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = db.users.find((item) => item.email === normalizedEmail);
    if (!user) {
      return { ok: false, message: 'Аккаунт с такой почтой не найден. Зарегистрируйтесь или используйте демо-доступ.' };
    }
    const candidateHash = await hashPassword(password, user.salt);
    if (candidateHash !== user.passwordHash) {
      return { ok: false, message: 'Неверный пароль. Проверьте раскладку и попробуйте ещё раз.' };
    }
    finishAuth(user);
    return { ok: true };
  }

  function finishAuth(user, greeting) {
    mergeGuestCart(user.email);
    const intent = currentModal && currentModal.type === 'auth' ? currentModal.intent : null;
    db.sessionEmail = user.email;
    saveDb();
    updateHeader();
    renderCart();

    if (pendingCheckout) {
      pendingCheckout = false;
      closeModal(false);
      openCheckoutModal();
      return;
    }

    if (intent === 'account' || ui.route.name === 'account') {
      closeModal(false);
      if (ui.route.name === 'account') {
        renderAccountPage();
      } else {
        navigate('#/account');
      }
      showToast(greeting || 'Вы вошли как ' + firstName(user.name));
      return;
    }

    closeModal(false);
    showToast(greeting || 'Вы вошли как ' + firstName(user.name));
  }

  async function performRegister(name, email, password) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (db.users.some((item) => item.email === normalizedEmail)) {
      return { ok: false, message: 'Аккаунт с такой почтой уже существует. Попробуйте войти.' };
    }
    const salt = randomSalt();
    const user = {
      id: 'user-' + Date.now().toString(36),
      name: String(name || '').trim(),
      email: normalizedEmail,
      phone: '',
      address: '',
      salt,
      passwordHash: await hashPassword(password, salt),
      isDemo: false,
      createdAt: new Date().toISOString(),
      orders: []
    };
    db.users.push(user);
    finishAuth(user, 'Аккаунт создан. Добро пожаловать, ' + firstName(user.name) + '!');
    return { ok: true };
  }

  function logout() {
    db.sessionEmail = null;
    saveDb();
    accountTab = 'orders';
    closeModal(false);
    closeCart(false);
    updateHeader();
    renderCart();
    if (ui.route.name === 'account') {
      navigate('#/');
    }
    showToast('Вы вышли из аккаунта');
  }

  /* ------------------------------------------------------------------ */
  /* Корзина: разметка                                                   */
  /* ------------------------------------------------------------------ */

  function renderCart() {
    if (!cartContent) return;
    const totals = cartTotals();
    if (!totals.details.length) {
      cartContent.innerHTML =
        '<div class="cart">' +
          '<div class="cart__head">' +
            '<div><span class="eyebrow">Ваша покупка</span><h2>Корзина</h2></div>' +
            '<button type="button" class="icon-btn cart__close" data-action="close-cart" aria-label="Закрыть корзину">' + icon('x') + '</button>' +
          '</div>' +
          '<div class="cart__empty">' +
            '<span class="cart__empty-icon">' + icon('package') + '</span>' +
            '<h3>Пока пусто</h3>' +
            '<p>Добавьте товар из каталога — покажем, где он дешевле, и посчитаем итог.</p>' +
            '<button type="button" class="btn btn--primary btn--lg" data-action="go-catalog">Перейти в каталог ' + icon('arrow-right') + '</button>' +
          '</div>' +
        '</div>';
      return;
    }

    const items = totals.details.map((item) => {
      const fitClass = item.product.imageFit === 'contain' ? 'is-contain' : '';
      return '<div class="cart-item">' +
        '<div class="cart-item__thumb"><img src="' + escapeHtml(item.product.image) + '" alt="' + escapeHtml(item.product.title) + '"' + fallbackAttr(item.product) + ' class="' + fitClass + '"></div>' +
        '<div class="cart-item__info">' +
          '<div class="cart-item__top">' +
            '<h3 class="cart-item__title">' + escapeHtml(item.product.title) + '</h3>' +
            '<button type="button" class="cart-item__remove" data-action="cart-remove" data-product-id="' + item.product.id + '" data-store-id="' + item.store.id + '" aria-label="Удалить ' + escapeHtml(item.product.title) + ' из корзины">' + icon('trash') + '</button>' +
          '</div>' +
          '<div class="cart-item__store">' + storeMark(item.store, 'xs') + escapeHtml(item.store.name) + ' · ' + escapeHtml(item.offer.delivery) + '</div>' +
          '<div class="cart-item__bottom">' +
            '<div class="qty">' +
              '<button type="button" data-action="cart-dec" data-product-id="' + item.product.id + '" data-store-id="' + item.store.id + '" aria-label="Уменьшить количество">' + icon('minus') + '</button>' +
              '<span>' + item.line.qty + '</span>' +
              '<button type="button" data-action="cart-inc" data-product-id="' + item.product.id + '" data-store-id="' + item.store.id + '" aria-label="Увеличить количество">' + icon('plus') + '</button>' +
            '</div>' +
            '<div class="cart-item__price">' + formatPrice(item.total) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    cartContent.innerHTML =
      '<div class="cart">' +
        '<div class="cart__head">' +
          '<div><span class="eyebrow">Ваша покупка</span><h2>Корзина <span class="cart__head-count">' + totals.count + '</span></h2></div>' +
          '<button type="button" class="icon-btn cart__close" data-action="close-cart" aria-label="Закрыть корзину">' + icon('x') + '</button>' +
        '</div>' +
        '<div class="cart__items">' + items + '</div>' +
        '<div class="cart__summary">' +
          (totals.savings > 0 ? '<div class="cart__savings">' + icon('tag') + 'Выгода по сравнению с самой высокой ценой: <strong>' + formatPrice(totals.savings) + '</strong></div>' : '') +
          '<div class="cart__row"><span>Товары (' + totals.count + ')</span><strong>' + formatPrice(totals.subtotal) + '</strong></div>' +
          '<div class="cart__row"><span>Доставка</span><strong>' + (totals.delivery === 0 ? 'Бесплатно' : formatPrice(totals.delivery)) + '</strong></div>' +
          '<div class="cart__total"><span>Итого</span><strong>' + formatPrice(totals.subtotal + totals.delivery) + '</strong></div>' +
          '<button type="button" class="btn btn--primary btn--lg btn--block" data-action="checkout">Оформить заказ ' + icon('arrow-right') + '</button>' +
          '<p class="cart__note">' + icon('shield') + 'Оплата не списывается — это демо</p>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* Оформление заказа                                                   */
  /* ------------------------------------------------------------------ */

  function openCheckoutModal() {
    if (!currentUser()) {
      openAuth('login', 'checkout');
      return;
    }
    if (!cartTotals().details.length) {
      showToast('Корзина пуста — сначала добавьте товар.', 'error');
      return;
    }
    pickup = { delivery: 'courier', pointId: null, origin: null, views: [] };
    openModal({ type: 'checkout' });
  }

  function renderCheckoutModal() {
    const user = currentUser();
    const totals = cartTotals();
    if (!user || !totals.details.length) {
      closeModal(false);
      return '';
    }
    const items = totals.details.slice(0, 5).map((item) => {
      const fitClass = item.product.imageFit === 'contain' ? 'is-contain' : '';
      return '<div class="checkout-item">' +
        '<div class="checkout-item__thumb"><img src="' + escapeHtml(item.product.image) + '" alt=""' + fallbackAttr(item.product) + ' class="' + fitClass + '"></div>' +
        '<div class="checkout-item__info"><strong>' + escapeHtml(item.product.title) + '</strong><span>' + escapeHtml(item.store.name) + ' · ' + item.line.qty + ' шт.</span></div>' +
        '<span class="checkout-item__price">' + formatPrice(item.total) + '</span>' +
      '</div>';
    }).join('');
    if (totals.details.length > 5) {
      items += '<div class="checkout-total-row" style="padding-top:2px"><span>и ещё ' + (totals.details.length - 5) + ' ' + plural(totals.details.length - 5, ['позиция', 'позиции', 'позиций']) + '</span><span></span></div>';
    }

    const canPickup = totals.details.every((item) => !item.store.deliveryOnly);
    if (!canPickup) {
      pickup.views = [];
      pickup.delivery = 'courier';
    } else {
      const views = checkoutPickupViews();
      pickup.views = views;
      if (!pickup.pointId || !views.some((view) => view.point.id === pickup.pointId)) {
        const preferred = views.find((view) => view.availableCount === view.total) || views[0];
        pickup.pointId = preferred ? preferred.point.id : null;
      }
    }
    const pickupAvailable = canPickup && pickup.views.length > 0;
    if (!pickupAvailable) pickup.delivery = 'courier';
    const isPickup = pickup.delivery === 'pickup';
    const deliveryCost = isPickup ? 0 : totals.delivery;
    const grandTotal = totals.subtotal + deliveryCost;
    const pickupMarkup =
      '<div class="pickup" id="pickupBlock"' + (isPickup ? '' : ' hidden') + '>' +
        '<div class="pickup__head">' +
          '<div><strong>Пункты выдачи</strong><span id="pickupSummary"></span></div>' +
          '<button type="button" class="btn btn--outline btn--sm" data-action="pickup-geo">' + icon('map-pin') + 'Рядом со мной</button>' +
        '</div>' +
        '<div class="pickup__layout">' +
          '<div class="pickup__map" id="pickupMap"></div>' +
          '<div class="pickup__list" id="pickupList">' + pickupListMarkup(pickup.views, { interactive: true, selectedId: pickup.pointId }) + '</div>' +
        '</div>' +
        '<input type="hidden" name="pickupId" id="pickupId" value="' + escapeHtml(pickup.pointId || '') + '">' +
      '</div>';

    const courierMarkup =
      '<div class="pickup courier-map" id="courierBlock"' + (isPickup ? ' hidden' : '') + '>' +
        '<div class="pickup__head">' +
          '<div><strong>Карта зоны доставки</strong><span>Москва и ближнее Подмосковье · курьер 1–2 дня</span></div>' +
        '</div>' +
        '<div class="pickup__map pickup__map--courier" id="deliveryMap"></div>' +
        '<p class="pickup-note__hint">' + icon('info') + 'Курьер привезёт заказ по адресу из поля выше. Бесплатно от 5 000 ₽, иначе 399 ₽.</p>' +
      '</div>';

    const body =
      '<div class="checkout">' +
        '<div class="checkout__main">' +
          '<span class="eyebrow">Шаг 2 из 2</span>' +
          '<h2 id="checkoutTitle">Оформление заказа</h2>' +
          '<p class="checkout__lead">Куда доставить заказ и как вам удобно его получить? Данные можно изменить — они сохранятся в профиле.</p>' +
          '<form class="checkout-form" id="checkoutForm" novalidate>' +
            '<fieldset class="checkout-section">' +
              '<legend><span>1</span> Получатель</legend>' +
              '<div class="field-row">' +
                '<label class="field"><span class="field__label">Имя и фамилия</span><input type="text" name="name" id="checkoutName" value="' + escapeHtml(user.name) + '" autocomplete="name" data-autofocus required></label>' +
                '<label class="field"><span class="field__label">Телефон</span><input type="tel" name="phone" id="checkoutPhone" value="' + escapeHtml(user.phone) + '" placeholder="+7 900 000-00-00" autocomplete="tel" inputmode="tel" required></label>' +
              '</div>' +
            '</fieldset>' +
            '<fieldset class="checkout-section">' +
              '<legend><span>2</span> Доставка</legend>' +
              '<div class="radio-cards">' +
                '<label class="radio-card"><input type="radio" name="delivery" value="courier"' + (isPickup ? '' : ' checked') + '><span class="radio-card__dot"></span><span><strong>Курьером</strong><small>' + (canPickup ? '1–2 дня · бесплатно от 5 000 ₽' : 'Доставка на дом · бесплатно от 5 000 ₽') + '</small></span></label>' +
                '<label class="radio-card' + (pickupAvailable ? '' : ' is-disabled') + '"><input type="radio" name="delivery" value="pickup"' + (isPickup ? ' checked' : '') + (pickupAvailable ? '' : ' disabled') + '><span class="radio-card__dot"></span><span><strong>Самовывоз</strong><small>' + (pickupAvailable ? 'Сегодня · бесплатно · пункты на карте' : (canPickup ? 'Нет пунктов выдачи для магазинов заказа' : 'Недоступен: продукты и блюда — только доставка')) + '</small></span></label>' +
              '</div>' +
            '</fieldset>' +
            '<fieldset class="checkout-section">' +
              '<legend><span>3</span> Получение</legend>' +
              '<label class="field" id="addressField"' + (isPickup ? ' hidden' : '') + '><span class="field__label">Город и адрес доставки</span><input type="text" name="address" id="checkoutAddress" value="' + escapeHtml(user.address) + '" placeholder="Москва, ул. Примерная, 1" autocomplete="street-address"></label>' +
              courierMarkup +
              pickupMarkup +
            '</fieldset>' +
            '<fieldset class="checkout-section">' +
              '<legend><span>4</span> Оплата</legend>' +
              '<div class="radio-cards">' +
                '<label class="radio-card"><input type="radio" name="payment" value="card" checked><span class="radio-card__dot"></span><span><strong>Картой онлайн</strong><small>Демо-оплата, деньги не списываются</small></span></label>' +
                '<label class="radio-card"><input type="radio" name="payment" value="cash"><span class="radio-card__dot"></span><span><strong>При получении</strong><small>Наличными или картой курьеру</small></span></label>' +
              '</div>' +
            '</fieldset>' +
            '<div class="form-error" id="checkoutError" role="alert" hidden></div>' +
            '<button type="submit" class="btn btn--primary btn--lg btn--block">Подтвердить заказ · <span id="checkoutSubmitTotal">' + formatPrice(grandTotal) + '</span></button>' +
          '</form>' +
        '</div>' +
        '<aside class="checkout__summary" aria-label="Состав заказа">' +
          '<div class="checkout__summary-head"><h3>Ваш заказ</h3><span>' + totals.count + ' ' + plural(totals.count, ['товар', 'товара', 'товаров']) + '</span></div>' +
          '<div class="checkout-items">' + items + '</div>' +
          '<div class="checkout__totals">' +
            '<div class="checkout-total-row"><span>Товары</span><strong>' + formatPrice(totals.subtotal) + '</strong></div>' +
            '<div class="checkout-total-row"><span>Доставка</span><strong id="checkoutDeliveryCost">' + (isPickup ? 'Самовывоз · бесплатно' : (deliveryCost === 0 ? 'Бесплатно' : formatPrice(deliveryCost))) + '</strong></div>' +
            '<div class="checkout-total-row checkout-total-row--final"><span>Итого</span><strong id="checkoutTotal">' + formatPrice(grandTotal) + '</strong></div>' +
          '</div>' +
          '<p class="checkout__safe">' + icon('shield') + 'Демо-режим: заказ сохранится в вашем личном кабинете, но оплата не проводится и доставка не оформляется.</p>' +
        '</aside>' +
      '</div>';

    return modalLayer({
      className: 'modal--checkout',
      titleId: 'checkoutTitle',
      body
    });
  }

  function nextOrderNumber() {
    db.orderSeq = Math.max(Number(db.orderSeq) || 0, 0) + 1;
    return 'CM-' + new Date().getFullYear() + '-' + String(db.orderSeq).padStart(4, '0');
  }

  function submitCheckout(form) {
    const user = currentUser();
    if (!user) {
      openAuth('login', 'checkout');
      return;
    }
    const totals = cartTotals();
    if (!totals.details.length) {
      showToast('Корзина пуста — добавьте товар перед оформлением.', 'error');
      return;
    }
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    const address = String(data.get('address') || '').trim();
    const delivery = data.get('delivery') === 'pickup' ? 'pickup' : 'courier';
    const payment = data.get('payment') === 'cash' ? 'cash' : 'card';
    const point = delivery === 'pickup' ? PICKUP_POINTS.find((item) => item.id === String(data.get('pickupId') || '')) || null : null;
    const errorBox = document.getElementById('checkoutError');

    let error = '';
    if (name.length < 2) error = 'Укажите имя и фамилию получателя.';
    else if (phone.replace(/\D/g, '').length < 10) error = 'Укажите телефон в формате +7 900 000-00-00.';
    else if (delivery === 'courier' && address.length < 5) error = 'Укажите город и адрес доставки.';
    else if (delivery === 'pickup' && !point) error = 'Выберите пункт выдачи на карте или в списке.';
    if (error) {
      if (errorBox) {
        errorBox.textContent = error;
        errorBox.hidden = false;
      }
      return;
    }

    const deliveryCost = delivery === 'pickup' ? 0 : totals.delivery;
    const pickupInfo = point
      ? { id: point.id, name: point.name, address: point.address, metro: point.metro, hours: point.hours, storeName: STORE_MAP[point.storeId].name }
      : null;
    const order = {
      id: 'order-' + Date.now().toString(36),
      number: nextOrderNumber(),
      createdAt: new Date().toISOString(),
      status: 'Собираем заказ',
      statusType: 'active',
      items: totals.details.map((item) => makeOrderItem(item.product, item.offer, item.line.qty)),
      total: totals.subtotal + deliveryCost,
      delivery,
      deliveryLabel: pickupInfo ? 'Самовывоз · ' + pickupInfo.name : DELIVERY_LABELS.courier,
      pickup: pickupInfo,
      payment,
      paymentLabel: PAYMENT_LABELS[payment],
      customer: { name, phone, address: pickupInfo ? pickupInfo.address : address }
    };

    if (!Array.isArray(user.orders)) user.orders = [];
    user.orders.unshift(order);
    user.name = name;
    user.phone = phone;
    if (delivery === 'courier' && address) user.address = address;
    user.updatedAt = new Date().toISOString();
    db.carts[cartKey()] = [];
    saveDb();
    updateHeader();
    renderCart();
    closeModal(false);
    openModal({ type: 'success', order });
  }

  function renderSuccessModal() {
    const order = currentModal.order;
    if (!order) {
      closeModal(false);
      return '';
    }
    const body =
      '<div class="success">' +
        '<span class="success__icon">' + icon('check') + '</span>' +
        '<div class="eyebrow eyebrow--muted">Заказ оформлен</div>' +
        '<h2 id="successTitle">Спасибо! Заказ уже собираем</h2>' +
        '<p>Мы сохранили его в личном кабинете. Это демо, поэтому оплата не списывалась, а доставка не оформлялась.</p>' +
        '<div class="success__order"><span>Номер заказа</span><strong>' + escapeHtml(order.number) + '</strong></div>' +
        '<div class="success__order"><span>Сумма</span><strong>' + formatPrice(order.total) + '</strong></div>' +
        (order.pickup
          ? '<div class="success__pickup">' + icon('map-pin') + '<div><strong>' + escapeHtml(order.pickup.name) + '</strong><span>' + escapeHtml(order.pickup.address) + ' · м. ' + escapeHtml(order.pickup.metro) + ' · ' + escapeHtml(order.pickup.hours) + '</span></div></div>'
          : '') +
        '<div class="success__actions">' +
          '<button type="button" class="btn btn--primary btn--lg btn--block" data-action="go-account">Личный кабинет ' + icon('arrow-right') + '</button>' +
          '<button type="button" class="btn btn--ghost btn--block" data-action="close-modal">Продолжить покупки</button>' +
        '</div>' +
      '</div>';

    return modalLayer({
      className: 'modal--success',
      titleId: 'successTitle',
      body
    });
  }

  /* ------------------------------------------------------------------ */
  /* Личный кабинет                                                      */
  /* ------------------------------------------------------------------ */

  function orderItemMarkup(item) {
    const fitClass = item.imageFit === 'contain' ? 'is-contain' : '';
    return '<div class="order-item">' +
      '<span class="order-item__thumb"><img src="' + item.image + '" alt="" class="' + fitClass + '"></span>' +
      '<span class="order-item__info"><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.storeName || '') + ' · ' + item.qty + ' шт.</span></span>' +
    '</div>';
  }

  function ordersMarkup(orders) {
    if (!orders.length) {
      return '<div class="empty-state">' +
        '<span class="empty-state__icon">' + icon('package') + '</span>' +
        '<h2>Заказов пока нет</h2>' +
        '<p>Соберите корзину из товаров разных магазинов и оформите первый демо-заказ — он появится здесь.</p>' +
        '<a class="btn btn--primary" href="#/catalog">Перейти в каталог ' + icon('arrow-right') + '</a>' +
      '</div>';
    }
    return '<div class="order-list">' + orders.map((order) => {
      const statusClass = order.statusType === 'done' ? 'status--done' : 'status--active';
      const items = Array.isArray(order.items) ? order.items : [];
      const itemsCount = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
      return '<article class="order-card">' +
        '<div class="order-card__head">' +
          '<div><span class="order-card__num">Заказ ' + escapeHtml(order.number) + '</span><span class="order-card__date">' + formatDateTime(order.createdAt) + '</span></div>' +
          '<span class="status ' + statusClass + '">' + escapeHtml(order.status || 'В обработке') + '</span>' +
        '</div>' +
        '<div class="order-card__items">' + items.map(orderItemMarkup).join('') + '</div>' +
        '<div class="order-card__foot">' +
          '<div class="order-card__delivery">' + icon('map-pin') + '<span>' + escapeHtml(order.deliveryLabel || 'Доставка') + ' · ' + escapeHtml(order.paymentLabel || 'Оплата при получении') + (order.customer && order.customer.address ? ' · ' + escapeHtml(order.customer.address) : '') + '</span></div>' +
          '<div class="order-card__total">' + countLabel(itemsCount, 'товар', 'товара', 'товаров') + '<strong>' + formatPrice(order.total) + '</strong></div>' +
          '<button type="button" class="btn btn--outline" data-action="repeat-order" data-order-id="' + escapeHtml(order.id) + '">Повторить заказ</button>' +
        '</div>' +
      '</article>';
    }).join('') + '</div>';
  }

  function profileMarkup(user) {
    return '<div class="profile-card">' +
      '<h2>Личные данные</h2>' +
      '<p>Эти данные подставляются при оформлении заказа. Email менять не будем — он используется для входа.</p>' +
      '<form class="profile-form" id="profileForm" novalidate>' +
        '<div class="profile-grid">' +
          '<label class="field"><span class="field__label">Имя и фамилия</span><input type="text" name="name" value="' + escapeHtml(user.name) + '" autocomplete="name" required></label>' +
          '<label class="field"><span class="field__label">Email</span><input type="email" value="' + escapeHtml(user.email) + '" disabled></label>' +
          '<label class="field"><span class="field__label">Телефон</span><input type="tel" name="phone" value="' + escapeHtml(user.phone || '') + '" placeholder="+7 900 000-00-00" autocomplete="tel" inputmode="tel"></label>' +
          '<label class="field"><span class="field__label">Адрес доставки</span><input type="text" name="address" value="' + escapeHtml(user.address || '') + '" placeholder="Город, улица, дом" autocomplete="street-address"></label>' +
        '</div>' +
        '<div class="form-error" id="profileError" role="alert" hidden></div>' +
        '<div class="profile-form__actions">' +
          '<button type="submit" class="btn btn--primary">Сохранить изменения</button>' +
          '<p class="profile-form__note">' + (user.isDemo ? 'Демо-аккаунт: можно менять данные без ограничений.' : 'Данные хранятся только в этом браузере.') + '</p>' +
        '</div>' +
      '</form>' +
    '</div>';
  }

  function renderAccountPage() {
    const user = currentUser();
    if (!user) {
      view.innerHTML =
        '<section class="account-page"><div class="container">' +
          breadcrumbs([{ label: 'Главная', href: '#/' }, { label: 'Личный кабинет' }]) +
          '<div class="login-gate">' +
            '<div class="login-gate__card">' +
              '<span class="login-gate__icon">' + icon('user') + '</span>' +
              '<div class="eyebrow">Личный кабинет</div>' +
              '<h1>Войдите, чтобы открыть кабинет</h1>' +
              '<p>Здесь хранятся ваши заказы, контакты и адрес доставки. Можно использовать демо-доступ или создать свой аккаунт.</p>' +
              '<button type="button" class="btn btn--primary btn--lg" data-action="open-auth" data-intent="account">Войти или зарегистрироваться ' + icon('arrow-right') + '</button>' +
              '<div class="login-gate__hint">' + icon('sparkles') + 'Демо-доступ: demo@tsenomer.ru / demo1234</div>' +
            '</div>' +
          '</div>' +
        '</div></section>';
      return;
    }

    const orders = Array.isArray(user.orders) ? user.orders.slice().sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt)) : [];
    const totalSpent = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
    const dashboard = cartTotals();
    const panel = accountTab === 'profile'
      ? profileMarkup(user)
      : (orders.length ? ordersMarkup(orders) : ordersMarkup([]));

    view.innerHTML =
      '<section class="account-page"><div class="container">' +
        breadcrumbs([{ label: 'Главная', href: '#/' }, { label: 'Личный кабинет' }]) +
        '<div class="account-hero">' +
          '<span class="account-hero__avatar">' + escapeHtml(initials(user.name)) + '</span>' +
          '<div class="account-hero__text">' +
            '<span class="eyebrow">Личный кабинет' + (user.isDemo ? ' · демо' : '') + '</span>' +
            '<h1>Здравствуйте, ' + escapeHtml(firstName(user.name)) + '!</h1>' +
            '<p>Здесь собраны ваши заказы и данные для доставки.</p>' +
          '</div>' +
          '<button type="button" class="btn btn--outline" data-action="logout">' + icon('logout') + 'Выйти</button>' +
        '</div>' +
        '<div class="account-stats">' +
          '<div class="account-stat"><span class="account-stat__label">' + icon('package') + 'Заказов</span><strong>' + orders.length + '</strong><small>в демо-аккаунте</small></div>' +
          '<div class="account-stat"><span class="account-stat__label">' + icon('wallet') + 'Сумма заказов</span><strong>' + formatPrice(totalSpent) + '</strong><small>без реальных списаний</small></div>' +
          '<div class="account-stat"><span class="account-stat__label">' + icon('cart') + 'В корзине</span><strong>' + dashboard.count + '</strong><small>' + (dashboard.count ? 'можно оформить сейчас' : 'пока пусто') + '</small></div>' +
        '</div>' +
        '<div class="account-tabs" role="tablist" aria-label="Разделы кабинета">' +
          '<button type="button" role="tab" aria-selected="' + (accountTab !== 'profile') + '" class="account-tab' + (accountTab !== 'profile' ? ' is-active' : '') + '" data-action="account-tab" data-account-tab="orders">' + icon('package') + 'Мои заказы</button>' +
          '<button type="button" role="tab" aria-selected="' + (accountTab === 'profile') + '" class="account-tab' + (accountTab === 'profile' ? ' is-active' : '') + '" data-action="account-tab" data-account-tab="profile">' + icon('user') + 'Профиль</button>' +
        '</div>' +
        '<div class="account-panel">' + panel + '</div>' +
      '</div></section>';
  }

  function saveProfile(form) {
    const user = currentUser();
    if (!user) return;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    const address = String(data.get('address') || '').trim();
    const errorBox = document.getElementById('profileError');
    if (name.length < 2) {
      if (errorBox) {
        errorBox.textContent = 'Имя должно содержать хотя бы 2 символа.';
        errorBox.hidden = false;
      }
      return;
    }
    if (phone && phone.replace(/\D/g, '').length < 10) {
      if (errorBox) {
        errorBox.textContent = 'Проверьте телефон: нужно не меньше 10 цифр.';
        errorBox.hidden = false;
      }
      return;
    }
    user.name = name;
    user.phone = phone;
    user.address = address;
    user.updatedAt = new Date().toISOString();
    saveDb();
    updateHeader();
    showToast('Данные профиля сохранены');
    renderAccountPage();
  }

  /* ------------------------------------------------------------------ */
  /* Страница «Как это работает»                                         */
  /* ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ */
  /* Полный каталог DNS (выгрузка парсера: assets/data/catalog)          */
  /* ------------------------------------------------------------------ */

  const FULL_CATALOG_DIR = 'assets/data/catalog/';
  const fullCache = {};
  let fullIndex = null;
  const fullState = { slug: 'all', query: '', limit: 24, items: [], loading: false, error: '' };

  async function fetchCatalogJson(path) {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error('HTTP ' + response.status + ' — ' + path);
    return response.json();
  }

  async function loadFullIndex() {
    if (!fullIndex) fullIndex = await fetchCatalogJson(FULL_CATALOG_DIR + 'index.json');
    return fullIndex;
  }

  async function loadFullItems(slug) {
    if (slug === 'all') {
      const index = await loadFullIndex();
      const lists = await Promise.all(index.categories.map((category) => loadFullItems(category.slug)));
      return lists.flat();
    }
    if (!fullCache[slug]) fullCache[slug] = await fetchCatalogJson(FULL_CATALOG_DIR + slug + '.json');
    return fullCache[slug];
  }

  function fullItemCard(item) {
    const rating = item.rating
      ? '<div class="rating dns-item__rating">' + icon('star') + '<strong>' + Number(item.rating).toFixed(1) + '</strong>' +
        (item.reviews ? '<span class="rating__dot"></span><span>' + formatNumber(item.reviews) + ' ' + plural(item.reviews, ['отзыв', 'отзыва', 'отзывов']) + '</span>' : '') + '</div>'
      : '';
    const image = item.image
      ? '<a class="dns-item__media" href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="' + escapeHtml(item.image) + '" alt="" loading="lazy"></a>'
      : '<span class="dns-item__media dns-item__media--empty">' + icon('package') + '</span>';
    return '<article class="dns-item">' + image +
      '<div class="dns-item__body">' +
        '<span class="dns-item__cat">' + escapeHtml(item.categoryName || '') + '</span>' +
        '<h3 class="dns-item__title"><a href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener">' + escapeHtml(item.title) + '</a></h3>' +
        (item.shortSpecs ? '<p class="dns-item__specs">' + escapeHtml(item.shortSpecs) + '</p>' : '') +
        '<div class="dns-item__foot">' +
          (item.price ? '<span class="dns-item__price">' + formatPrice(item.price) + '</span>' : '') +
          (item.availability ? '<span class="dns-item__avail">' + escapeHtml(item.availability) + '</span>' : '') +
          rating +
          '<a class="dns-item__link" href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener">На DNS ' + icon('arrow-up-right', 'icon--sm') + '</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function fullFilteredItems() {
    const query = normalize(fullState.query);
    if (!query) return fullState.items;
    const tokens = query.split(' ').filter(Boolean);
    return fullState.items.filter((item) => {
      const haystack = normalize([
        item.title,
        item.shortSpecs,
        item.categoryName,
        (item.specs || []).map((pair) => pair.join(' ')).join(' ')
      ].join(' '));
      return tokens.every((token) => haystack.includes(token));
    });
  }

  function paintFullChips(index) {
    const box = document.getElementById('fullChips');
    if (!box || !index) return;
    const chips = [['all', 'Все товары (' + formatNumber(index.total) + ')']].concat(
      index.categories.filter((category) => category.count > 0).map((category) => [category.slug, category.name + ' (' + formatNumber(category.count) + ')'])
    );
    box.innerHTML = chips.map(([slug, label]) =>
      '<button type="button" class="dns-chip' + (fullState.slug === slug ? ' is-active' : '') + '" data-full-slug="' + slug + '">' + escapeHtml(label) + '</button>'
    ).join('');
  }

  function paintFullList() {
    const list = document.getElementById('fullList');
    const more = document.getElementById('fullMore');
    const result = document.getElementById('fullResult');
    if (!list) return;
    if (fullState.error) {
      if (result) result.textContent = 'Каталог недоступен';
      list.innerHTML = '<div class="empty-state"><h2>Не удалось загрузить каталог</h2><p>' + escapeHtml(fullState.error) + '</p></div>';
      if (more) more.hidden = true;
      return;
    }
    if (fullState.loading && !fullState.items.length) {
      if (result) result.textContent = 'Загружаем каталог…';
      list.innerHTML = '<div class="empty-state"><h2>Загружаем каталог…</h2><p>Подгружаем данные каталога DNS.</p></div>';
      if (more) more.hidden = true;
      return;
    }
    const items = fullFilteredItems();
    if (result) {
      result.innerHTML = '<strong>' + countLabel(items.length, 'товар', 'товара', 'товаров') + '</strong> ' +
        (fullState.query ? 'по запросу <em>«' + escapeHtml(fullState.query) + '»</em>' : 'в каталоге DNS');
    }
    if (!items.length) {
      list.innerHTML = '<div class="empty-state"><h2>Ничего не нашлось</h2><p>Попробуйте другой запрос или выберите другую категорию.</p></div>';
      if (more) more.hidden = true;
      return;
    }
    list.innerHTML = items.slice(0, fullState.limit).map(fullItemCard).join('');
    if (more) {
      const left = items.length - fullState.limit;
      more.hidden = left <= 0;
      more.textContent = 'Показать ещё ' + Math.min(24, left) + ' из ' + formatNumber(items.length);
    }
  }

  async function loadFullData() {
    fullState.loading = true;
    fullState.error = '';
    paintFullList();
    try {
      const index = await loadFullIndex();
      const items = await loadFullItems(fullState.slug);
      fullState.items = items;
      fullState.loading = false;
      paintFullChips(index);
      paintFullList();
    } catch (error) {
      fullState.loading = false;
      fullState.error = error && error.message ? error.message : String(error);
      paintFullList();
    }
  }

  function renderFullPage() {
    view.innerHTML =
      '<section class="page-head"><div class="container">' +
        breadcrumbs([{ label: 'Главная', href: '#/' }, { label: 'Каталог DNS' }]) +
        '<div class="page-head__title">' +
          '<span class="page-head__icon" style="--tint: var(--accent-soft)">' + icon('package') + '</span>' +
          '<div><h1>Каталог DNS</h1>' +
          '<p class="page-head__sub">Все товары каталога DNS из нашего снимка: название, категория, цена, рейтинг, отзывы, характеристики и ссылка на карточку DNS. Данные на ' + DNS_DATE + '.</p></div>' +
        '</div>' +
      '</div></section>' +
      '<section class="catalog-section"><div class="container">' +
        '<div class="catalog-toolbar">' +
          '<p class="catalog-result" id="fullResult">Загружаем…</p>' +
          '<label class="search dns-search">' + icon('search') +
            '<input id="fullSearch" type="search" placeholder="Поиск: iPhone, 4K, Wi-Fi…" aria-label="Поиск по выгрузке DNS">' +
          '</label>' +
        '</div>' +
        '<div class="dns-chips" id="fullChips"></div>' +
        '<div class="dns-list" id="fullList"></div>' +
        '<div class="dns-more-wrap"><button type="button" class="btn btn--outline" id="fullMore" hidden>Показать ещё</button></div>' +
      '</div></section>';

    const search = document.getElementById('fullSearch');
    if (search) {
      search.value = fullState.query;
      search.addEventListener('input', () => {
        fullState.query = search.value;
        fullState.limit = 24;
        paintFullList();
      });
    }
    const chips = document.getElementById('fullChips');
    if (chips) {
      chips.addEventListener('click', (event) => {
        const button = event.target.closest('[data-full-slug]');
        if (!button || button.dataset.fullSlug === fullState.slug) return;
        fullState.slug = button.dataset.fullSlug;
        fullState.limit = 24;
        loadFullData();
      });
    }
    const more = document.getElementById('fullMore');
    if (more) more.addEventListener('click', () => { fullState.limit += 24; paintFullList(); });

    if (fullIndex) paintFullChips(fullIndex);
    paintFullList();
    loadFullData();
  }

  function renderAboutPage() {
    const pipeline = [
      { num: '01', title: 'Каталог DNS', text: 'Категории и товары берём из публичного каталога dns-shop.ru.' },
      { num: '02', title: 'Сбор данных', text: 'Страницы категорий и карточек открываются в браузерном рендере и разбираются: название, цена, рейтинг, отзывы, характеристики.' },
      { num: '03', title: 'Нормализация', text: 'Товары приводятся к одному формату: категория, короткие характеристики, фото, ссылка на источник.' },
      { num: '04', title: 'Сравнение', text: 'Цена DNS — реальная. Ozon, WB, Техно Склад и Alexpress подставляются как демо-предложения, чтобы показать сравнение.' },
      { num: '05', title: 'Витрина', text: 'Категории, карточки, корзина и личный кабинет показывают результат.' }
    ].map((step) => (
      '<div class="pipeline__step">' +
        '<span class="pipeline__num">' + step.num + '</span>' +
        '<strong>' + step.title + '</strong>' +
        '<span>' + step.text + '</span>' +
      '</div>'
    )).join('');

    view.innerHTML =
      '<section class="about-page"><div class="container">' +
        breadcrumbs([{ label: 'Главная', href: '#/' }, { label: 'Как это работает' }]) +
        '<div class="about-hero">' +
          '<span class="eyebrow">О проекте</span>' +
          '<h1>Каталог DNS внутри витрины агрегатора</h1>' +
          '<p>Ценомер — учебная витрина сервиса сравнения цен. Категории и товары в ней настоящие: они спарсены из публичного каталога DNS ' + DNS_DATE + '. Остальные магазины и заказы — демонстрационные.</p>' +
          '<div class="pipeline">' + pipeline + '</div>' +
        '</div>' +
        '<div class="about-grid">' +
          '<article class="about-card">' +
            '<span class="about-card__icon">' + icon('chart') + '</span>' +
            '<h2>Откуда данные</h2>' +
            '<p>В этой версии товары раздела «Техника» взяты с dns-shop.ru: ' + CATEGORIES.length + ' разделов и ' + catalogTotalLabel() + ' в снимке каталога, у каждого — цена (если указана на DNS), рейтинг, отзывы, характеристики и ссылка на карточку на DNS. Разделы «Мебель», «Продукты», «Кафе и рестораны» и маркетплейсы Ozon/Wildberries наполнены демо-товарами: у каждого есть описание, характеристики, фото и ссылка на поиск товара на сайте магазина. Цены DNS зафиксированы на дату сбора — ' + DNS_DATE + '.</p>' +
            '<p>Данные собраны один раз и лежат статикой в <code>assets/js/data.js</code>, поэтому сайту не нужны ни сервер, ни парсер. Расширенный каталог подключён отдельно — раздел «Каталог DNS» (<code>#/full</code>).</p>' +
          '</article>' +
          '<article class="about-card">' +
            '<span class="about-card__icon">' + icon('check') + '</span>' +
            '<h2>Что уже работает</h2>' +
            '<ul>' +
              '<li>' + icon('check') + '<span>' + CATEGORIES.length + ' категорий и ' + catalogTotalLabel() + ' DNS с реальными ценами, характеристиками, рейтингом и отзывами.</span></li>' +
              '<li>' + icon('check') + '<span>Реальная цена DNS и ссылка на карточку товара, рядом — демо-предложения Ozon, WB, Техно Склад и Alexpress.</span></li>' +
              '<li>' + icon('check') + '<span>Фильтры по категориям, магазинам и цене, сортировка и поиск по каталогу.</span></li>' +
              '<li>' + icon('check') + '<span>Корзина с выбором магазина, количеством товара и итоговой суммой.</span></li>' +
              '<li>' + icon('check') + '<span>Регистрация, вход, демо-аккаунт, история и повтор заказов, редактирование профиля.</span></li>' +
              '<li>' + icon('check') + '<span>Курьерская доставка или самовывоз: карта пунктов выдачи, наличие товара и подсказка ближайшего пункта.</span></li>' +
              '<li>' + icon('check') + '<span>Светлая и тёмная тема: переключатель в шапке, выбор запоминается в браузере.</span></li>' +
            '</ul>' +
          '</article>' +
          '<article class="about-card">' +
            '<span class="about-card__icon">' + icon('user') + '</span>' +
            '<h2>Корзина и личный кабинет</h2>' +
            '<p>Корзина хранится в localStorage отдельно для гостя и для каждого пользователя. После входа гостевая корзина переносится в аккаунт. Заказ сохраняется в истории профиля, а кнопка «Повторить заказ» возвращает его товары в корзину.</p>' +
            '<p>Пароли не отправляются на сервер: они хешируются в браузере. Демо-доступ: <strong>demo@tsenomer.ru</strong> и пароль <strong>demo1234</strong>.</p>' +
          '</article>' +
          '<article class="about-card">' +
            '<span class="about-card__icon">' + icon('bolt') + '</span>' +
            '<h2>Ограничения этой версии</h2>' +
            '<ul>' +
              '<li>' + icon('check') + '<span>Цены DNS зафиксированы на ' + DNS_DATE + ' и не обновляются автоматически.</span></li>' +
              '<li>' + icon('check') + '<span>Ozon, WB, Техно Склад и Alexpress — демо-предложения, а не реальные данные.</span></li>' +
              '<li>' + icon('check') + '<span>Заказ локальный: он не передаётся в магазин, оплата не проводится.</span></li>' +
              '<li>' + icon('check') + '<span>Данные и фото принадлежат DNS; витрина учебная и не связана с магазином.</span></li>' +
            '</ul>' +
          '</article>' +
        '</div>' +
        '<div class="about-callout">' + icon('info') + '<div><strong>Важно.</strong> Цены и характеристики DNS актуальны на ' + DNS_DATE + '. Предложения остальных магазинов, наличие, доставка и оплата — демонстрационные; заказы не передаются в магазины. Источник данных — <a href="https://www.dns-shop.ru/catalog/" target="_blank" rel="noopener" style="text-decoration:underline;text-underline-offset:2px">каталог DNS</a>, фото товаров — CDN DNS.</div></div>' +
        '<div class="cta-banner">' +
          '<div><h2>Посмотрите, как это выглядит в деле</h2><p>Откройте каталог, выберите категорию и сравните цену DNS с демо-предложениями других магазинов.</p></div>' +
          '<a class="btn btn--primary btn--lg" href="#/catalog">Перейти в каталог ' + icon('arrow-right') + '</a>' +
        '</div>' +
      '</div></section>';
  }

  function renderNotFound() {
    view.innerHTML =
      '<section class="not-found container">' +
        '<span class="not-found__code">404</span>' +
        '<h1>Такой страницы нет</h1>' +
        '<p>Возможно, ссылка устарела или в адресе опечатка. Начните с каталога — там все товары и категории.</p>' +
        '<a class="btn btn--primary btn--lg" href="#/catalog">В каталог ' + icon('arrow-right') + '</a>' +
      '</section>';
  }

  /* ------------------------------------------------------------------ */
  /* Обработчики                                                         */
  /* ------------------------------------------------------------------ */

  function handleDocumentClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;
    const action = trigger.dataset.action;
    const productId = trigger.dataset.productId;
    const storeId = trigger.dataset.storeId;

    switch (action) {
      case 'open-product':
        event.preventDefault();
        openModal({ type: 'product', productId });
        break;
      case 'add-to-cart':
        event.preventDefault();
        addToCart(productId, storeId, 1, { openCart: trigger.dataset.openCart === 'true' });
        break;
      case 'open-cart':
        event.preventDefault();
        openCart();
        break;
      case 'close-cart':
        closeCart();
        break;
      case 'cart-inc':
        changeCartQty(productId, storeId, 1);
        break;
      case 'cart-dec':
        changeCartQty(productId, storeId, -1);
        break;
      case 'cart-remove':
        removeCartLine(productId, storeId);
        break;
      case 'checkout':
        closeCart(false);
        openCheckoutModal();
        break;
      case 'account-open':
        event.preventDefault();
        if (currentUser()) {
          navigate('#/account');
        } else {
          openAuth('login', 'account');
        }
        break;
      case 'open-auth':
        event.preventDefault();
        openAuth(trigger.dataset.tab || 'login', trigger.dataset.intent || null);
        break;
      case 'auth-tab':
        if (currentModal && currentModal.type === 'auth') {
          currentModal.tab = trigger.dataset.tab === 'register' ? 'register' : 'login';
          renderModal();
        }
        break;
      case 'demo-login':
        demoLogin(trigger);
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'go-account':
        closeModal(false);
        accountTab = 'orders';
        navigate('#/account');
        break;
      case 'go-catalog':
        closeCart(false);
        closeModal(false);
        navigate('#/catalog');
        break;
      case 'open-filters':
        openFilters();
        break;
      case 'close-filters':
        closeFilters();
        break;
      case 'apply-filters':
        applyFiltersFromPanel();
        break;
      case 'reset-filters':
        resetFilters();
        break;
      case 'clear-query':
        clearQuery();
        break;
      case 'clear-price':
        ui.filters.min = null;
        ui.filters.max = null;
        renderCatalog();
        break;
      case 'clear-stores':
        ui.filters.stores = new Set(STORES.map((store) => store.id));
        renderCatalog();
        break;
      case 'search-query':
        submitSearch(trigger.dataset.query || '');
        break;
      case 'account-tab':
        accountTab = trigger.dataset.accountTab === 'profile' ? 'profile' : 'orders';
        renderAccountPage();
        break;
      case 'repeat-order':
        repeatOrder(trigger.dataset.orderId);
        break;
      case 'logout':
        logout();
        break;
      case 'pickup-select':
        selectPickupPoint(trigger.dataset.pointId);
        break;
      case 'pickup-geo':
        locatePickup();
        break;
      case 'toggle-theme':
        toggleTheme();
        break;
      case 'catalog-more':
        ui.catalogLimit += CATALOG_PAGE;
        renderCatalogPage(ui.route);
        break;
      case 'group-more': {
        const key = trigger.dataset.groupKey;
        groupLimits[key] = (groupLimits[key] || GROUP_PAGE) + GROUP_PAGE;
        const group = CATEGORY_MAP[ui.route.slug];
        if (group) renderGroupPage(group);
        break;
      }
      case 'catalog-section-more': {
        const key = trigger.dataset.key;
        catalogSectionLimits[key] = (catalogSectionLimits[key] || GROUP_PAGE) + GROUP_PAGE;
        renderCatalogPage(ui.route);
        break;
      }
      case 'sub-filter': {
        const groupSlug = trigger.dataset.group;
        const sub = trigger.dataset.sub || '';
        if (sub) subFilters[groupSlug] = sub;
        else delete subFilters[groupSlug];
        const activeGroup = ui.route.name === 'category' ? CATEGORY_MAP[ui.route.slug] : null;
        if (activeGroup && activeGroup.kind === 'group') renderGroupPage(activeGroup);
        else if (ui.route.name === 'catalog') renderCatalogPage(ui.route);
        break;
      }
      default:
        break;
    }
  }

  function handleChange(event) {
    const target = event.target;
    if (target.matches('[data-filter-store]')) {
      const storeId = target.dataset.filterStore;
      if (target.checked) {
        ui.filters.stores.add(storeId);
      } else if (ui.filters.stores.size <= 1) {
        target.checked = true;
        showToast('Оставьте хотя бы один магазин для сравнения.', 'error');
        return;
      } else {
        ui.filters.stores.delete(storeId);
      }
      const keepOpen = filtersOpen;
      renderCatalog();
      if (keepOpen) {
        const panel = $('#filtersPanel');
        if (panel) panel.classList.add('is-open');
      }
      return;
    }
    if (target.name === 'delivery' && currentModal && currentModal.type === 'checkout') {
      setDeliveryMethod(target.value);
      return;
    }
    if (target.id === 'sortSelect') {
      ui.filters.sort = target.value;
      renderCatalog();
    }
  }

  function handleSubmit(event) {
    const form = event.target;
    if (form.id === 'searchForm') {
      event.preventDefault();
      submitSearch(searchInput.value);
      return;
    }
    if (form.id === 'heroSearch') {
      event.preventDefault();
      const field = form.querySelector('input');
      submitSearch(field ? field.value : '');
      return;
    }
    if (form.id === 'loginForm') {
      event.preventDefault();
      handleLoginSubmit(form);
      return;
    }
    if (form.id === 'registerForm') {
      event.preventDefault();
      handleRegisterSubmit(form);
      return;
    }
    if (form.id === 'checkoutForm') {
      event.preventDefault();
      submitCheckout(form);
      return;
    }
    if (form.id === 'profileForm') {
      event.preventDefault();
      saveProfile(form);
    }
  }

  async function handleLoginSubmit(form) {
    const email = form.querySelector('[name="email"]').value.trim();
    const password = form.querySelector('[name="password"]').value;
    const errorBox = document.getElementById('loginError');
    const button = form.querySelector('button[type="submit"]');
    if (errorBox) errorBox.hidden = true;
    if (!email || !password) {
      authFormError('loginError', 'Введите email и пароль.');
      return;
    }
    setButtonBusy(button, true, 'Входим…');
    try {
      const result = await performLogin(email, password);
      if (!result.ok) {
        setButtonBusy(button, false);
        authFormError('loginError', result.message);
      }
    } catch (error) {
      setButtonBusy(button, false);
      authFormError('loginError', 'Не удалось войти. Попробуйте ещё раз.');
    }
  }

  async function handleRegisterSubmit(form) {
    const name = form.querySelector('[name="name"]').value.trim();
    const email = form.querySelector('[name="email"]').value.trim();
    const password = form.querySelector('[name="password"]').value;
    const agreement = form.querySelector('[name="agreement"]').checked;
    const errorBox = document.getElementById('registerError');
    const button = form.querySelector('button[type="submit"]');
    if (errorBox) errorBox.hidden = true;

    if (name.length < 2) {
      authFormError('registerError', 'Укажите имя — хотя бы 2 символа.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      authFormError('registerError', 'Введите корректный email.');
      return;
    }
    if (password.length < 6) {
      authFormError('registerError', 'Пароль должен содержать минимум 6 символов.');
      return;
    }
    if (!agreement) {
      authFormError('registerError', 'Подтвердите согласие с условиями демо-сервиса.');
      return;
    }

    setButtonBusy(button, true, 'Создаём аккаунт…');
    try {
      const result = await performRegister(name, email, password);
      if (!result.ok) {
        setButtonBusy(button, false);
        authFormError('registerError', result.message);
      }
    } catch (error) {
      setButtonBusy(button, false);
      authFormError('registerError', 'Не удалось создать аккаунт. Попробуйте ещё раз.');
    }
  }

  async function demoLogin(button) {
    const errorBox = document.getElementById('loginError');
    if (errorBox) errorBox.hidden = true;
    setButtonBusy(button, true, 'Входим…');
    try {
      const result = await performLogin(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
      if (!result.ok) {
        setButtonBusy(button, false);
        authFormError('loginError', result.message);
      }
    } catch (error) {
      setButtonBusy(button, false);
      authFormError('loginError', 'Не удалось войти в демо-аккаунт. Попробуйте ещё раз.');
    }
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      if (currentModal) {
        closeModal();
      } else if (cartOpen) {
        closeCart();
      } else if (filtersOpen) {
        closeFilters();
      }
      return;
    }
    if (event.key === 'Tab') {
      handleTabKey(event);
      return;
    }
    if (event.key === 'Enter' && (event.target.id === 'filterMin' || event.target.id === 'filterMax')) {
      event.preventDefault();
      applyFiltersFromPanel();
    }
  }

  function onHashChange() {
    renderRoute();
  }

  function bindEvents() {
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('change', handleChange);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('hashchange', onHashChange);

    scrim.addEventListener('click', () => {
      if (cartOpen) closeCart(false);
      else if (filtersOpen) closeFilters(false);
    });

    if (searchInput) {
      searchInput.addEventListener('input', updateSearchClear);
      searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && searchInput.value) {
          searchInput.value = '';
          updateSearchClear();
        }
      });
    }
    if (searchClear) {
      searchClear.addEventListener('click', () => {
        if (ui.route.q) {
          navigate(ui.route.name === 'category' ? '#/category/' + ui.route.slug : '#/catalog');
        } else {
          searchInput.value = '';
          updateSearchClear();
          searchInput.focus();
          if ((ui.route.name === 'catalog' || ui.route.name === 'category') && ui.filters.q) {
            ui.filters.q = '';
            renderCatalog();
          }
        }
      });
    }

    if (cartBtn) {
      cartBtn.addEventListener('click', openCart);
    }

    window.addEventListener('scroll', () => {
      const header = document.getElementById('header');
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
    }, { passive: true });
  }

  /* ------------------------------------------------------------------ */
  /* Старт                                                               */
  /* ------------------------------------------------------------------ */

  async function init() {
    db = loadDb();
    if (db.sessionEmail && !currentUser()) db.sessionEmail = null;
    await seedDemoUser();
    saveDb();

    renderFooter();
    ui.route = parseHash();
    if (!window.location.hash) {
      try {
        window.history.replaceState(null, '', '#/');
      } catch (error) {
        window.location.hash = '#/';
      }
      ui.route = parseHash();
    }
    initTheme();
    bindEvents();
    renderRoute();
    updateHeader();
    loadFullIndex()
      .then((index) => {
        const total = Number(index && index.total) || 0;
        if (!total || total === ui.catalogTotal) return;
        ui.catalogTotal = total;
        $$('[data-catalog-total]').forEach((element) => { element.textContent = formatNumber(total); });
        $$('[data-catalog-total-label]').forEach((element) => { element.textContent = catalogTotalLabel(); });
      })
      .catch(() => {});
  }

  init().catch((error) => {
    view.innerHTML = '<section class="not-found container"><span class="not-found__code">!</span><h1>Не удалось запустить витрину</h1><p>Обновите страницу. Если ошибка повторяется, откройте консоль разработчика.</p><button class="btn btn--primary" type="button" onclick="window.location.reload()">Обновить</button></section>';
    console.error(error);
  });
})();
