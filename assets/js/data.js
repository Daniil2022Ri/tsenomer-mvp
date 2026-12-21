/* Ценомер — каталог на данных DNS.
 *
 * Категории и товары спарсены из публичного каталога dns-shop.ru 2026-12-18.
 * Для каждого товара реальная цена, рейтинг, число отзывов, характеристики и
 * ссылка на карточку на сайте DNS (поле price / dnsUrl / source: 'dns').
 * Предложения Ozon, WB, Техно Склад и Alexpress — демонстрационные: они
 * детерминированно считаются от реальной цены DNS и помечены demo: true.
 */
(function () {
  'use strict';

  const PARSED_AT = '2026-12-18';
  const SOURCE_URL = 'https://www.dns-shop.ru/catalog/';

  const STORES = [
    { id: 'dns', name: 'DNS', short: 'DNS', mark: 'DNS', delivery: 'Курьер, завтра', color: '#ff6a13', real: true },
    { id: 'ozon', name: 'Ozon', short: 'OZON', mark: 'O', delivery: 'Пункт выдачи, 1–2 дня', color: '#005bff', real: false, demoFactor: 1.052, searchUrl: 'https://www.ozon.ru/search/?text={q}' },
    { id: 'wb', name: 'WB', short: 'WB', mark: 'WB', delivery: 'ПВЗ, 2–3 дня', color: '#e6007e', real: false, demoFactor: 1.081, searchUrl: 'https://www.wildberries.ru/catalog/0/search.aspx?search={q}' },
    { id: 'tehnosklad', name: 'Техно Склад', short: 'ТС', mark: 'ТС', delivery: 'Самовывоз, сегодня', color: '#0e7a69', real: false, demoFactor: 1.104, searchUrl: 'https://market.yandex.ru/search?text={q}' },
    { id: 'alexpress', name: 'Alexpress', short: 'A', mark: 'A', delivery: 'Доставка, 4–7 дней', color: '#e8481c', real: false, demoFactor: 1.031 },
    { id: 'citilink', name: 'Ситилинк', short: 'CL', mark: 'CL', delivery: 'Пункт выдачи, сегодня', color: '#00a2a6', real: true, searchUrl: 'https://www.citilink.ru/search/?text={q}' },
    { id: 'divan', name: 'Divan.ru', short: 'DV', mark: 'DV', delivery: 'Доставка, 1–3 дня', color: '#8b5e3c', real: true, searchUrl: 'https://www.divan.ru/search?q={q}' }
  ];

  /* Продуктовые сети и сервисы доставки (демо-данные, catalog-demo.js) */
  (window.SHOP_DEMO_STORES || []).forEach((store) => STORES.push(store));

  /* Большие разделы каталога: Техника, Мебель, Продукты, Кафе и рестораны. Внутри — разделы магазинов. */
  const GROUP_OF_CATEGORY = {
    smartfony: 'tehnika', noutbuki: 'tehnika', televizory: 'tehnika', naushniki: 'tehnika',
    videokarty: 'tehnika', monitory: 'tehnika', planshety: 'tehnika', chasy: 'tehnika',
    konsoli: 'tehnika', 'roboty-pylesosy': 'tehnika', routery: 'tehnika', kofemashiny: 'tehnika'
  };
  const GROUPS = [
    {
      slug: 'tehnika', kind: 'group', name: 'Техника', icon: 'tv', tint: '#e3eaff',
      description: 'Смартфоны, ноутбуки, телевизоры и другая техника: 12 категорий DNS и разделы Ozon, Wildberries и Ситилинка',
      sections: [
        { storeId: 'dns', kind: 'dns', note: '12 категорий · 303 товара DNS' },
        { storeId: 'ozon' },
        { storeId: 'wb' },
        { storeId: 'citilink' }
      ]
    },
    {
      slug: 'mebel', kind: 'group', name: 'Мебель', icon: 'sofa', tint: '#f3e4d4',
      description: 'Диваны, кресла, кровати и мебель для дома — цены маркетплейсов, Divan.ru и магазинов',
      sections: [
        { storeId: 'ozon' },
        { storeId: 'wb' },
        { storeId: 'tehnosklad' },
        { storeId: 'divan' }
      ]
    },
    {
      slug: 'eda', kind: 'group', name: 'Продукты', icon: 'basket', tint: '#e1f4e7',
      description: 'Продукты повседневного спроса — сравнение цен в 10 сетях и сервисах доставки',
      sections: [
        { storeId: 'vkusvill' }, { storeId: 'samokat' }, { storeId: 'pyaterochka' },
        { storeId: 'perekrestok' }, { storeId: 'magnit' }, { storeId: 'lenta' },
        { storeId: 'aushan' }, { storeId: 'metro' }, { storeId: 'yandexlavka' },
        { storeId: 'ozonfresh' }
      ]
    },
    {
      slug: 'kafe', kind: 'group', name: 'Кафе и рестораны', icon: 'coffee', tint: '#ffe9d6',
      description: 'Блюда из кафе и ресторанов — сравнение цен, доставка на дом',
      sections: [
        { storeId: 'dodo' }, { storeId: 'vkusno' }, { storeId: 'rostics' },
        { storeId: 'tanuki' }, { storeId: 'yakitoria' }, { storeId: 'shoko' }
      ]
    }
  ];

  /* Категории «Продуктов», «Кафе и ресторанов» и доп. категории «Техники» для фильтров */
  const FOOD_CATEGORIES = [
    { slug: 'moloko', name: 'Молочные продукты' },
    { slug: 'myaso', name: 'Мясо и птица' },
    { slug: 'ovoshchi', name: 'Овощи и фрукты' },
    { slug: 'hleb', name: 'Хлеб и выпечка' },
    { slug: 'bakaleya', name: 'Бакалея' },
    { slug: 'napitki', name: 'Напитки' },
    { slug: 'sladosti', name: 'Снеки и сладости' },
    { slug: 'zamorozka', name: 'Заморозка' }
  ];
  const DINING_CATEGORIES = [
    { slug: 'pizza', name: 'Пицца' },
    { slug: 'burgers', name: 'Бургеры и закуски' },
    { slug: 'sushi', name: 'Роллы и суши' },
    { slug: 'soup', name: 'Супы' },
    { slug: 'noodles', name: 'Лапша и вок' },
    { slug: 'salads', name: 'Салаты' },
    { slug: 'desserts', name: 'Десерты' },
    { slug: 'drinks', name: 'Напитки' }
  ];
  const TECH_CATEGORIES = [
    { slug: 'audio', name: 'Аудио и наушники' },
    { slug: 'network', name: 'Сеть и хранение' },
    { slug: 'tv', name: 'ТВ и проекторы' },
    { slug: 'photo', name: 'Фото и видео' },
    { slug: 'home', name: 'Техника для дома' },
    { slug: 'gadgets', name: 'Гаджеты и аксессуары' }
  ];
  function techKind(product) {
    const text = String(product.title || '').toLowerCase();
    if (/наушник|колонк|саундбар|гарнитур|микрофон/.test(text)) return 'audio';
    if (/роутер|wi-fi|nas|хранилищ|ssd|флешк|кабел|хаб|сетевой фильтр|зарядк|пауэрбанк/.test(text)) return 'network';
    if (/монитор|проектор|приставк|телевизор|тв-/.test(text)) return 'tv';
    if (/камер|веб-камер|дрон/.test(text)) return 'photo';
    if (/пылесос|чайник|миксер|утюг|фен|блендер|мультиварк|ламп|лампа/.test(text)) return 'home';
    return 'gadgets';
  }

  /* Категории мебели (для фильтра внутри раздела «Мебель») */
  const FURNITURE_CATEGORIES = [
    { slug: 'divany', name: 'Диваны' },
    { slug: 'kresla', name: 'Кресла' },
    { slug: 'krovati', name: 'Кровати и матрасы' },
    { slug: 'stoly', name: 'Столы и столики' },
    { slug: 'stulya', name: 'Стулья и скамьи' },
    { slug: 'shkafy', name: 'Шкафы' },
    { slug: 'komody', name: 'Комоды и тумбы' },
    { slug: 'stellazhi', name: 'Стеллажи и полки' },
    { slug: 'pufy', name: 'Пуфы' },
    { slug: 'decor', name: 'Зеркала и прихожие' }
  ];
  function furnitureKind(product) {
    const text = String(product.title || '').toLowerCase();
    if (text.includes('диван')) return 'divany';
    if (text.includes('кресло') || text.includes('кресло-кровать')) return 'kresla';
    if (text.includes('кровать') || text.includes('матрас')) return 'krovati';
    if (text.includes('стол') || text.includes('столик')) return 'stoly';
    if (text.includes('стул') || text.includes('табурет') || text.includes('скамья') || text.includes('барный')) return 'stulya';
    if (text.includes('шкаф')) return 'shkafy';
    if (text.includes('комод') || text.includes('тумба')) return 'komody';
    if (text.includes('стеллаж') || text.includes('полка')) return 'stellazhi';
    if (text.includes('пуф')) return 'pufy';
    if (text.includes('зеркало') || text.includes('вешалка')) return 'decor';
    return 'decor';
  }

  /* Всего товаров в расширенном каталоге DNS (assets/data/catalog/index.json) */
  const CATALOG_TOTAL = 303;

  /* Пункты выдачи и салоны (демо-данные, координаты — Москва) */
  const CITY = { name: 'Москва', lat: 55.7512, lng: 37.6184 };
  const PICKUP_POINTS = [
    { id: 'dns-tverskaya', storeId: 'dns', name: 'DNS на Тверской', address: 'ул. Тверская, 8, стр. 1', metro: 'Тверская', hours: '10:00–22:00', lat: 55.7576, lng: 37.6117 },
    { id: 'dns-arbat', storeId: 'dns', name: 'DNS на Новом Арбате', address: 'ул. Новый Арбат, 15', metro: 'Арбатская', hours: '10:00–22:00', lat: 55.7521, lng: 37.5901 },
    { id: 'dns-vdnh', storeId: 'dns', name: 'DNS у ВДНХ', address: 'пр-т Мира, 119', metro: 'ВДНХ', hours: '10:00–22:00', lat: 55.829, lng: 37.637 },
    { id: 'dns-sokolniki', storeId: 'dns', name: 'DNS в Сокольниках', address: 'ул. Стромынка, 15', metro: 'Сокольники', hours: '10:00–21:00', lat: 55.79, lng: 37.681 },
    { id: 'dns-profsouz', storeId: 'dns', name: 'DNS на Профсоюзной', address: 'ул. Профсоюзная, 61', metro: 'Калужская', hours: '10:00–21:00', lat: 55.6502, lng: 37.5303 },
    { id: 'ozon-mayak', storeId: 'ozon', name: 'Ozon ПВЗ на Маяковской', address: 'ул. Малая Дмитровка, 10', metro: 'Маяковская', hours: '09:00–21:00', lat: 55.768, lng: 37.606 },
    { id: 'ozon-yasenevo', storeId: 'ozon', name: 'Ozon ПВЗ в Ясеневе', address: 'ул. Ясеневая, 34', metro: 'Ясенево', hours: '09:00–21:00', lat: 55.606, lng: 37.534 },
    { id: 'wb-pyatnitskaya', storeId: 'wb', name: 'WB ПВЗ на Пятницкой', address: 'ул. Пятницкая, 37', metro: 'Новокузнецкая', hours: '10:00–21:00', lat: 55.738, lng: 37.628 },
    { id: 'wb-mitino', storeId: 'wb', name: 'WB ПВЗ в Митине', address: 'Митинская ул., 36', metro: 'Митино', hours: '09:00–21:00', lat: 55.842, lng: 37.362 },
    { id: 'tehnosklad-kutuzovsky', storeId: 'tehnosklad', name: 'Техно Склад на Кутузовском', address: 'Кутузовский пр-т, 26', metro: 'Кутузовская', hours: '10:00–20:00', lat: 55.741, lng: 37.545 },
    { id: 'alexpress-mitino', storeId: 'alexpress', name: 'Alexpress ПВЗ в Митине', address: 'ул. Митинская, 42', metro: 'Митино', hours: '09:00–21:00', lat: 55.845, lng: 37.37 }
  ];
  /* Продуктовые сети и рестораны — только доставка, пунктов самовывоза у них нет */

  const CATEGORIES = [
  {
    "slug": "smartfony",
    "name": "Смартфоны",
    "icon": "phone-cat",
    "tint": "#e7edff",
    "description": "Флагманы и доступные модели",
    "dnsId": "17a8a01d16404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8a01d16404e77/smartfony/",
    "dnsParent": "Смартфоны и фототехника",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17a890dc16404e77/smartfony-i-fototehnika/"
  },
  {
    "slug": "noutbuki",
    "name": "Ноутбуки",
    "icon": "laptop",
    "tint": "#e4efff",
    "description": "Для работы, учёбы и игр",
    "dnsId": "17a892f816404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a892f816404e77/noutbuki/",
    "dnsParent": "ПК, ноутбуки, периферия",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17aa72ab16404e77/pk-noutbuki-periferia/"
  },
  {
    "slug": "televizory",
    "name": "Телевизоры",
    "icon": "tv",
    "tint": "#e1f5ee",
    "description": "Smart TV и большие диагонали",
    "dnsId": "17a8ae4916404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8ae4916404e77/televizory/",
    "dnsParent": "ТВ, консоли и аудио",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17a8bfb516404e77/tv-konsoli-i-audio/"
  },
  {
    "slug": "naushniki",
    "name": "Наушники и гарнитуры",
    "icon": "headphones",
    "tint": "#efe8ff",
    "description": "TWS, полноразмерные и проводные",
    "dnsId": "17a9ef1716404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a9ef1716404e77/nausniki-i-garnitury/",
    "dnsParent": "ТВ, консоли и аудио",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17a8bfb516404e77/tv-konsoli-i-audio/"
  },
  {
    "slug": "videokarty",
    "name": "Видеокарты",
    "icon": "cpu",
    "tint": "#fff1dd",
    "description": "Для игр и работы с графикой",
    "dnsId": "17a89aab16404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a89aab16404e77/videokarty/",
    "dnsParent": "Комплектующие для ПК",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17aa522a16404e77/komplektuusie-dla-pk/"
  },
  {
    "slug": "monitory",
    "name": "Мониторы",
    "icon": "monitor",
    "tint": "#dcf3f7",
    "description": "Для игр, работы и контента",
    "dnsId": "17a8943716404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8943716404e77/monitory/",
    "dnsParent": "ПК, ноутбуки, периферия",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17aa72ab16404e77/pk-noutbuki-periferia/"
  },
  {
    "slug": "planshety",
    "name": "Планшеты",
    "icon": "tablet",
    "tint": "#ffe5ef",
    "description": "Для учёбы, кино и творчества",
    "dnsId": "17a8a05316404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8a05316404e77/plansety/",
    "dnsParent": "Смартфоны и фототехника",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17a890dc16404e77/smartfony-i-fototehnika/"
  },
  {
    "slug": "chasy",
    "name": "Смарт-часы и браслеты",
    "icon": "watch",
    "tint": "#e8e9ff",
    "description": "Часы, фитнес-браслеты и датчики",
    "dnsId": "251c82c88ed24e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/251c82c88ed24e77/smart-casy-i-braslety/",
    "dnsParent": "Смартфоны и гаджеты",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/af47fe7c3bae7fd7/smartfony-i-gadzety/"
  },
  {
    "slug": "konsoli",
    "name": "Консоли PlayStation",
    "icon": "gamepad",
    "tint": "#e8f4db",
    "description": "Консоли и аксессуары Sony",
    "dnsId": "17a8978216404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8978216404e77/konsoli-playstation/",
    "dnsParent": "ТВ, консоли и аудио",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17a8bfb516404e77/tv-konsoli-i-audio/"
  },
  {
    "slug": "roboty-pylesosy",
    "name": "Роботы-пылесосы",
    "icon": "vacuum",
    "tint": "#f2ece2",
    "description": "Сухая и влажная уборка дома",
    "dnsId": "17a8face16404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8face16404e77/roboty-pylesosy/",
    "dnsParent": "Бытовая техника",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/17a8e9b716404e77/bytovaa-tehnika/"
  },
  {
    "slug": "routery",
    "name": "Роутеры Wi-Fi",
    "icon": "router",
    "tint": "#e0f0ff",
    "description": "Wi-Fi 6 и домашняя сеть",
    "dnsId": "17a8aa1c16404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8aa1c16404e77/routery-wi-fi/",
    "dnsParent": "Сетевое оборудование",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/03d800b1b7df14a9/setevoe-oborudovanie/"
  },
  {
    "slug": "kofemashiny",
    "name": "Кофемашины",
    "icon": "coffee",
    "tint": "#f7e8dc",
    "description": "Автоматические кофемашины для дома",
    "dnsId": "17a8c93a16404e77",
    "dnsUrl": "https://www.dns-shop.ru/catalog/17a8c93a16404e77/kofemasiny-avtomaticeskie/",
    "dnsParent": "Техника для кухни",
    "dnsParentUrl": "https://www.dns-shop.ru/catalog/e3d826d63bb17fd7/tehnika-dla-kuhni/"
  }
];

  const PRODUCTS = [
  {
    "id": "apple-iphone-15-128-gb-chernyy",
    "category": "smartfony",
    "title": "Apple iPhone 15 128 ГБ",
    "subtitle": "Смартфон · черный",
    "specs": [
      "Дисплей: 6.1\", 2556x1179, Super Retina XDR…",
      "Связь: 3G, 4G, 5G, eSIM, Nano-SIM",
      "Процессор: Apple A16 Bionic, 6 x 3.46 ГГц"
    ],
    "specPairs": [
      [
        "Дисплей",
        "6.1\", 2556x1179, Super Retina XDR, 60 Гц"
      ],
      [
        "Связь",
        "3G, 4G, 5G, eSIM, Nano-SIM"
      ],
      [
        "Процессор",
        "Apple A16 Bionic, 6 x 3.46 ГГц"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "6 ГБ / 128 ГБ"
      ],
      [
        "Камера",
        "48+12 Мп"
      ]
    ],
    "rating": 4.83,
    "reviews": 4900,
    "price": 62999,
    "hit": true,
    "image": "assets/img/products/apple-iphone-15-128-gb-chernyy.webp",
    "imageFit": "contain",
    "description": "Apple iPhone 15 128 ГБ — смартфон из каталога DNS. Дисплей — 6.1\", 2556x1179, Super Retina XDR, 60 Гц; связь — 3G, 4G, 5G, eSIM, Nano-SIM; процессор — Apple A16 Bionic, 6 x 3.46 ГГц; память (озу/пзу) — 6 ГБ / 128 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "00eb38374882ed20",
    "dnsUrl": "https://www.dns-shop.ru/product/00eb38374882ed20/61-smartfon-apple-iphone-15-128-gb-cernyj/",
    "source": "dns"
  },
  {
    "id": "apple-iphone-17-pro-256-gb-serebristyy",
    "category": "smartfony",
    "title": "Apple iPhone 17 Pro 256 ГБ",
    "subtitle": "Смартфон · серебристый",
    "specs": [
      "Дисплей: 6.3\", 2622x1206, Super Retina XDR…",
      "Связь: 3G, 4G, 5G, eSIM, Nano-SIM",
      "Процессор: Apple A19 Pro, 6"
    ],
    "specPairs": [
      [
        "Дисплей",
        "6.3\", 2622x1206, Super Retina XDR, 120 Гц"
      ],
      [
        "Связь",
        "3G, 4G, 5G, eSIM, Nano-SIM"
      ],
      [
        "Процессор",
        "Apple A19 Pro, 6"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "12 ГБ / 256 ГБ"
      ],
      [
        "Камера",
        "48+48+48 Мп"
      ]
    ],
    "rating": 4.87,
    "reviews": 2000,
    "price": 125999,
    "hit": false,
    "image": "assets/img/products/apple-iphone-17-pro-256-gb-serebristyy.webp",
    "imageFit": "contain",
    "description": "Apple iPhone 17 Pro 256 ГБ — смартфон из каталога DNS. Дисплей — 6.3\", 2622x1206, Super Retina XDR, 120 Гц; связь — 3G, 4G, 5G, eSIM, Nano-SIM; процессор — Apple A19 Pro, 6; память (озу/пзу) — 12 ГБ / 256 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "00e7b4058dd4d0a4",
    "dnsUrl": "https://www.dns-shop.ru/product/00e7b4058dd4d0a4/63-smartfon-apple-iphone-17-pro-256-gb-serebristyj/",
    "source": "dns"
  },
  {
    "id": "apple-iphone-17-256-gb-chernyy",
    "category": "smartfony",
    "title": "Apple iPhone 17 256 ГБ",
    "subtitle": "Смартфон · черный",
    "specs": [
      "Дисплей: 6.3\", 2622x1206, Super Retina XDR…",
      "Связь: 3G, 4G, 5G, eSIM, Nano-SIM",
      "Процессор: Apple A19, 6"
    ],
    "specPairs": [
      [
        "Дисплей",
        "6.3\", 2622x1206, Super Retina XDR, 120 Гц"
      ],
      [
        "Связь",
        "3G, 4G, 5G, eSIM, Nano-SIM"
      ],
      [
        "Процессор",
        "Apple A19, 6"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "8 ГБ / 256 ГБ"
      ],
      [
        "Камера",
        "48+48 Мп"
      ]
    ],
    "rating": 4.89,
    "reviews": 1900,
    "price": 91999,
    "hit": false,
    "image": "assets/img/products/apple-iphone-17-256-gb-chernyy.webp",
    "imageFit": "contain",
    "description": "Apple iPhone 17 256 ГБ — смартфон из каталога DNS. Дисплей — 6.3\", 2622x1206, Super Retina XDR, 120 Гц; связь — 3G, 4G, 5G, eSIM, Nano-SIM; процессор — Apple A19, 6; память (озу/пзу) — 8 ГБ / 256 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "adda8fcf8dd3d0a4",
    "dnsUrl": "https://www.dns-shop.ru/product/adda8fcf8dd3d0a4/63-smartfon-apple-iphone-17-256-gb-cernyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-redmi-note-15-pro-256-gb-chernyy",
    "category": "smartfony",
    "title": "Xiaomi REDMI Note 15 Pro 256 ГБ",
    "subtitle": "Смартфон · черный",
    "specs": [
      "Дисплей: 6.77\", 2392x1080, AMOLED, 120 Гц",
      "Связь: 3G, 4G, Nano-SIM",
      "Процессор: MediaTek Helio G200 Ultra…"
    ],
    "specPairs": [
      [
        "Дисплей",
        "6.77\", 2392x1080, AMOLED, 120 Гц"
      ],
      [
        "Связь",
        "3G, 4G, Nano-SIM"
      ],
      [
        "Процессор",
        "MediaTek Helio G200 Ultra, 8 x 2.2 ГГц"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "8 ГБ / 256 ГБ"
      ],
      [
        "Камера",
        "200+8 Мп"
      ]
    ],
    "rating": 4.77,
    "reviews": 623,
    "price": 26999,
    "hit": false,
    "image": "assets/img/products/xiaomi-redmi-note-15-pro-256-gb-chernyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi REDMI Note 15 Pro 256 ГБ — смартфон из каталога DNS. Дисплей — 6.77\", 2392x1080, AMOLED, 120 Гц; связь — 3G, 4G, Nano-SIM; процессор — MediaTek Helio G200 Ultra, 8 x 2.2 ГГц; память (озу/пзу) — 8 ГБ / 256 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "2ef73d11b3b7d21a",
    "dnsUrl": "https://www.dns-shop.ru/product/2ef73d11b3b7d21a/677-smartfon-xiaomi-redmi-note-15-pro-256-gb-cernyj/",
    "source": "dns"
  },
  {
    "id": "honor-magicbook-x16-amd-2025-seryy",
    "category": "noutbuki",
    "title": "HONOR MagicBook X16 AMD 2025",
    "subtitle": "Ноутбук · серый",
    "specs": [
      "Процессор: AMD Ryzen 5 6600H (6 x 3.3 ГГц)",
      "Память: ОЗУ/16 ГБ, SSD/512 ГБ",
      "ОС: без ОС"
    ],
    "specPairs": [
      [
        "Процессор",
        "AMD Ryzen 5 6600H (6 x 3.3 ГГц)"
      ],
      [
        "Память",
        "ОЗУ/16 ГБ, SSD/512 ГБ"
      ],
      [
        "ОС",
        "без ОС"
      ],
      [
        "Экран",
        "16\" (1920x1200) IPS"
      ],
      [
        "Емкость аккумулятора",
        "42 Вт*ч"
      ]
    ],
    "rating": 4.82,
    "reviews": 1500,
    "price": 69999,
    "hit": true,
    "image": "assets/img/products/honor-magicbook-x16-amd-2025-seryy.webp",
    "imageFit": "contain",
    "description": "HONOR MagicBook X16 AMD 2025 — ноутбук из каталога DNS. Процессор — AMD Ryzen 5 6600H (6 x 3.3 ГГц); память — ОЗУ/16 ГБ, SSD/512 ГБ; ос — без ОС; экран — 16\" (1920x1200) IPS. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "3497d8af5554d582",
    "dnsUrl": "https://www.dns-shop.ru/product/3497d8af5554d582/16-noutbuk-honor-magicbook-x16-amd-2025-seryj/",
    "source": "dns"
  },
  {
    "id": "honor-magicbook-x16-2025-seryy",
    "category": "noutbuki",
    "title": "HONOR MagicBook X16 2025",
    "subtitle": "Ноутбук · серый",
    "specs": [
      "Процессор: Intel Core i5-13420H (4 x 2.1 ГГц…",
      "Память: ОЗУ/16 ГБ, SSD/512 ГБ",
      "ОС: Windows 11 Home"
    ],
    "specPairs": [
      [
        "Процессор",
        "Intel Core i5-13420H (4 x 2.1 ГГц + 4 x 1.5 ГГц)"
      ],
      [
        "Память",
        "ОЗУ/16 ГБ, SSD/512 ГБ"
      ],
      [
        "ОС",
        "Windows 11 Home"
      ],
      [
        "Экран",
        "16\" (1920x1200) IPS"
      ],
      [
        "Емкость аккумулятора",
        "42 Вт*ч"
      ]
    ],
    "rating": 4.82,
    "reviews": 867,
    "price": 94999,
    "hit": false,
    "image": "assets/img/products/honor-magicbook-x16-2025-seryy.webp",
    "imageFit": "contain",
    "description": "HONOR MagicBook X16 2025 — ноутбук из каталога DNS. Процессор — Intel Core i5-13420H (4 x 2.1 ГГц + 4 x 1.5 ГГц); память — ОЗУ/16 ГБ, SSD/512 ГБ; ос — Windows 11 Home; экран — 16\" (1920x1200) IPS. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "caa518a7b05ed9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/caa518a7b05ed9cb/16-noutbuk-honor-magicbook-x16-2025-seryj/",
    "source": "dns"
  },
  {
    "id": "msi-katana-17-b13ucr-1491xru-chernyy",
    "category": "noutbuki",
    "title": "MSI Katana 17 B13UCR-1491XRU",
    "subtitle": "Ноутбук · черный",
    "specs": [
      "Процессор: Intel Core i5-13420H (4 x 2.1 ГГц…",
      "Память: ОЗУ/16 ГБ, SSD/512 ГБ",
      "Видеокарта: GeForce RTX 3050 для ноутбуков /…"
    ],
    "specPairs": [
      [
        "Процессор",
        "Intel Core i5-13420H (4 x 2.1 ГГц + 4 x 1.5 ГГц)"
      ],
      [
        "Память",
        "ОЗУ/16 ГБ, SSD/512 ГБ"
      ],
      [
        "Видеокарта",
        "GeForce RTX 3050 для ноутбуков / 4 ГБ"
      ],
      [
        "ОС",
        "без ОС"
      ],
      [
        "Экран",
        "17.3\" (1920x1080) IPS"
      ]
    ],
    "rating": 4.86,
    "reviews": 155,
    "price": 109999,
    "hit": false,
    "image": "assets/img/products/msi-katana-17-b13ucr-1491xru-chernyy.webp",
    "imageFit": "contain",
    "description": "MSI Katana 17 B13UCR-1491XRU — ноутбук из каталога DNS. Процессор — Intel Core i5-13420H (4 x 2.1 ГГц + 4 x 1.5 ГГц); память — ОЗУ/16 ГБ, SSD/512 ГБ; видеокарта — GeForce RTX 3050 для ноутбуков / 4 ГБ; ос — без ОС. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "d4645ddc676dd582",
    "dnsUrl": "https://www.dns-shop.ru/product/d4645ddc676dd582/173-noutbuk-msi-katana-17-b13ucr-1491xru-cernyj/",
    "source": "dns"
  },
  {
    "id": "infinix-xbook-b15-bl51a7h-seryy",
    "category": "noutbuki",
    "title": "Infinix XBOOK B15 BL51A7H",
    "subtitle": "Ноутбук · серый",
    "specs": [
      "Процессор: AMD Ryzen 5 7535HS (6 x 3.3 ГГц)",
      "Память: ОЗУ/16 ГБ, SSD/512 ГБ",
      "ОС: без ОС"
    ],
    "specPairs": [
      [
        "Процессор",
        "AMD Ryzen 5 7535HS (6 x 3.3 ГГц)"
      ],
      [
        "Память",
        "ОЗУ/16 ГБ, SSD/512 ГБ"
      ],
      [
        "ОС",
        "без ОС"
      ],
      [
        "Экран",
        "15.6\" (1920x1080) IPS"
      ],
      [
        "Емкость аккумулятора",
        "50 Вт*ч"
      ]
    ],
    "rating": 4.72,
    "reviews": 128,
    "price": 57999,
    "hit": false,
    "image": "assets/img/products/infinix-xbook-b15-bl51a7h-seryy.webp",
    "imageFit": "contain",
    "description": "Infinix XBOOK B15 BL51A7H — ноутбук из каталога DNS. Процессор — AMD Ryzen 5 7535HS (6 x 3.3 ГГц); память — ОЗУ/16 ГБ, SSD/512 ГБ; ос — без ОС; экран — 15.6\" (1920x1080) IPS. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "e6362a481779d582",
    "dnsUrl": "https://www.dns-shop.ru/product/e6362a481779d582/156-noutbuk-infinix-xbook-b15-bl51a7h-seryj/",
    "source": "dns"
  },
  {
    "id": "televizor-aceline-32fen2-chernyy",
    "category": "televizory",
    "title": "Aceline 32FEN2",
    "subtitle": "Телевизор · черный · 81 см диагональ",
    "specs": [
      "Экран: 32\", FullHD, 1920x1080",
      "Тип подсветки LED: Direct LED",
      "Частота обновления экрана: 60 Гц"
    ],
    "specPairs": [
      [
        "Экран",
        "32\", FullHD, 1920x1080"
      ],
      [
        "Тип подсветки LED",
        "Direct LED"
      ],
      [
        "Частота обновления экрана",
        "60 Гц"
      ],
      [
        "Размер VESA",
        "100 x 100"
      ],
      [
        "С подставкой",
        "719 мм х456 мм x150.5 мм"
      ]
    ],
    "rating": 4.69,
    "reviews": 5300,
    "price": 10999,
    "hit": true,
    "image": "assets/img/products/televizor-aceline-32fen2-chernyy.webp",
    "imageFit": "contain",
    "description": "Aceline 32FEN2 — телевизор из каталога DNS. Экран — 32\", FullHD, 1920x1080; тип подсветки led — Direct LED; частота обновления экрана — 60 Гц; размер vesa — 100 x 100. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "3b07a22ef159d582",
    "dnsUrl": "https://www.dns-shop.ru/product/3b07a22ef159d582/32-81-sm-televizor-aceline-32fen2-cernyj/",
    "source": "dns"
  },
  {
    "id": "televizor-xiaomi-tv-a-pro-43-2026-seryy",
    "category": "televizory",
    "title": "Xiaomi TV A Pro 43 2026",
    "subtitle": "Телевизор · серый · 109 см диагональ",
    "specs": [
      "Экран: 43\", 4K UltraHD, 3840x2160, QLED",
      "Тип подсветки LED: Direct LED",
      "Частота обновления экрана: 60 Гц"
    ],
    "specPairs": [
      [
        "Экран",
        "43\", 4K UltraHD, 3840x2160, QLED"
      ],
      [
        "Тип подсветки LED",
        "Direct LED"
      ],
      [
        "Частота обновления экрана",
        "60 Гц"
      ],
      [
        "ОС",
        "Android TV"
      ],
      [
        "Память",
        "оперативная 2 Гб, постоянная 8 Гб"
      ]
    ],
    "rating": 4.66,
    "reviews": 3500,
    "price": 29999,
    "hit": false,
    "image": "assets/img/products/televizor-xiaomi-tv-a-pro-43-2026-seryy.webp",
    "imageFit": "contain",
    "description": "Xiaomi TV A Pro 43 2026 — телевизор из каталога DNS. Экран — 43\", 4K UltraHD, 3840x2160, QLED; тип подсветки led — Direct LED; частота обновления экрана — 60 Гц; ос — Android TV. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "eaf4f0de9d9ad9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/eaf4f0de9d9ad9cb/43-109-sm-televizor-xiaomi-tv-a-pro-43-2026-seryj/",
    "source": "dns"
  },
  {
    "id": "televizor-tcl-43p7l-chernyy",
    "category": "televizory",
    "title": "TCL 43P7L",
    "subtitle": "Телевизор · черный · 108 см диагональ",
    "specs": [
      "Экран: 43\", 4K UltraHD, 3840x2160, QLED",
      "Тип подсветки LED: Direct LED",
      "Частота обновления экрана: 60 Гц"
    ],
    "specPairs": [
      [
        "Экран",
        "43\", 4K UltraHD, 3840x2160, QLED"
      ],
      [
        "Тип подсветки LED",
        "Direct LED"
      ],
      [
        "Частота обновления экрана",
        "60 Гц"
      ],
      [
        "ОС",
        "Google TV"
      ],
      [
        "Память",
        "оперативная 2 Гб, постоянная 16 Гб"
      ]
    ],
    "rating": 4.78,
    "reviews": 335,
    "price": 33499,
    "hit": false,
    "image": "assets/img/products/televizor-tcl-43p7l-chernyy.webp",
    "imageFit": "contain",
    "description": "TCL 43P7L — телевизор из каталога DNS. Экран — 43\", 4K UltraHD, 3840x2160, QLED; тип подсветки led — Direct LED; частота обновления экрана — 60 Гц; ос — Google TV. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "82c2cfd0b2d38b3e",
    "dnsUrl": "https://www.dns-shop.ru/product/82c2cfd0b2d38b3e/43-108-sm-televizor-tcl-43p7l-cernyj/",
    "source": "dns"
  },
  {
    "id": "televizor-hisense-43e7s-chernyy",
    "category": "televizory",
    "title": "Hisense 43E7S",
    "subtitle": "Телевизор · черный · 108 см диагональ",
    "specs": [
      "Экран: 43\", 4K UltraHD, 3840x2160, QLED",
      "Тип подсветки LED: Direct LED",
      "Частота обновления экрана: 60 Гц"
    ],
    "specPairs": [
      [
        "Экран",
        "43\", 4K UltraHD, 3840x2160, QLED"
      ],
      [
        "Тип подсветки LED",
        "Direct LED"
      ],
      [
        "Частота обновления экрана",
        "60 Гц"
      ],
      [
        "ОС",
        "HomeOS"
      ],
      [
        "Размер VESA",
        "200 x 300"
      ]
    ],
    "rating": 4.75,
    "reviews": 211,
    "price": 31999,
    "hit": false,
    "image": "assets/img/products/televizor-hisense-43e7s-chernyy.webp",
    "imageFit": "contain",
    "description": "Hisense 43E7S — телевизор из каталога DNS. Экран — 43\", 4K UltraHD, 3840x2160, QLED; тип подсветки led — Direct LED; частота обновления экрана — 60 Гц; ос — HomeOS. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "717a77a32fd5b64f",
    "dnsUrl": "https://www.dns-shop.ru/product/717a77a32fd5b64f/43-108-sm-televizor-hisense-43e7s-cernyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-redmi-buds-6-play-chernyy-2024",
    "category": "naushniki",
    "title": "Xiaomi Redmi Buds 6 Play черный 2024",
    "subtitle": "TWS-наушники",
    "specs": [
      "Тип конструкции: внутриканальные",
      "Тип соединения: Bluetooth 5.4",
      "Время работы: до 7.5 ч"
    ],
    "specPairs": [
      [
        "Тип конструкции",
        "внутриканальные"
      ],
      [
        "Тип соединения",
        "Bluetooth 5.4"
      ],
      [
        "Время работы",
        "до 7.5 ч"
      ],
      [
        "Степень пылевлагозащиты",
        "IPX4"
      ],
      [
        "Диапазон частот",
        "20 Гц - 20000 Гц"
      ]
    ],
    "rating": 4.7,
    "reviews": 5500,
    "price": 999,
    "hit": true,
    "image": "assets/img/products/xiaomi-redmi-buds-6-play-chernyy-2024.webp",
    "imageFit": "contain",
    "description": "Xiaomi Redmi Buds 6 Play черный 2024 — tws-наушники из каталога DNS. Тип конструкции — внутриканальные; тип соединения — Bluetooth 5.4; время работы — до 7.5 ч; степень пылевлагозащиты — IPX4. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "9cf5663a5ab5d21a",
    "dnsUrl": "https://www.dns-shop.ru/product/9cf5663a5ab5d21a/nausniki-tws-xiaomi-redmi-buds-6-play-cernyj-2024/",
    "source": "dns"
  },
  {
    "id": "apple-earpods-belyy-2023",
    "category": "naushniki",
    "title": "Apple EarPods (Type-C) белый 2023",
    "subtitle": "Проводные наушники",
    "specs": [
      "Тип конструкции: вкладыши",
      "Тип соединения: проводной, кабель 1.2 м",
      "Диапазон частот: 20 Гц - 20000 Гц"
    ],
    "specPairs": [
      [
        "Тип конструкции",
        "вкладыши"
      ],
      [
        "Тип соединения",
        "проводной, кабель 1.2 м"
      ],
      [
        "Диапазон частот",
        "20 Гц - 20000 Гц"
      ],
      [
        "Сопротивление",
        "16Ω"
      ]
    ],
    "rating": 4.85,
    "reviews": 2000,
    "price": 3199,
    "hit": false,
    "image": "assets/img/products/apple-earpods-belyy-2023.webp",
    "imageFit": "contain",
    "description": "Apple EarPods (Type-C) белый 2023 — проводные наушники из каталога DNS. Тип конструкции — вкладыши; тип соединения — проводной, кабель 1.2 м; диапазон частот — 20 Гц - 20000 Гц; сопротивление — 16Ω. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "b061094a7fc8d9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/b061094a7fc8d9cb/provodnye-nausniki-apple-earpods-type-c-belyj-2023/",
    "source": "dns"
  },
  {
    "id": "apple-airpods-pro-3-belyy-2025",
    "category": "naushniki",
    "title": "Apple AirPods Pro 3 белый 2025",
    "subtitle": "TWS-наушники",
    "specs": [
      "Тип конструкции: внутриканальные",
      "Тип соединения: Bluetooth 5.3",
      "Активное шумоподавление: есть"
    ],
    "specPairs": [
      [
        "Тип конструкции",
        "внутриканальные"
      ],
      [
        "Тип соединения",
        "Bluetooth 5.3"
      ],
      [
        "Активное шумоподавление",
        "есть"
      ],
      [
        "Время работы",
        "до 10 ч"
      ],
      [
        "Степень пылевлагозащиты",
        "IP57"
      ]
    ],
    "rating": 4.91,
    "reviews": 1000,
    "price": 23999,
    "hit": false,
    "image": "assets/img/products/apple-airpods-pro-3-belyy-2025.webp",
    "imageFit": "contain",
    "description": "Apple AirPods Pro 3 белый 2025 — tws-наушники из каталога DNS. Тип конструкции — внутриканальные; тип соединения — Bluetooth 5.3; активное шумоподавление — есть; время работы — до 10 ч. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "2c503f088dfdd21a",
    "dnsUrl": "https://www.dns-shop.ru/product/2c503f088dfdd21a/nausniki-tws-apple-airpods-pro-3-belyj-2025/",
    "source": "dns"
  },
  {
    "id": "xiaomi-redmi-buds-8-lite-chernyy-2025",
    "category": "naushniki",
    "title": "Xiaomi Redmi Buds 8 Lite черный 2025",
    "subtitle": "TWS-наушники",
    "specs": [
      "Тип конструкции: внутриканальные",
      "Тип соединения: Bluetooth 5.4",
      "Активное шумоподавление: есть"
    ],
    "specPairs": [
      [
        "Тип конструкции",
        "внутриканальные"
      ],
      [
        "Тип соединения",
        "Bluetooth 5.4"
      ],
      [
        "Активное шумоподавление",
        "есть"
      ],
      [
        "Время работы",
        "до 8 ч"
      ],
      [
        "Степень пылевлагозащиты",
        "IP54"
      ]
    ],
    "rating": 4.75,
    "reviews": 983,
    "price": 2150,
    "hit": false,
    "image": "assets/img/products/xiaomi-redmi-buds-8-lite-chernyy-2025.webp",
    "imageFit": "contain",
    "description": "Xiaomi Redmi Buds 8 Lite черный 2025 — tws-наушники из каталога DNS. Тип конструкции — внутриканальные; тип соединения — Bluetooth 5.4; активное шумоподавление — есть; время работы — до 8 ч. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "510b3643ce98d9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/510b3643ce98d9cb/nausniki-tws-xiaomi-redmi-buds-8-lite-cernyj-2025/",
    "source": "dns"
  },
  {
    "id": "palit-geforce-rtx-5060-dual",
    "category": "videokarty",
    "title": "Palit GeForce RTX 5060 Dual",
    "subtitle": "Видеокарта · NE75060019P1-GB2063D",
    "specs": [
      "Интерфейс: PCIe 5.0",
      "Видеопамять: 8 ГБ GDDR7",
      "Шина памяти: 128 бит"
    ],
    "specPairs": [
      [
        "Интерфейс",
        "PCIe 5.0"
      ],
      [
        "Видеопамять",
        "8 ГБ GDDR7"
      ],
      [
        "Шина памяти",
        "128 бит"
      ],
      [
        "Видеоразъемы",
        "3 x DisplayPort, HDMI"
      ]
    ],
    "rating": 4.88,
    "reviews": 2500,
    "price": 70999,
    "hit": true,
    "image": "assets/img/products/palit-geforce-rtx-5060-dual.webp",
    "imageFit": "contain",
    "description": "Palit GeForce RTX 5060 Dual — видеокарта из каталога DNS. Интерфейс — PCIe 5.0; видеопамять — 8 ГБ GDDR7; шина памяти — 128 бит; видеоразъемы — 3 x DisplayPort, HDMI. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "701949711f27d9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/701949711f27d9cb/videokarta-palit-geforce-rtx-5060-dual-ne75060019p1-gb2063d/",
    "source": "dns"
  },
  {
    "id": "msi-geforce-rtx-3060-ventus-2x-oc",
    "category": "videokarty",
    "title": "MSI GeForce RTX 3060 VENTUS 2X OC (LHR)",
    "subtitle": "Видеокарта · RTX 3060 VENTUS 2X 12G OC",
    "specs": [
      "Интерфейс: PCIe 4.0",
      "Видеопамять: 12 ГБ GDDR6",
      "Шина памяти: 192 бит"
    ],
    "specPairs": [
      [
        "Интерфейс",
        "PCIe 4.0"
      ],
      [
        "Видеопамять",
        "12 ГБ GDDR6"
      ],
      [
        "Шина памяти",
        "192 бит"
      ],
      [
        "Видеоразъемы",
        "3 x DisplayPort, HDMI"
      ]
    ],
    "rating": 4.87,
    "reviews": 1600,
    "price": 54999,
    "hit": false,
    "image": "assets/img/products/msi-geforce-rtx-3060-ventus-2x-oc.webp",
    "imageFit": "contain",
    "description": "MSI GeForce RTX 3060 VENTUS 2X OC (LHR) — видеокарта из каталога DNS. Интерфейс — PCIe 4.0; видеопамять — 12 ГБ GDDR6; шина памяти — 192 бит; видеоразъемы — 3 x DisplayPort, HDMI. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "55cc9b9165b71b80",
    "dnsUrl": "https://www.dns-shop.ru/product/55cc9b9165b71b80/videokarta-msi-geforce-rtx-3060-ventus-2x-oc-lhr-rtx-3060-ventus-2x-12g-oc/",
    "source": "dns"
  },
  {
    "id": "msi-geforce-rtx-5060-ventus-2x-oc",
    "category": "videokarty",
    "title": "MSI GeForce RTX 5060 VENTUS 2X OC",
    "subtitle": "Видеокарта · RTX 5060 8G VENTUS 2X OC",
    "specs": [
      "Интерфейс: PCIe 5.0",
      "Видеопамять: 8 ГБ GDDR7",
      "Шина памяти: 128 бит"
    ],
    "specPairs": [
      [
        "Интерфейс",
        "PCIe 5.0"
      ],
      [
        "Видеопамять",
        "8 ГБ GDDR7"
      ],
      [
        "Шина памяти",
        "128 бит"
      ],
      [
        "Видеоразъемы",
        "3 x DisplayPort, HDMI"
      ]
    ],
    "rating": 4.86,
    "reviews": 1400,
    "price": 70999,
    "hit": false,
    "image": "assets/img/products/msi-geforce-rtx-5060-ventus-2x-oc.webp",
    "imageFit": "contain",
    "description": "MSI GeForce RTX 5060 VENTUS 2X OC — видеокарта из каталога DNS. Интерфейс — PCIe 5.0; видеопамять — 8 ГБ GDDR7; шина памяти — 128 бит; видеоразъемы — 3 x DisplayPort, HDMI. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "1ae78cdd169ed9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/1ae78cdd169ed9cb/videokarta-msi-geforce-rtx-5060-ventus-2x-oc-rtx-5060-8g-ventus-2x-oc/",
    "source": "dns"
  },
  {
    "id": "gigabyte-geforce-rtx-5060-windforce-max-oc",
    "category": "videokarty",
    "title": "GIGABYTE GeForce RTX 5060 WINDFORCE MAX OC",
    "subtitle": "Видеокарта · GV-N5060WF2MAX OC-8GD",
    "specs": [
      "Интерфейс: PCIe 5.0",
      "Видеопамять: 8 ГБ GDDR7",
      "Шина памяти: 128 бит"
    ],
    "specPairs": [
      [
        "Интерфейс",
        "PCIe 5.0"
      ],
      [
        "Видеопамять",
        "8 ГБ GDDR7"
      ],
      [
        "Шина памяти",
        "128 бит"
      ],
      [
        "Видеоразъемы",
        "3 x DisplayPort, HDMI"
      ]
    ],
    "rating": 4.88,
    "reviews": 740,
    "price": 69999,
    "hit": false,
    "image": "assets/img/products/gigabyte-geforce-rtx-5060-windforce-max-oc.webp",
    "imageFit": "contain",
    "description": "GIGABYTE GeForce RTX 5060 WINDFORCE MAX OC — видеокарта из каталога DNS. Интерфейс — PCIe 5.0; видеопамять — 8 ГБ GDDR7; шина памяти — 128 бит; видеоразъемы — 3 x DisplayPort, HDMI. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "e8a9342d587fd582",
    "dnsUrl": "https://www.dns-shop.ru/product/e8a9342d587fd582/videokarta-gigabyte-geforce-rtx-5060-windforce-max-oc-gv-n5060wf2max-oc-8gd/",
    "source": "dns"
  },
  {
    "id": "ardor-gaming-infinity-pro-aq27h1-chernyy",
    "category": "monitory",
    "title": "ARDOR GAMING INFINITY PRO AQ27H1",
    "subtitle": "Монитор · черный",
    "specs": [
      "Диагональ: 27\"",
      "Разрешение экрана: 2560x1440",
      "Частота обновления экрана: 200 Гц"
    ],
    "specPairs": [
      [
        "Диагональ",
        "27\""
      ],
      [
        "Разрешение экрана",
        "2560x1440"
      ],
      [
        "Частота обновления экрана",
        "200 Гц"
      ],
      [
        "Тип матрицы",
        "IPS (Fast IPS)"
      ]
    ],
    "rating": 4.78,
    "reviews": 2200,
    "price": 16299,
    "hit": true,
    "image": "assets/img/products/ardor-gaming-infinity-pro-aq27h1-chernyy.webp",
    "imageFit": "contain",
    "description": "ARDOR GAMING INFINITY PRO AQ27H1 — монитор из каталога DNS. Диагональ — 27\"; разрешение экрана — 2560x1440; частота обновления экрана — 200 Гц; тип матрицы — IPS (Fast IPS). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "7b1f39f10b79ce2e",
    "dnsUrl": "https://www.dns-shop.ru/product/7b1f39f10b79ce2e/27-monitor-ardor-gaming-infinity-pro-aq27h1-cernyj/",
    "source": "dns"
  },
  {
    "id": "dexp-df22n2s-chernyy",
    "category": "monitory",
    "title": "DEXP DF22N2S",
    "subtitle": "Монитор · черный",
    "specs": [
      "Диагональ: 21.45\"",
      "Разрешение экрана: 1920x1080",
      "Частота обновления экрана: 100 Гц"
    ],
    "specPairs": [
      [
        "Диагональ",
        "21.45\""
      ],
      [
        "Разрешение экрана",
        "1920x1080"
      ],
      [
        "Частота обновления экрана",
        "100 Гц"
      ],
      [
        "Тип матрицы",
        "VA"
      ]
    ],
    "rating": 4.79,
    "reviews": 1200,
    "price": 5599,
    "hit": false,
    "image": "assets/img/products/dexp-df22n2s-chernyy.webp",
    "imageFit": "contain",
    "description": "DEXP DF22N2S — монитор из каталога DNS. Диагональ — 21.45\"; разрешение экрана — 1920x1080; частота обновления экрана — 100 Гц; тип матрицы — VA. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "fe22af7980a0acf4",
    "dnsUrl": "https://www.dns-shop.ru/product/fe22af7980a0acf4/2145-monitor-dexp-df22n2s-cernyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-g27qi-2026-chernyy",
    "category": "monitory",
    "title": "Xiaomi G27Qi 2026",
    "subtitle": "Монитор · черный",
    "specs": [
      "Диагональ: 27\"",
      "Разрешение экрана: 2560x1440",
      "Частота обновления экрана: 200 Гц"
    ],
    "specPairs": [
      [
        "Диагональ",
        "27\""
      ],
      [
        "Разрешение экрана",
        "2560x1440"
      ],
      [
        "Частота обновления экрана",
        "200 Гц"
      ],
      [
        "Тип матрицы",
        "IPS"
      ]
    ],
    "rating": 4.81,
    "reviews": 648,
    "price": 14999,
    "hit": false,
    "image": "assets/img/products/xiaomi-g27qi-2026-chernyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi G27Qi 2026 — монитор из каталога DNS. Диагональ — 27\"; разрешение экрана — 2560x1440; частота обновления экрана — 200 Гц; тип матрицы — IPS. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "f7f76ce3bbb5d582",
    "dnsUrl": "https://www.dns-shop.ru/product/f7f76ce3bbb5d582/27-monitor-xiaomi-g27qi-2026-cernyj/",
    "source": "dns"
  },
  {
    "id": "ardor-gaming-darkstar-af24n1-chernyy",
    "category": "monitory",
    "title": "ARDOR GAMING DARKSTAR AF24N1",
    "subtitle": "Монитор · черный",
    "specs": [
      "Диагональ: 23.8\"",
      "Разрешение экрана: 1920x1080",
      "Частота обновления экрана: 240 Гц"
    ],
    "specPairs": [
      [
        "Диагональ",
        "23.8\""
      ],
      [
        "Разрешение экрана",
        "1920x1080"
      ],
      [
        "Частота обновления экрана",
        "240 Гц"
      ],
      [
        "Тип матрицы",
        "IPS (Fast IPS)"
      ]
    ],
    "rating": 4.75,
    "reviews": 463,
    "price": 10299,
    "hit": false,
    "image": "assets/img/products/ardor-gaming-darkstar-af24n1-chernyy.webp",
    "imageFit": "contain",
    "description": "ARDOR GAMING DARKSTAR AF24N1 — монитор из каталога DNS. Диагональ — 23.8\"; разрешение экрана — 1920x1080; частота обновления экрана — 240 Гц; тип матрицы — IPS (Fast IPS). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "391ef58ad39241db",
    "dnsUrl": "https://www.dns-shop.ru/product/391ef58ad39241db/238-monitor-ardor-gaming-darkstar-af24n1-cernyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-redmi-pad-2-wi-fi-128-gb-chernyy",
    "category": "planshety",
    "title": "Xiaomi REDMI Pad 2 Wi-Fi 128 ГБ",
    "subtitle": "Планшет · черный",
    "specs": [
      "Дисплей: 2560x1600, IPS, 90 Гц",
      "ОС: Android 15.x",
      "Процессор: MediaTek Helio G100 Ultra…"
    ],
    "specPairs": [
      [
        "Дисплей",
        "2560x1600, IPS, 90 Гц"
      ],
      [
        "ОС",
        "Android 15.x"
      ],
      [
        "Процессор",
        "MediaTek Helio G100 Ultra, 8x2.2 ГГц"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "8 ГБ/256 ГБ"
      ],
      [
        "Связь",
        "Wi-Fi 4 (802.11n), 5 (802.11ac)"
      ]
    ],
    "rating": 4.83,
    "reviews": 3100,
    "price": 25999,
    "hit": true,
    "image": "assets/img/products/xiaomi-redmi-pad-2-wi-fi-128-gb-chernyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi REDMI Pad 2 Wi-Fi 128 ГБ — планшет из каталога DNS. Дисплей — 2560x1600, IPS, 90 Гц; ос — Android 15.x; процессор — MediaTek Helio G100 Ultra, 8x2.2 ГГц; память (озу/пзу) — 8 ГБ/256 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "6b6bbfed37a5d0a4",
    "dnsUrl": "https://www.dns-shop.ru/product/6b6bbfed37a5d0a4/11-planset-xiaomi-redmi-pad-2-wi-fi-256-gb-seryj/",
    "source": "dns"
  },
  {
    "id": "apple-ipad-wi-fi-128-gb-serebristyy",
    "category": "planshety",
    "title": "Apple iPad (11th Gen) Wi-Fi 128 ГБ",
    "subtitle": "Планшет · серебристый",
    "specs": [
      "Дисплей: 2360x1640, IPS, 60 Гц",
      "ОС: iPadOS 18",
      "Процессор: Apple A16 Bionic, 5x3.46 ГГц"
    ],
    "specPairs": [
      [
        "Дисплей",
        "2360x1640, IPS, 60 Гц"
      ],
      [
        "ОС",
        "iPadOS 18"
      ],
      [
        "Процессор",
        "Apple A16 Bionic, 5x3.46 ГГц"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "6 ГБ/128 ГБ"
      ],
      [
        "Связь",
        "Wi-Fi 4 (802.11n), 5 (802.11ac), 6 (802.11ax)"
      ]
    ],
    "rating": 4.87,
    "reviews": 1800,
    "price": 48999,
    "hit": false,
    "image": "assets/img/products/apple-ipad-wi-fi-128-gb-serebristyy.webp",
    "imageFit": "contain",
    "description": "Apple iPad (11th Gen) Wi-Fi 128 ГБ — планшет из каталога DNS. Дисплей — 2360x1640, IPS, 60 Гц; ос — iPadOS 18; процессор — Apple A16 Bionic, 5x3.46 ГГц; память (озу/пзу) — 6 ГБ/128 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "b96612c2f97ad21a",
    "dnsUrl": "https://www.dns-shop.ru/product/b96612c2f97ad21a/11-planset-apple-ipad-11th-gen-wi-fi-128-gb-serebristyj/",
    "source": "dns"
  },
  {
    "id": "huawei-matepad-11-5-wi-fi-128-gb-seryy",
    "category": "planshety",
    "title": "HUAWEI MatePad 11.5 (2025) Wi-Fi 128 ГБ",
    "subtitle": "Планшет · серый",
    "specs": [
      "Дисплей: 2456x1600, IPS, 120 Гц",
      "ОС: HarmonyOS 4.3",
      "Процессор: HiSilicon Kirin T82B, 8x2.29 ГГц"
    ],
    "specPairs": [
      [
        "Дисплей",
        "2456x1600, IPS, 120 Гц"
      ],
      [
        "ОС",
        "HarmonyOS 4.3"
      ],
      [
        "Процессор",
        "HiSilicon Kirin T82B, 8x2.29 ГГц"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "8 ГБ/128 ГБ"
      ],
      [
        "Связь",
        "Wi-Fi 4 (802.11n), 5 (802.11ac), 6 (802.11ax)"
      ]
    ],
    "rating": 4.89,
    "reviews": 1200,
    "price": 27799,
    "hit": false,
    "image": "assets/img/products/huawei-matepad-11-5-wi-fi-128-gb-seryy.webp",
    "imageFit": "contain",
    "description": "HUAWEI MatePad 11.5 (2025) Wi-Fi 128 ГБ — планшет из каталога DNS. Дисплей — 2456x1600, IPS, 120 Гц; ос — HarmonyOS 4.3; процессор — HiSilicon Kirin T82B, 8x2.29 ГГц; память (озу/пзу) — 8 ГБ/128 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "ce617ba778ded582",
    "dnsUrl": "https://www.dns-shop.ru/product/ce617ba778ded582/115-planset-huawei-matepad-115-2025-wi-fi-128-gb-seryj/",
    "source": "dns"
  },
  {
    "id": "honor-pad-x9b-max-wi-fi-128-gb-seryy",
    "category": "planshety",
    "title": "HONOR Pad X9b Max Wi-Fi 128 ГБ",
    "subtitle": "Планшет · серый",
    "specs": [
      "Дисплей: 2500х1560, IPS, 120 Гц",
      "ОС: Android 16",
      "Процессор: Qualcomm Snapdragon 6s 4G Gen 2…"
    ],
    "specPairs": [
      [
        "Дисплей",
        "2500х1560, IPS, 120 Гц"
      ],
      [
        "ОС",
        "Android 16"
      ],
      [
        "Процессор",
        "Qualcomm Snapdragon 6s 4G Gen 2, 8x2.9 ГГц"
      ],
      [
        "Память (ОЗУ/ПЗУ)",
        "4 ГБ/128 ГБ"
      ],
      [
        "Связь",
        "Wi-Fi 1 (802.11b), 2 (802.11a), 3 (802.11g), 4 (802.11n)"
      ]
    ],
    "rating": 4.95,
    "reviews": 22,
    "price": 24999,
    "hit": false,
    "image": "assets/img/products/honor-pad-x9b-max-wi-fi-128-gb-seryy.webp",
    "imageFit": "contain",
    "description": "HONOR Pad X9b Max Wi-Fi 128 ГБ — планшет из каталога DNS. Дисплей — 2500х1560, IPS, 120 Гц; ос — Android 16; процессор — Qualcomm Snapdragon 6s 4G Gen 2, 8x2.9 ГГц; память (озу/пзу) — 4 ГБ/128 ГБ. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "a642723b6ed3d9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/a642723b6ed3d9cb/13-planset-honor-pad-x9b-max-wi-fi-128-gb-seryj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-smart-band-10",
    "category": "chasy",
    "title": "Xiaomi Smart Band 10",
    "subtitle": "Фитнес-браслет",
    "specs": [
      "Экран: 1.72\" AMOLED, 520x212",
      "Измерения: количество шагов…",
      "Степень защиты: IP68"
    ],
    "specPairs": [
      [
        "Экран",
        "1.72\" AMOLED, 520x212"
      ],
      [
        "Измерения",
        "количество шагов, продолжительность и качество сна, пройденное расстояние, пульс"
      ],
      [
        "Степень защиты",
        "IP68"
      ],
      [
        "Время работы",
        "504 ч"
      ],
      [
        "Беспроводная связь",
        "Bluetooth"
      ]
    ],
    "rating": 4.87,
    "reviews": 4000,
    "price": 3199,
    "hit": true,
    "image": "assets/img/products/xiaomi-smart-band-10.webp",
    "imageFit": "contain",
    "description": "Xiaomi Smart Band 10 — фитнес-браслет из каталога DNS. Экран — 1.72\" AMOLED, 520x212; измерения — количество шагов, продолжительность и качество сна, пройденное расстояние, пульс; степень защиты — IP68; время работы — 504 ч. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "89ff98e92a35d0a4",
    "dnsUrl": "https://www.dns-shop.ru/product/89ff98e92a35d0a4/fitnes-braslet-xiaomi-smart-band-10/",
    "source": "dns"
  },
  {
    "id": "apple-watch-se-3-40-mm",
    "category": "chasy",
    "title": "Apple Watch SE 3 40 mm",
    "subtitle": "Смарт-часы",
    "specs": [
      "Экран: 1.57\" OLED, 394x324",
      "Измерения: продолжительность и качество сна…",
      "Время работы: 32 ч"
    ],
    "specPairs": [
      [
        "Экран",
        "1.57\" OLED, 394x324"
      ],
      [
        "Измерения",
        "продолжительность и качество сна, пульс, уровень стресса и восстановление"
      ],
      [
        "Время работы",
        "32 ч"
      ],
      [
        "Беспроводная связь",
        "Bluetooth, NFC, Wi-Fi"
      ],
      [
        "Навигация",
        "BeiDou, Galileo, GPS, QZSS"
      ]
    ],
    "rating": 4.92,
    "reviews": 777,
    "price": 25499,
    "hit": false,
    "image": "assets/img/products/apple-watch-se-3-40-mm.webp",
    "imageFit": "contain",
    "description": "Apple Watch SE 3 40 mm — смарт-часы из каталога DNS. Экран — 1.57\" OLED, 394x324; измерения — продолжительность и качество сна, пульс, уровень стресса и восстановление; время работы — 32 ч; беспроводная связь — Bluetooth, NFC, Wi-Fi. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "c8e4f1bf8dfad0a4",
    "dnsUrl": "https://www.dns-shop.ru/product/c8e4f1bf8dfad0a4/smart-casy-apple-watch-se-3-40-mm/",
    "source": "dns"
  },
  {
    "id": "xiaomi-redmi-watch-6-active",
    "category": "chasy",
    "title": "Xiaomi REDMI Watch 6 Active",
    "subtitle": "Смарт-часы",
    "specs": [
      "Экран: 1.85\" AMOLED, 450x390",
      "Измерения: продолжительность и качество сна…",
      "Степень защиты: IP68"
    ],
    "specPairs": [
      [
        "Экран",
        "1.85\" AMOLED, 450x390"
      ],
      [
        "Измерения",
        "продолжительность и качество сна, пульс, уровень кислорода в крови, уровень стресса и восстановление"
      ],
      [
        "Степень защиты",
        "IP68"
      ],
      [
        "Время работы",
        "432 ч"
      ],
      [
        "Беспроводная связь",
        "Bluetooth"
      ]
    ],
    "rating": 4.82,
    "reviews": 105,
    "price": 3199,
    "hit": false,
    "image": "assets/img/products/xiaomi-redmi-watch-6-active.webp",
    "imageFit": "contain",
    "description": "Xiaomi REDMI Watch 6 Active — смарт-часы из каталога DNS. Экран — 1.85\" AMOLED, 450x390; измерения — продолжительность и качество сна, пульс, уровень кислорода в крови, уровень стресса и восстановление; степень защиты — IP68; время работы — 432 ч. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "780813d679acd9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/780813d679acd9cb/smart-casy-xiaomi-redmi-watch-6-active/",
    "source": "dns"
  },
  {
    "id": "huawei-watch-gt-7-pro-46mm",
    "category": "chasy",
    "title": "HUAWEI Watch GT 7 Pro 46mm",
    "subtitle": "Смарт-часы",
    "specs": [
      "Экран: 1.47\" AMOLED, 466×466",
      "Измерения: продолжительность и качество сна…",
      "Степень защиты: IP68, IP69"
    ],
    "specPairs": [
      [
        "Экран",
        "1.47\" AMOLED, 466×466"
      ],
      [
        "Измерения",
        "продолжительность и качество сна, пульс, температура тела, уровень кислорода в крови"
      ],
      [
        "Степень защиты",
        "IP68, IP69"
      ],
      [
        "Время работы",
        "504 ч"
      ],
      [
        "Беспроводная связь",
        "Bluetooth, NFC"
      ]
    ],
    "rating": 4.94,
    "reviews": 51,
    "price": 21899,
    "hit": false,
    "image": "assets/img/products/huawei-watch-gt-7-pro-46mm.webp",
    "imageFit": "contain",
    "description": "HUAWEI Watch GT 7 Pro 46mm — смарт-часы из каталога DNS. Экран — 1.47\" AMOLED, 466×466; измерения — продолжительность и качество сна, пульс, температура тела, уровень кислорода в крови; степень защиты — IP68, IP69; время работы — 504 ч. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "d65156bd9c4fd9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/d65156bd9c4fd9cb/smart-casy-huawei-watch-gt-7-pro-46mm/",
    "source": "dns"
  },
  {
    "id": "playstation-5-slim",
    "category": "konsoli",
    "title": "PlayStation 5 Slim",
    "subtitle": "Игровая консоль",
    "specs": [
      "Встроенная память: 1000 ГБ",
      "Интерфейсы: HDMI 2.1 Wi-Fi 6 (802.11ax)…"
    ],
    "specPairs": [
      [
        "Встроенная память",
        "1000 ГБ"
      ],
      [
        "Интерфейсы",
        "HDMI 2.1 Wi-Fi 6 (802.11ax) Bluetooth 5.1"
      ]
    ],
    "rating": 4.92,
    "reviews": 2800,
    "price": 92999,
    "hit": true,
    "image": "assets/img/products/playstation-5-slim.webp",
    "imageFit": "contain",
    "description": "PlayStation 5 Slim — игровая консоль из каталога DNS. Встроенная память — 1000 ГБ; интерфейсы — HDMI 2.1 Wi-Fi 6 (802.11ax) Bluetooth 5.1. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "2fa72ff1a4e7d582",
    "dnsUrl": "https://www.dns-shop.ru/product/2fa72ff1a4e7d582/igrovaa-konsol-playstation-5-slim/",
    "source": "dns"
  },
  {
    "id": "playstation-5-slim-digital-edition",
    "category": "konsoli",
    "title": "PlayStation 5 Slim Digital Edition",
    "subtitle": "Игровая консоль",
    "specs": [
      "Встроенная память: 825 ГБ",
      "Интерфейсы: HDMI 2.1 Wi-Fi 6 (802.11ax)…"
    ],
    "specPairs": [
      [
        "Встроенная память",
        "825 ГБ"
      ],
      [
        "Интерфейсы",
        "HDMI 2.1 Wi-Fi 6 (802.11ax) Bluetooth 5.1"
      ]
    ],
    "rating": 4.8,
    "reviews": 199,
    "price": 86999,
    "hit": false,
    "image": "assets/img/products/playstation-5-slim-digital-edition.webp",
    "imageFit": "contain",
    "description": "PlayStation 5 Slim Digital Edition — игровая консоль из каталога DNS. Встроенная память — 825 ГБ; интерфейсы — HDMI 2.1 Wi-Fi 6 (802.11ax) Bluetooth 5.1. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "24b43fd00d24d582",
    "dnsUrl": "https://www.dns-shop.ru/product/24b43fd00d24d582/igrovaa-konsol-playstation-5-slim-digital-edition/",
    "source": "dns"
  },
  {
    "id": "playstation-5-pro",
    "category": "konsoli",
    "title": "PlayStation 5 Pro",
    "subtitle": "Игровая консоль",
    "specs": [
      "Встроенная память: 2000 ГБ",
      "Интерфейсы: HDMI 2.1 Wi-Fi 7 (802.11be)"
    ],
    "specPairs": [
      [
        "Встроенная память",
        "2000 ГБ"
      ],
      [
        "Интерфейсы",
        "HDMI 2.1 Wi-Fi 7 (802.11be)"
      ]
    ],
    "rating": 4.41,
    "reviews": 144,
    "price": 189999,
    "hit": false,
    "image": "assets/img/products/playstation-5-pro.webp",
    "imageFit": "contain",
    "description": "PlayStation 5 Pro — игровая консоль из каталога DNS. Встроенная память — 2000 ГБ; интерфейсы — HDMI 2.1 Wi-Fi 7 (802.11be). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "433f048a5ee4d582",
    "dnsUrl": "https://www.dns-shop.ru/product/433f048a5ee4d582/igrovaa-konsol-playstation-5-pro/",
    "source": "dns"
  },
  {
    "id": "xiaomi-robot-vacuum-s40-belyy",
    "category": "roboty-pylesosy",
    "title": "Xiaomi Robot Vacuum S40",
    "subtitle": "Робот-пылесос · белый",
    "specs": [
      "Тип уборки: влажная, сухая",
      "Емкость пылесборника: 0.52 л",
      "Время работы без подзарядки: 180 мин"
    ],
    "specPairs": [
      [
        "Тип уборки",
        "влажная, сухая"
      ],
      [
        "Емкость пылесборника",
        "0.52 л"
      ],
      [
        "Время работы без подзарядки",
        "180 мин"
      ],
      [
        "Построение карты помещения",
        "есть"
      ]
    ],
    "rating": 4.79,
    "reviews": 1500,
    "price": 15999,
    "hit": true,
    "image": "assets/img/products/xiaomi-robot-vacuum-s40-belyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi Robot Vacuum S40 — робот-пылесос из каталога DNS. Тип уборки — влажная, сухая; емкость пылесборника — 0.52 л; время работы без подзарядки — 180 мин; построение карты помещения — есть. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "f192c7d44ffbd582",
    "dnsUrl": "https://www.dns-shop.ru/product/f192c7d44ffbd582/robot-pylesos-xiaomi-robot-vacuum-s40-belyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-robot-vacuum-x20-belyy",
    "category": "roboty-pylesosy",
    "title": "Xiaomi Robot Vacuum X20+",
    "subtitle": "Робот-пылесос · белый",
    "specs": [
      "Тип уборки: влажная, комбинированная, сухая",
      "Емкость пылесборника: 0.35 л",
      "Построение карты помещения: есть"
    ],
    "specPairs": [
      [
        "Тип уборки",
        "влажная, комбинированная, сухая"
      ],
      [
        "Емкость пылесборника",
        "0.35 л"
      ],
      [
        "Построение карты помещения",
        "есть"
      ]
    ],
    "rating": 4.81,
    "reviews": 1400,
    "price": 38999,
    "hit": false,
    "image": "assets/img/products/xiaomi-robot-vacuum-x20-belyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi Robot Vacuum X20+ — робот-пылесос из каталога DNS. Тип уборки — влажная, комбинированная, сухая; емкость пылесборника — 0.35 л; построение карты помещения — есть. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "d01fcd3baf7bed20",
    "dnsUrl": "https://www.dns-shop.ru/product/d01fcd3baf7bed20/robot-pylesos-xiaomi-robot-vacuum-x20-belyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-robot-vacuum-s40s-belyy",
    "category": "roboty-pylesosy",
    "title": "Xiaomi Robot Vacuum S40С",
    "subtitle": "Робот-пылесос · белый",
    "specs": [
      "Тип уборки: влажная, сухая",
      "Емкость пылесборника: 0.52 л",
      "Построение карты помещения: есть"
    ],
    "specPairs": [
      [
        "Тип уборки",
        "влажная, сухая"
      ],
      [
        "Емкость пылесборника",
        "0.52 л"
      ],
      [
        "Построение карты помещения",
        "есть"
      ]
    ],
    "rating": 4.75,
    "reviews": 615,
    "price": 11199,
    "hit": false,
    "image": "assets/img/products/xiaomi-robot-vacuum-s40s-belyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi Robot Vacuum S40С — робот-пылесос из каталога DNS. Тип уборки — влажная, сухая; емкость пылесборника — 0.52 л; построение карты помещения — есть. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "d8218b1024a7d582",
    "dnsUrl": "https://www.dns-shop.ru/product/d8218b1024a7d582/robot-pylesos-xiaomi-robot-vacuum-s40s-belyj/",
    "source": "dns"
  },
  {
    "id": "xiaomi-robot-vacuum-h40-belyy",
    "category": "roboty-pylesosy",
    "title": "Xiaomi Robot Vacuum H40",
    "subtitle": "Робот-пылесос · белый",
    "specs": [
      "Тип уборки: влажная, комбинированная, сухая",
      "Время работы без подзарядки: 180 мин",
      "Построение карты помещения: есть"
    ],
    "specPairs": [
      [
        "Тип уборки",
        "влажная, комбинированная, сухая"
      ],
      [
        "Время работы без подзарядки",
        "180 мин"
      ],
      [
        "Построение карты помещения",
        "есть"
      ]
    ],
    "rating": 4.8,
    "reviews": 334,
    "price": 20399,
    "hit": false,
    "image": "assets/img/products/xiaomi-robot-vacuum-h40-belyy.webp",
    "imageFit": "contain",
    "description": "Xiaomi Robot Vacuum H40 — робот-пылесос из каталога DNS. Тип уборки — влажная, комбинированная, сухая; время работы без подзарядки — 180 мин; построение карты помещения — есть. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "df4ce46a63a7d21a",
    "dnsUrl": "https://www.dns-shop.ru/product/df4ce46a63a7d21a/robot-pylesos-xiaomi-robot-vacuum-h40-belyj/",
    "source": "dns"
  },
  {
    "id": "tp-link-archer-ax1500",
    "category": "routery",
    "title": "TP-Link Archer AX1500",
    "subtitle": "Wi-Fi-роутер",
    "specs": [
      "Количество портов: 1x WAN, 4x LAN",
      "Передача данных: 1000 Мбит/с, 100 Мбит/с",
      "Стандарты Wi-Fi: 4 (802.11n), 5 (802.11ac)…"
    ],
    "specPairs": [
      [
        "Количество портов",
        "1x WAN, 4x LAN"
      ],
      [
        "Передача данных",
        "1000 Мбит/с, 100 Мбит/с"
      ],
      [
        "Стандарты Wi-Fi",
        "4 (802.11n), 5 (802.11ac), 6 (802.11ax)"
      ]
    ],
    "rating": 4.84,
    "reviews": 6600,
    "price": 3999,
    "hit": true,
    "image": "assets/img/products/tp-link-archer-ax1500.webp",
    "imageFit": "contain",
    "description": "TP-Link Archer AX1500 — wi-fi-роутер из каталога DNS. Количество портов — 1x WAN, 4x LAN; передача данных — 1000 Мбит/с, 100 Мбит/с; стандарты wi-fi — 4 (802.11n), 5 (802.11ac), 6 (802.11ax). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "a1ba40ddbebeed20",
    "dnsUrl": "https://www.dns-shop.ru/product/a1ba40ddbebeed20/wi-fi-router-tp-link-archer-ax1500/",
    "source": "dns"
  },
  {
    "id": "tp-link-archer-ax3000",
    "category": "routery",
    "title": "TP-Link Archer AX3000",
    "subtitle": "Wi-Fi-роутер",
    "specs": [
      "Количество портов: 1x WAN, 4x LAN",
      "Передача данных: 100 Мбит/с, 1000 Мбит/с",
      "Стандарты Wi-Fi: 4 (802.11n), 5 (802.11ac)…"
    ],
    "specPairs": [
      [
        "Количество портов",
        "1x WAN, 4x LAN"
      ],
      [
        "Передача данных",
        "100 Мбит/с, 1000 Мбит/с"
      ],
      [
        "Стандарты Wi-Fi",
        "4 (802.11n), 5 (802.11ac), 6 (802.11ax)"
      ]
    ],
    "rating": 4.81,
    "reviews": 2000,
    "price": 4499,
    "hit": false,
    "image": "assets/img/products/tp-link-archer-ax3000.webp",
    "imageFit": "contain",
    "description": "TP-Link Archer AX3000 — wi-fi-роутер из каталога DNS. Количество портов — 1x WAN, 4x LAN; передача данных — 100 Мбит/с, 1000 Мбит/с; стандарты wi-fi — 4 (802.11n), 5 (802.11ac), 6 (802.11ax). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "7e3b8b2f3479d9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/7e3b8b2f3479d9cb/wi-fi-router-tp-link-archer-ax3000/",
    "source": "dns"
  },
  {
    "id": "huawei-wifi-be3-pro-ygjn-be33-20",
    "category": "routery",
    "title": "HUAWEI WiFi BE3 Pro YGJN-BE33-20",
    "subtitle": "Wi-Fi-роутер",
    "specs": [
      "Количество портов: 4x LAN/WAN",
      "Передача данных: 100 Мбит/с, 1000 Мбит/с…",
      "Стандарты Wi-Fi: 4 (802.11n), 5 (802.11ac)…"
    ],
    "specPairs": [
      [
        "Количество портов",
        "4x LAN/WAN"
      ],
      [
        "Передача данных",
        "100 Мбит/с, 1000 Мбит/с, 2500 Мбит/с"
      ],
      [
        "Стандарты Wi-Fi",
        "4 (802.11n), 5 (802.11ac), 6 (802.11ax), 7 (802.11be)"
      ]
    ],
    "rating": 4.79,
    "reviews": 1200,
    "price": 4399,
    "hit": false,
    "image": "assets/img/products/huawei-wifi-be3-pro-ygjn-be33-20.webp",
    "imageFit": "contain",
    "description": "HUAWEI WiFi BE3 Pro YGJN-BE33-20 — wi-fi-роутер из каталога DNS. Количество портов — 4x LAN/WAN; передача данных — 100 Мбит/с, 1000 Мбит/с, 2500 Мбит/с; стандарты wi-fi — 4 (802.11n), 5 (802.11ac), 6 (802.11ax), 7 (802.11be). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "0be3e34741bdd9cb",
    "dnsUrl": "https://www.dns-shop.ru/product/0be3e34741bdd9cb/wi-fi-router-huawei-wifi-be3-pro-ygjn-be33-20/",
    "source": "dns"
  },
  {
    "id": "tp-link-archer-a64",
    "category": "routery",
    "title": "TP-Link Archer A64",
    "subtitle": "Wi-Fi-роутер",
    "specs": [
      "Количество портов: 1x WAN, 4x LAN",
      "Передача данных: 100 Мбит/с, 1000 Мбит/с",
      "Стандарты Wi-Fi: 4 (802.11n), 5 (802.11ac)"
    ],
    "specPairs": [
      [
        "Количество портов",
        "1x WAN, 4x LAN"
      ],
      [
        "Передача данных",
        "100 Мбит/с, 1000 Мбит/с"
      ],
      [
        "Стандарты Wi-Fi",
        "4 (802.11n), 5 (802.11ac)"
      ]
    ],
    "rating": 4.85,
    "reviews": 1100,
    "price": 2950,
    "hit": false,
    "image": "assets/img/products/tp-link-archer-a64.webp",
    "imageFit": "contain",
    "description": "TP-Link Archer A64 — wi-fi-роутер из каталога DNS. Количество портов — 1x WAN, 4x LAN; передача данных — 100 Мбит/с, 1000 Мбит/с; стандарты wi-fi — 4 (802.11n), 5 (802.11ac). Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "c18a4465a12f2ff4",
    "dnsUrl": "https://www.dns-shop.ru/product/c18a4465a12f2ff4/wi-fi-router-tp-link-archer-a64/",
    "source": "dns"
  },
  {
    "id": "philips-ep1220-00-chernyy",
    "category": "kofemashiny",
    "title": "Philips EP1220/00",
    "subtitle": "Кофемашина · черный",
    "specs": [
      "Мощность: 1500 Вт",
      "Объем: 1.8 л",
      "Используемый кофе: зерновой, молотый"
    ],
    "specPairs": [
      [
        "Мощность",
        "1500 Вт"
      ],
      [
        "Объем",
        "1.8 л"
      ],
      [
        "Используемый кофе",
        "зерновой, молотый"
      ]
    ],
    "rating": 4.73,
    "reviews": 1200,
    "price": 25999,
    "hit": true,
    "image": "assets/img/products/philips-ep1220-00-chernyy.webp",
    "imageFit": "contain",
    "description": "Philips EP1220/00 — кофемашина из каталога DNS. Мощность — 1500 Вт; объем — 1.8 л; используемый кофе — зерновой, молотый. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "116e47d53e54fc02",
    "dnsUrl": "https://www.dns-shop.ru/product/116e47d53e54fc02/kofemasina-avtomaticeskaa-philips-ep122000-cernyj/",
    "source": "dns"
  },
  {
    "id": "dexp-dam-157ag-chernyy",
    "category": "kofemashiny",
    "title": "DEXP DAM-157AG",
    "subtitle": "Кофемашина · черный",
    "specs": [
      "Мощность: 1450 Вт",
      "Объем: 1.8 л",
      "Используемый кофе: зерновой, молотый"
    ],
    "specPairs": [
      [
        "Мощность",
        "1450 Вт"
      ],
      [
        "Объем",
        "1.8 л"
      ],
      [
        "Используемый кофе",
        "зерновой, молотый"
      ]
    ],
    "rating": 4.6,
    "reviews": 1000,
    "price": 24499,
    "hit": false,
    "image": "assets/img/products/dexp-dam-157ag-chernyy.webp",
    "imageFit": "contain",
    "description": "DEXP DAM-157AG — кофемашина из каталога DNS. Мощность — 1450 Вт; объем — 1.8 л; используемый кофе — зерновой, молотый. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "bc6e5d0d4543be15",
    "dnsUrl": "https://www.dns-shop.ru/product/bc6e5d0d4543be15/kofemasina-avtomaticeskaa-dexp-dam-157ag-cernyj/",
    "source": "dns"
  },
  {
    "id": "delonghi-magnifica-start-ecam220-60-b-chernyy",
    "category": "kofemashiny",
    "title": "DeLonghi Magnifica Start ECAM220.60.B",
    "subtitle": "Кофемашина · черный",
    "specs": [
      "Мощность: 1450 Вт",
      "Объем: 1.8 л",
      "Используемый кофе: зерновой, молотый"
    ],
    "specPairs": [
      [
        "Мощность",
        "1450 Вт"
      ],
      [
        "Объем",
        "1.8 л"
      ],
      [
        "Используемый кофе",
        "зерновой, молотый"
      ]
    ],
    "rating": 4.74,
    "reviews": 656,
    "price": 34999,
    "hit": false,
    "image": "assets/img/products/delonghi-magnifica-start-ecam220-60-b-chernyy.webp",
    "imageFit": "contain",
    "description": "DeLonghi Magnifica Start ECAM220.60.B — кофемашина из каталога DNS. Мощность — 1450 Вт; объем — 1.8 л; используемый кофе — зерновой, молотый. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "c501550aecb83b82",
    "dnsUrl": "https://www.dns-shop.ru/product/c501550aecb83b82/kofemasina-avtomaticeskaa-delonghi-magnifica-start-ecam22060b-cernyj/",
    "source": "dns"
  },
  {
    "id": "philips-lattego-ep2331-10-chernyy",
    "category": "kofemashiny",
    "title": "Philips LatteGo EP2331/10",
    "subtitle": "Кофемашина · черный",
    "specs": [
      "Мощность: 1500 Вт",
      "Объем: 1.8 л",
      "Используемый кофе: зерновой, молотый"
    ],
    "specPairs": [
      [
        "Мощность",
        "1500 Вт"
      ],
      [
        "Объем",
        "1.8 л"
      ],
      [
        "Используемый кофе",
        "зерновой, молотый"
      ]
    ],
    "rating": 4.84,
    "reviews": 255,
    "price": 32499,
    "hit": false,
    "image": "assets/img/products/philips-lattego-ep2331-10-chernyy.webp",
    "imageFit": "contain",
    "description": "Philips LatteGo EP2331/10 — кофемашина из каталога DNS. Мощность — 1500 Вт; объем — 1.8 л; используемый кофе — зерновой, молотый. Цена и характеристики — по данным DNS на 18.12.2026.",
    "dnsId": "e27713f7b126a48a",
    "dnsUrl": "https://www.dns-shop.ru/product/e27713f7b126a48a/kofemasina-avtomaticeskaa-philips-lattego-ep233110-cernyj/",
    "source": "dns"
  }
];

  /* Остальные товары снимка DNS (assets/js/catalog-extra.js): без дублей по dnsId */
  const EXTRA_PRODUCTS = Array.isArray(window.SHOP_CATALOG_EXTRA) ? window.SHOP_CATALOG_EXTRA : [];
  const curatedDnsIds = new Set(PRODUCTS.map((product) => product.dnsId).filter(Boolean));
  EXTRA_PRODUCTS.forEach((product) => {
    if (!curatedDnsIds.has(product.dnsId)) PRODUCTS.push(product);
  });

  /* Демо-товары разделов «Мебель», «Продукты», «Кафе и рестораны» и маркетплейсов «Техника» (catalog-demo.js):
     здесь достраиваем подзаголовок, характеристики, ссылку на магазин, картинку и предложение */
  const DEMO_GROUP_TITLES = { tehnika: 'Техника', mebel: 'Мебель', eda: 'Продукты', kafe: 'Кафе и рестораны' };
  const DEMO_GRADIENTS = { tehnika: ['#e3eaff', '#c2d4ff'], mebel: ['#f7ebde', '#e6cfb4'], eda: ['#e1f4e7', '#bfe4cb'], kafe: ['#ffe9d6', '#ffd0a8'] };
  /* Демо-магазины без надёжного поиска на сайте: ссылка ведёт в поиск Яндекса по сайту магазина */
  const DEMO_STORE_SITES = { dodo: 'dodopizza.ru', vkusno: 'vkusnoitochka.ru', rostics: 'rostics.ru', tanuki: 'tanuki.ru', yakitoria: 'yakitoria.ru', shoko: 'shoko.ru' };
  function demoImage(emoji, group) {
    const colors = DEMO_GRADIENTS[group] || DEMO_GRADIENTS.tehnika;
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='" + colors[0] + "'/><stop offset='1' stop-color='" + colors[1] + "'/></linearGradient></defs><rect width='320' height='240' rx='26' fill='url(#g)'/><text x='160' y='152' font-size='104' text-anchor='middle'>" + emoji + "</text></svg>";
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  (Array.isArray(window.SHOP_DEMO_PRODUCTS) ? window.SHOP_DEMO_PRODUCTS : []).forEach((product) => {
    const store = STORES.find((item) => item.id === product.storeId) || STORES[0];
    product.subtitle = (DEMO_GROUP_TITLES[product.category] || '') + ' · ' + store.name;
    product.specs = product.specPairs.map((pair) => pair[0] + ': ' + pair[1]);
    if (store.site) {
      product.storeUrl = 'https://yandex.ru/search/?text=' + encodeURIComponent('site:' + store.site + ' ' + product.title);
    } else {
      product.storeUrl = store.searchUrl ? store.searchUrl.replace('{q}', encodeURIComponent(product.title)) : '';
    }
    if (product.category === 'mebel') product.subcategory = furnitureKind(product);
    if (product.category === 'tehnika') product.subcategory = techKind(product);
    product.imageFallback = demoImage(product.emoji, product.category);
    product.image = product.image || product.imageFallback;
    product.imageFit = 'contain';
    product.source = 'demo';
    product.hit = false;
    const siblingMap = { tehnika: ['ozon', 'wb', 'tehnosklad', 'alexpress'], mebel: ['ozon', 'wb', 'tehnosklad'] };
    const siblings = siblingMap[product.category] || [];
    if (siblings.includes(store.id)) {
      const offers = [{ storeId: store.id, price: product.price, delivery: store.delivery, url: product.storeUrl, real: false, demo: true }];
      siblings.forEach((id) => {
        if (id === store.id) return;
        const other = STORES.find((item) => item.id === id);
        if (!other) return;
        const factor = typeof other.demoFactor === 'number' ? other.demoFactor : 1.05;
        offers.push({ storeId: id, price: nicePrice(product.price * factor), delivery: other.delivery, url: null, real: false, demo: true });
      });
      offers.sort((a, b) => a.price - b.price);
      product.offers = offers;
      product.price = offers[0].price;
    } else {
      product.offers = [{ storeId: store.id, price: product.price, delivery: store.delivery, url: product.storeUrl, real: false, demo: true }];
    }
    PRODUCTS.push(product);
  });

  /* Общие товары «Продуктов» и «Кафе и ресторанов»: один товар — предложения нескольких сетей/заведений */
  (Array.isArray(window.SHOP_SHARED_PRODUCTS) ? window.SHOP_SHARED_PRODUCTS : []).forEach((product) => {
    const pairs = product.specPairs || [];
    product.specs = pairs.map((pair) => pair[0] + ': ' + pair[1]);
    const defs = product.category === 'eda' ? FOOD_CATEGORIES : DINING_CATEGORIES;
    const sub = defs.find((item) => item.slug === product.subcategory);
    product.subtitle = (sub ? sub.name : '') + ' · ' + (DEMO_GROUP_TITLES[product.category] || '');
    product.imageFallback = demoImage(product.emoji || '🍽️', product.category);
    product.image = product.image || product.imageFallback;
    product.imageFit = 'contain';
    product.source = 'shared';
    product.hit = false;
    product.offers = (product.offers || []).map((offer) => {
      const store = STORES.find((item) => item.id === offer.storeId) || STORES[0];
      const url = store.site ? 'https://yandex.ru/search/?text=' + encodeURIComponent('site:' + store.site + ' ' + product.title) : '';
      return { storeId: offer.storeId, price: offer.price, delivery: store.delivery, url, real: false, demo: true };
    }).sort((a, b) => a.price - b.price);
    product.price = product.offers.length ? product.offers[0].price : product.price;
    product.storeUrl = product.offers.length ? product.offers[0].url : '';
    PRODUCTS.push(product);
  });

  /* Реальные товары других компаний — Ситилинк и Divan.ru (catalog-real.js) */
  (Array.isArray(window.SHOP_REAL_PRODUCTS) ? window.SHOP_REAL_PRODUCTS : []).forEach((product) => {
    const store = STORES.find((item) => item.id === product.storeId) || STORES[0];
    product.subtitle = product.subtitle || ((DEMO_GROUP_TITLES[product.category] || '') + ' · ' + store.name);
    if (product.category === 'mebel') product.subcategory = furnitureKind(product);
    product.specs = (product.specPairs || []).map((pair) => pair[0] + ': ' + pair[1]);
    product.imageFallback = demoImage(product.emoji || '🛍️', product.category);
    product.image = product.image || product.imageFallback;
    product.imageFit = product.imageFit || 'contain';
    product.source = 'real';
    product.hit = false;
    product.offers = [{ storeId: store.id, price: product.price, delivery: store.delivery, url: product.storeUrl, real: true, demo: false }];
    PRODUCTS.push(product);
  });

  function hashString(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function seeded(value) {
    const x = Math.sin(hashString(value) + 1) * 10000;
    return x - Math.floor(x);
  }

  function nicePrice(value) {
    if (value >= 30000) return Math.max(1000, Math.round(value / 1000) * 1000 - 10);
    if (value >= 10000) return Math.max(1000, Math.round(value / 500) * 500 - 10);
    if (value >= 2000) return Math.max(100, Math.round(value / 100) * 100 - 10);
    return Math.max(10, Math.round(value / 10) * 10 - 1);
  }

  function applyOfferStats(product) {
    product.bestOffer = product.offers[0];
    product.bestStore = STORES.find((store) => store.id === product.bestOffer.storeId);
    product.maxPrice = product.offers[product.offers.length - 1].price;
    product.benefit = product.maxPrice - product.bestOffer.price;
    product.benefitPercent = Math.round((product.benefit / product.maxPrice) * 100);
  }

  PRODUCTS.forEach((product) => {
    if (!product.price) {
      product.offers = [];
      product.bestOffer = null;
      product.bestStore = null;
      product.maxPrice = 0;
      product.benefit = 0;
      product.benefitPercent = 0;
      return;
    }
    if (product.offers && product.offers.length) {
      applyOfferStats(product);
      return;
    }
    const dnsStore = STORES[0];
    const dnsOffer = {
      storeId: dnsStore.id,
      price: product.price,
      delivery: dnsStore.delivery,
      url: product.dnsUrl,
      real: true,
      demo: false
    };
    const demoOffers = STORES.filter((store) => typeof store.demoFactor === 'number').map((store) => {
      const jitter = (seeded(product.id + '|' + store.id) - 0.5) * 0.014;
      const price = Math.max(product.price + 100, nicePrice(product.price * (store.demoFactor + jitter)));
      return {
        storeId: store.id,
        price,
        delivery: store.delivery,
        url: null,
        real: false,
        demo: true
      };
    });
    product.offers = [dnsOffer].concat(demoOffers).sort((a, b) => a.price - b.price);
    applyOfferStats(product);
  });

  const PRODUCT_MAP = Object.fromEntries(PRODUCTS.map((product) => [product.id, product]));
  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.concat(GROUPS).map((category) => [category.slug, category]));
  const STORE_MAP = Object.fromEntries(STORES.map((store) => [store.id, store]));

  window.SHOP = {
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
    SOURCE_URL,
    formatPrice(value) {
      return new Intl.NumberFormat('ru-RU').format(Math.round(value)) + '\u00A0₽';
    },
    formatNumber(value) {
      return new Intl.NumberFormat('ru-RU').format(value);
    },
    formatDate(iso) {
      const parts = String(iso || '').split('-');
      if (parts.length !== 3) return iso || '';
      return parts[2] + '.' + parts[1] + '.' + parts[0];
    },
    categoryCount(slug) {
      if (GROUPS.some((group) => group.slug === slug)) {
        return PRODUCTS.filter((product) => (GROUP_OF_CATEGORY[product.category] || product.category) === slug).length;
      }
      return PRODUCTS.filter((product) => product.category === slug).length;
    },
    findStore(id) {
      return STORE_MAP[id] || STORES[0];
    }
  };
})();
