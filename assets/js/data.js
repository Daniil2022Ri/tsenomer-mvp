/* Ценомер — демо-каталог.
 * Данные имитируют результат работы парсера: у каждого товара есть предложения
 * всех пяти магазинов. Цены тестовые и генерируются детерминированно, чтобы
 * демо выглядело одинаково при каждом открытии страницы.
 */
(function () {
  'use strict';

  const STORES = [
    { id: 'dns', name: 'DNS', short: 'DNS', mark: 'DNS', baseFactor: 0.988, delivery: 'Курьер, завтра', color: '#0b6bff' },
    { id: 'ozon', name: 'Ozon', short: 'OZON', mark: 'O', baseFactor: 1.000, delivery: 'Пункт выдачи, 1–2 дня', color: '#005bff' },
    { id: 'wb', name: 'WB', short: 'WB', mark: 'WB', baseFactor: 1.012, delivery: 'ПВЗ, 2–3 дня', color: '#e6007e' },
    { id: 'tehnosklad', name: 'Техно Склад', short: 'ТС', mark: 'ТС', baseFactor: 1.026, delivery: 'Самовывоз, сегодня', color: '#0e7a69' },
    { id: 'alexpress', name: 'Alexpress', short: 'A', mark: 'A', baseFactor: 1.004, delivery: 'Доставка, 4–7 дней', color: '#e8481c' }
  ];

  const CATEGORIES = [
    { slug: 'smartfony', name: 'Смартфоны', icon: 'phone-cat', tint: '#ffe6d4', description: 'Флагманы и доступные модели' },
    { slug: 'noutbuki', name: 'Ноутбуки', icon: 'laptop', tint: '#e1efff', description: 'Для работы, учёбы и игр' },
    { slug: 'televizory', name: 'Телевизоры', icon: 'tv', tint: '#e4f3e8', description: '4K, OLED и Smart TV' },
    { slug: 'naushniki', name: 'Наушники и гарнитура', icon: 'headphones', tint: '#efe5ff', description: 'TWS, полноразмерные, игровые' },
    { slug: 'komplektuyushchie', name: 'Комплектующие для ПК', icon: 'cpu', tint: '#fff0c7', description: 'Видеокарты, процессоры, память' },
    { slug: 'monitory', name: 'Мониторы', icon: 'monitor', tint: '#dff4f4', description: 'Для игр, работы и контента' },
    { slug: 'planshety', name: 'Планшеты', icon: 'tablet', tint: '#ffe3eb', description: 'Для учёбы, кино и творчества' },
    { slug: 'chasy', name: 'Смарт-часы', icon: 'watch', tint: '#e7e8ff', description: 'Умные часы и фитнес-браслеты' },
    { slug: 'konsoli', name: 'Игровые консоли', icon: 'gamepad', tint: '#e4f1d9', description: 'PlayStation, Xbox и аксессуары' },
    { slug: 'bytovaya-tehnika', name: 'Бытовая техника', icon: 'appliance', tint: '#f5e7d6', description: 'Для дома и кухни' }
  ];

  const PRODUCTS = [
    {
      id: 'iphone-15-pro', category: 'smartfony', title: 'Apple iPhone 15 Pro', subtitle: '256 ГБ · Natural Titanium',
      specs: ['6,1″ Super Retina XDR', 'A17 Pro', '48 Мп'], rating: 4.9, reviews: 1284, basePrice: 89990, hit: true,
      image: 'assets/img/products/iphone-15-pro.webp', imageFit: 'contain',
      description: 'Титановый корпус, чип A17 Pro и камера 48 Мп. Компактный флагман, который остаётся актуальным и спустя время.'
    },
    {
      id: 'galaxy-s24-ultra', category: 'smartfony', title: 'Samsung Galaxy S24 Ultra', subtitle: '256 ГБ · Titanium Gray',
      specs: ['6,8″ QHD+ Dynamic AMOLED', 'Snapdragon 8 Gen 3', '200 Мп'], rating: 4.8, reviews: 964, basePrice: 109990, hit: true,
      image: 'assets/img/products/galaxy-s24-ultra.webp', imageFit: 'cover',
      description: 'Большой экран, встроенный S Pen и камера на 200 Мп. Один из самых универсальных Android-флагманов.'
    },
    {
      id: 'xiaomi-14', category: 'smartfony', title: 'Xiaomi 14', subtitle: '256 ГБ · Black',
      specs: ['6,36″ AMOLED 120 Гц', 'Snapdragon 8 Gen 3', 'Leica 50 Мп'], rating: 4.8, reviews: 731, basePrice: 64990,
      image: 'assets/img/products/xiaomi-14.webp', imageFit: 'cover',
      description: 'Компактный флагман с оптикой Leica и быстрой зарядкой 90 Вт. Удачный баланс цены и возможностей.'
    },
    {
      id: 'realme-c35', category: 'smartfony', title: 'realme C35', subtitle: '64 ГБ · Glowing Black',
      specs: ['6,6″ Full HD+', 'Unisoc T616', '5000 мА·ч'], rating: 4.4, reviews: 214, basePrice: 14990,
      image: 'assets/img/products/realme-c35.webp', imageFit: 'contain',
      description: 'Доступный смартфон с крупным экраном и ёмкой батареей. Подойдёт для звонков, мессенджеров и просмотра видео.'
    },
    {
      id: 'macbook-air-15-m4', category: 'noutbuki', title: 'Apple MacBook Air 15 (M4)', subtitle: '16 ГБ · 256 ГБ SSD · Silver',
      specs: ['15,3″ Liquid Retina', 'Apple M4', 'до 18 часов'], rating: 4.9, reviews: 615, basePrice: 119990, hit: true,
      image: 'assets/img/products/macbook-air-15-m4.webp', imageFit: 'cover',
      description: 'Большой и тонкий ноутбук без вентилятора. Хватает зарядки на весь день, а чип M4 легко тянет рабочие задачи.'
    },
    {
      id: 'asus-vivobook-15', category: 'noutbuki', title: 'ASUS Vivobook 15', subtitle: '16 ГБ · 512 ГБ SSD',
      specs: ['15,6″ Full HD', 'AMD Ryzen 5', '16 ГБ RAM'], rating: 4.6, reviews: 387, basePrice: 54990,
      image: 'assets/img/products/asus-vivobook-15.webp', imageFit: 'cover',
      description: 'Практичный ноутбук для учёбы и офиса. Быстрый SSD, достаточный запас памяти и полноценная клавиатура.'
    },
    {
      id: 'huawei-matebook-d16', category: 'noutbuki', title: 'HUAWEI MateBook D 16', subtitle: '16 ГБ · 512 ГБ SSD',
      specs: ['16″ IPS FullView', 'Intel Core i5', '16:10'], rating: 4.7, reviews: 302, basePrice: 62990,
      image: 'assets/img/products/huawei-matebook-d16.webp', imageFit: 'cover',
      description: 'Крупный экран 16:10, тонкие рамки и лёгкий корпус. Удобно работать с таблицами и текстом.'
    },
    {
      id: 'lenovo-yoga-920', category: 'noutbuki', title: 'Lenovo Yoga 920', subtitle: '16 ГБ · 512 ГБ SSD · Touch',
      specs: ['13,9″ 4K IPS', 'Intel Core i7', '360°‑трансформер'], rating: 4.5, reviews: 254, basePrice: 69990,
      image: 'assets/img/products/lenovo-yoga-920.webp', imageFit: 'contain',
      description: 'Тонкий ноутбук-трансформер с сенсорным 4K-экраном и шарниром на 360°. Подходит для работы и творчества.'
    },
    {
      id: 'ipad-air-13-m2', category: 'planshety', title: 'Apple iPad Air 13 (M2)', subtitle: '128 ГБ · Wi‑Fi · Space Gray',
      specs: ['13″ Liquid Retina', 'Apple M2', 'Apple Pencil Pro'], rating: 4.9, reviews: 541, basePrice: 74990, hit: true,
      image: 'assets/img/products/ipad-air-13-m2.webp', imageFit: 'cover',
      description: 'Большой iPad Air с чипом M2. Подходит для рисования, монтажа и работы с документами в дороге.'
    },
    {
      id: 'galaxy-tab-s9', category: 'planshety', title: 'Samsung Galaxy Tab S9', subtitle: '128 ГБ · Wi‑Fi · Graphite',
      specs: ['11″ Dynamic AMOLED 2X', 'Snapdragon 8 Gen 2', 'S Pen в комплекте'], rating: 4.8, reviews: 366, basePrice: 64990,
      image: 'assets/img/products/galaxy-tab-s9.webp', imageFit: 'contain',
      description: 'Яркий AMOLED-экран, защита IP68 и S Pen в комплекте. Отличный планшет для творчества и сериалов.'
    },
    {
      id: 'redmi-pad-pro', category: 'planshety', title: 'Xiaomi Redmi Pad Pro', subtitle: '128 ГБ · Wi‑Fi · Graphite',
      specs: ['12,1″ 2.5K 120 Гц', 'Snapdragon 7s Gen 2', '10000 мА·ч'], rating: 4.7, reviews: 289, basePrice: 27990,
      image: 'assets/img/products/redmi-pad-pro.webp', imageFit: 'cover',
      description: 'Большой экран и батарея на 10 000 мА·ч за разумные деньги. Хороший вариант для учёбы и кино.'
    },
    {
      id: 'huawei-matepad-pro-11', category: 'planshety', title: 'HUAWEI MatePad Pro 11', subtitle: '128 ГБ · Wi‑Fi · Blue',
      specs: ['11″ OLED 120 Гц', 'Snapdragon 888', 'HarmonyOS'], rating: 4.7, reviews: 214, basePrice: 49990,
      image: 'assets/img/products/huawei-matepad-pro-11.webp', imageFit: 'cover',
      description: 'Тонкий планшет с OLED-экраном и поддержкой стилуса. Удобен для заметок и лёгкой работы с графикой.'
    },
    {
      id: 'samsung-qe55q60d', category: 'televizory', title: 'Samsung QE55Q60D', subtitle: '55″ · QLED 4K · Smart TV',
      specs: ['4K QLED', 'Quantum HDR', 'Tizen OS'], rating: 4.8, reviews: 643, basePrice: 69990, hit: true,
      image: 'assets/img/products/samsung-qe55q60d.webp', imageFit: 'cover',
      description: 'QLED-телевизор с яркой картинкой и удобной системой Tizen. Хорошо подходит для светлой гостиной.'
    },
    {
      id: 'lg-oled55c4', category: 'televizory', title: 'LG OLED55C4', subtitle: '55″ · OLED evo 4K · webOS',
      specs: ['OLED evo', '120 Гц', '4× HDMI 2.1'], rating: 4.9, reviews: 511, basePrice: 119990, hit: true,
      image: 'assets/img/products/lg-oled55c4.webp', imageFit: 'cover',
      description: 'Идеальный чёрный, точные цвета и игровые возможности HDMI 2.1. Один из лучших телевизоров для кино и консолей.'
    },
    {
      id: 'hisense-50e7kq', category: 'televizory', title: 'Hisense 50E7KQ', subtitle: '50″ · QLED 4K · VIDAA',
      specs: ['4K QLED', 'Dolby Vision', '60 Гц'], rating: 4.6, reviews: 327, basePrice: 39990,
      image: 'assets/img/products/hisense-50e7kq.webp', imageFit: 'cover',
      description: 'Недорогой QLED с поддержкой Dolby Vision. Достойная картинка за свои деньги для спальни или дачи.'
    },
    {
      id: 'tcl-65c655', category: 'televizory', title: 'TCL 65C655', subtitle: '65″ · QLED 4K · Google TV',
      specs: ['4K QLED', '144 Гц', 'Google TV'], rating: 4.7, reviews: 401, basePrice: 59990,
      image: 'assets/img/products/tcl-65c655.webp', imageFit: 'cover',
      description: 'Большая диагональ, Game Accelerator 144 Гц и Google TV. Хороший выбор для просторной комнаты.'
    },
    {
      id: 'airpods-pro-2', category: 'naushniki', title: 'Apple AirPods Pro 2', subtitle: 'USB‑C · MagSafe‑кейс',
      specs: ['Активное шумоподавление', 'до 6 часов', 'Pro 2'], rating: 4.9, reviews: 1842, basePrice: 21990, hit: true,
      image: 'assets/img/products/airpods-pro-2.webp', imageFit: 'contain',
      description: 'Лучшее шумоподавление в классе TWS, прозрачный режим и удобный кейс с MagSafe. Для iPhone — почти безальтернативный выбор.'
    },
    {
      id: 'jbl-tune-flex', category: 'naushniki', title: 'JBL Tune Flex', subtitle: 'Black · TWS · ANC',
      specs: ['Активное шумоподавление', 'до 32 часов', 'JBL Pure Bass'], rating: 4.7, reviews: 894, basePrice: 8990, hit: true,
      image: 'assets/img/products/jbl-tune-flex.webp', imageFit: 'contain',
      description: 'Беспроводные TWS-наушники с шумоподавлением и фирменным басом JBL. Долгая автономность и компактный зарядный кейс.'
    },
    {
      id: 'airpods-max', category: 'naushniki', title: 'Apple AirPods Max', subtitle: 'Silver · Lightning',
      specs: ['Адаптивное шумоподавление', 'до 20 часов', 'Пространственное аудио'], rating: 4.7, reviews: 682, basePrice: 44990,
      image: 'assets/img/products/airpods-max.webp', imageFit: 'contain',
      description: 'Премиальные полноразмерные наушники Apple. Алюминиевые чашки, плотный бас и глубокое погружение в музыку.'
    },
    {
      id: 'beats-flex', category: 'naushniki', title: 'Beats Flex', subtitle: 'Black · Wireless',
      specs: ['до 12 часов', 'W1‑чип', 'Магнитные амбушюры'], rating: 4.5, reviews: 713, basePrice: 6990,
      image: 'assets/img/products/beats-flex.webp', imageFit: 'contain',
      description: 'Лёгкие беспроводные наушники для спорта и повседневной носки. Быстро подключаются к устройствам Apple.'
    },
    {
      id: 'rtx-4070-super', category: 'komplektuyushchie', title: 'GeForce RTX 4070 SUPER', subtitle: '12 ГБ GDDR6X · OC',
      specs: ['12 ГБ GDDR6X', 'DLSS 3', 'PCIe 4.0'], rating: 4.9, reviews: 587, basePrice: 64990, hit: true,
      image: 'assets/img/products/rtx-4070-super.webp', imageFit: 'contain',
      description: 'Видеокарта для комфортных игр в 1440p с трассировкой лучей. Хороший запас производительности и низкое энергопотребление.'
    },
    {
      id: 'ryzen-7-7800x3d', category: 'komplektuyushchie', title: 'AMD Ryzen 7 7800X3D', subtitle: '8 ядер · AM5',
      specs: ['8 ядер / 16 потоков', 'до 5,0 ГГц', '3D V‑Cache 96 МБ'], rating: 4.9, reviews: 643, basePrice: 32990, hit: true,
      image: 'assets/img/products/ryzen-7-7800x3d.webp', imageFit: 'cover',
      description: 'Один из лучших игровых процессоров: большой кэш 3D V-Cache и умеренное тепловыделение. Требует плату AM5 и охлаждение.'
    },
    {
      id: 'kingston-fury-impact-32', category: 'komplektuyushchie', title: 'Kingston FURY Impact 32 ГБ', subtitle: 'DDR5‑5600 · 2×16 ГБ · SO‑DIMM',
      specs: ['32 ГБ (2×16)', 'DDR5‑5600', 'CL40'], rating: 4.8, reviews: 274, basePrice: 9990,
      image: 'assets/img/products/kingston-fury-impact-32.webp', imageFit: 'contain',
      description: 'Быстрый комплект памяти для ноутбуков и мини‑ПК. Простое обновление без сложной настройки.'
    },
    {
      id: 'samsung-980-pro', category: 'komplektuyushchie', title: 'Samsung 980 PRO 1 ТБ', subtitle: 'NVMe M.2 · PCIe 4.0',
      specs: ['1 ТБ', 'до 7000 МБ/с', 'M.2 2280'], rating: 4.9, reviews: 812, basePrice: 9990,
      image: 'assets/img/products/samsung-980-pro.webp', imageFit: 'contain',
      description: 'Быстрый NVMe-накопитель для системы и игр. Отличная скорость чтения и пятилетняя гарантия.'
    },
    {
      id: 'lg-ultragear-27gp850', category: 'monitory', title: 'LG UltraGear 27GP850', subtitle: '27″ · QHD · 165 Гц',
      specs: ['27″ Nano IPS', 'QHD 2560×1440', '165 Гц / 1 мс'], rating: 4.8, reviews: 439, basePrice: 34990,
      image: 'assets/img/products/lg-ultragear-27gp850.webp', imageFit: 'contain',
      description: 'Быстрый игровой монитор с точной цветопередачей. Подходит и для соревновательных игр, и для работы с фото.'
    },
    {
      id: 'samsung-odyssey-g5', category: 'monitory', title: 'Samsung Odyssey G5 27″', subtitle: 'QHD · 165 Гц · изогнутый',
      specs: ['27″ VA 1000R', 'QHD 2560×1440', '165 Гц / 1 мс'], rating: 4.6, reviews: 523, basePrice: 24990,
      image: 'assets/img/products/samsung-odyssey-g5.webp', imageFit: 'contain',
      description: 'Изогнутый игровой монитор с высокой частотой обновления. Погружает в происходящее и стоит разумных денег.'
    },
    {
      id: 'dell-p2422h', category: 'monitory', title: 'Dell P2422H', subtitle: '23,8″ · Full HD · IPS',
      specs: ['23,8″ IPS', '1920×1080', 'DisplayPort / HDMI'], rating: 4.7, reviews: 318, basePrice: 19990,
      image: 'assets/img/products/dell-p2422h.webp', imageFit: 'contain',
      description: 'Офисный монитор с регулируемой подставкой и комфортным покрытием экрана. Надёжный вариант для работы.'
    },
    {
      id: 'msi-g272qpf', category: 'monitory', title: 'MSI G272QPF', subtitle: '27″ · QHD · 170 Гц',
      specs: ['27″ Rapid IPS', 'QHD 2560×1440', '170 Гц / 1 мс'], rating: 4.7, reviews: 287, basePrice: 27990,
      image: 'assets/img/products/msi-g272qpf.webp', imageFit: 'contain',
      description: 'Игровой монитор с быстрой IPS-матрицей и тонкими рамками. Хороший баланс цены и характеристик.'
    },
    {
      id: 'apple-watch-s9', category: 'chasy', title: 'Apple Watch Series 9', subtitle: '41 мм · Aluminium · Midnight',
      specs: ['Always‑On Retina', 'ECG и пульсометр', 'до 18 часов'], rating: 4.8, reviews: 716, basePrice: 32990, hit: true,
      image: 'assets/img/products/apple-watch-s9.webp', imageFit: 'contain',
      description: 'Умные часы с ярким экраном, датчиком ЭКГ и удобной интеграцией с iPhone. Отличный помощник для спорта и здоровья.'
    },
    {
      id: 'garmin-forerunner-165', category: 'chasy', title: 'Garmin Forerunner 165', subtitle: 'Black · 43 мм',
      specs: ['AMOLED-экран', 'GPS', 'до 11 дней'], rating: 4.7, reviews: 291, basePrice: 24990,
      image: 'assets/img/products/garmin-forerunner-165.webp', imageFit: 'contain',
      description: 'Беговые часы с GPS и ярким AMOLED-экраном. Долгая автономность и подробная статистика тренировок.'
    },
    {
      id: 'xiaomi-band-8', category: 'chasy', title: 'Xiaomi Smart Band 8', subtitle: 'Black · 1,62″ AMOLED',
      specs: ['1,62″ AMOLED', 'до 16 дней', '100+ режимов'], rating: 4.7, reviews: 951, basePrice: 3490,
      image: 'assets/img/products/xiaomi-band-8.webp', imageFit: 'contain',
      description: 'Лёгкий фитнес-браслет с ярким экраном и долгой автономностью. Следит за сном, пульсом и активностью.'
    },
    {
      id: 'apple-watch-ultra-2', category: 'chasy', title: 'Apple Watch Ultra 2', subtitle: '49 мм · Titanium · GPS + Cellular',
      specs: ['Always‑On Retina', 'Титановый корпус', 'до 36 часов'], rating: 4.8, reviews: 281, basePrice: 79990, hit: true,
      image: 'assets/img/products/apple-watch-ultra-2.webp', imageFit: 'cover',
      description: 'Большие защищённые часы для спорта и путешествий. Яркий экран, титановый корпус и увеличенная автономность.'
    },
    {
      id: 'ps5-slim', category: 'konsoli', title: 'Sony PlayStation 5 Slim', subtitle: '1 ТБ · Digital Edition',
      specs: ['1 ТБ SSD', '4K / 120 Гц', 'DualSense в комплекте'], rating: 4.9, reviews: 1673, basePrice: 59990, hit: true,
      image: 'assets/img/products/ps5-slim.webp', imageFit: 'contain',
      description: 'Компактная версия PlayStation 5 с быстрым SSD и поддержкой 4K/120. Огромная библиотека игр и удобный геймпад.'
    },
    {
      id: 'xbox-series-s', category: 'konsoli', title: 'Xbox Series S', subtitle: '512 ГБ · White',
      specs: ['512 ГБ SSD', '1440p / 120 Гц', 'Quick Resume'], rating: 4.7, reviews: 734, basePrice: 34990,
      image: 'assets/img/products/xbox-series-s.webp', imageFit: 'contain',
      description: 'Самая доступная консоль нового поколения. Быстрая загрузка, Game Pass и компактный корпус.'
    },
    {
      id: 'nintendo-switch-oled', category: 'konsoli', title: 'Nintendo Switch OLED', subtitle: '64 ГБ · White',
      specs: ['7″ OLED-экран', '64 ГБ', 'док-станция в комплекте'], rating: 4.8, reviews: 1094, basePrice: 32990,
      image: 'assets/img/products/nintendo-switch-oled.webp', imageFit: 'contain',
      description: 'Гибридная консоль с ярким OLED-экраном. Играйте на телевизоре или в дороге — с одной и той же библиотекой.'
    },
    {
      id: 'dualsense', category: 'konsoli', title: 'Sony DualSense', subtitle: 'White · для PS5 и PC',
      specs: ['Адаптивные курки', 'Тактильная отдача', 'Встроенный микрофон'], rating: 4.8, reviews: 892, basePrice: 6990,
      image: 'assets/img/products/dualsense.webp', imageFit: 'contain',
      description: 'Беспроводной геймпад с адаптивными курками и тактильной отдачей. Раскрывает новые ощущения от игр на PS5.'
    },
    {
      id: 'dyson-v12', category: 'bytovaya-tehnika', title: 'Dyson V12 Detect Slim', subtitle: 'Беспроводной пылесос',
      specs: ['до 60 минут', 'Лазерная подсветка', '1,5 кг'], rating: 4.8, reviews: 451, basePrice: 49990, hit: true,
      image: 'assets/img/products/dyson-v12.webp', imageFit: 'cover',
      description: 'Лёгкий беспроводной пылесос с лазерной подсветкой пыли и умным режимом. Быстро превращается в ручной.'
    },
    {
      id: 'xiaomi-robot-vacuum-s20', category: 'bytovaya-tehnika', title: 'Xiaomi Robot Vacuum S20+', subtitle: 'Робот‑пылесос с влажной уборкой',
      specs: ['4000 Па', 'Лидар', 'до 180 минут'], rating: 4.7, reviews: 368, basePrice: 29990,
      image: 'assets/img/products/xiaomi-robot-vacuum-s20.webp', imageFit: 'contain',
      description: 'Робот-пылесос с влажной уборкой и лидаром. Строит карту квартиры и возвращается на базу для зарядки.'
    },
    {
      id: 'tefal-easy-fry', category: 'bytovaya-tehnika', title: 'Tefal Easy Fry 4,2 л', subtitle: 'Аэрогриль · 1500 Вт',
      specs: ['4,2 л', '1500 Вт', '8 программ'], rating: 4.6, reviews: 612, basePrice: 9990,
      image: 'assets/img/products/tefal-easy-fry.webp', imageFit: 'contain',
      description: 'Аэрогриль для хрустящей еды без лишнего масла. Вместительная корзина и понятное управление.'
    },
    {
      id: 'delonghi-magnifica-s', category: 'bytovaya-tehnika', title: "De'Longhi Magnifica S", subtitle: 'Автоматическая кофемашина',
      specs: ['15 бар', '2 бункера', 'Капучинатор'], rating: 4.8, reviews: 529, basePrice: 34990,
      image: 'assets/img/products/delonghi-magnifica-s.webp', imageFit: 'cover',
      description: 'Автоматическая кофемашина для эспрессо и капучино. Простая настройка помола и удобная система очистки.'
    }
  ];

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

  PRODUCTS.forEach((product) => {
    const preferred = STORES[hashString(product.id) % STORES.length];
    product.offers = STORES.map((store) => {
      const jitter = (seeded(product.id + '|' + store.id) - 0.5) * 0.018;
      const factor = store.id === preferred.id
        ? 0.948 + jitter
        : store.baseFactor + 0.038 + jitter;
      return {
        storeId: store.id,
        price: nicePrice(product.basePrice * factor),
        delivery: store.delivery
      };
    }).sort((a, b) => a.price - b.price);

    product.bestOffer = product.offers[0];
    product.bestStore = STORES.find((store) => store.id === product.bestOffer.storeId);
    product.maxPrice = product.offers[product.offers.length - 1].price;
    product.benefit = product.maxPrice - product.bestOffer.price;
    product.benefitPercent = Math.round((product.benefit / product.maxPrice) * 100);
  });

  const PRODUCT_MAP = Object.fromEntries(PRODUCTS.map((product) => [product.id, product]));
  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((category) => [category.slug, category]));
  const STORE_MAP = Object.fromEntries(STORES.map((store) => [store.id, store]));

  window.SHOP = {
    STORES,
    CATEGORIES,
    PRODUCTS,
    PRODUCT_MAP,
    CATEGORY_MAP,
    STORE_MAP,
    formatPrice(value) {
      return new Intl.NumberFormat('ru-RU').format(Math.round(value)) + '\u00A0₽';
    },
    formatNumber(value) {
      return new Intl.NumberFormat('ru-RU').format(value);
    },
    categoryCount(slug) {
      return PRODUCTS.filter((product) => product.category === slug).length;
    },
    findStore(id) {
      return STORE_MAP[id] || STORES[0];
    }
  };
})();
