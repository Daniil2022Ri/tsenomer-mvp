"""Генерация assets/js/data.js из dns-products.json и categories.json."""
import json
import os

BASE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.environ.get("TSENOMER_ROOT") or os.path.abspath(os.path.join(BASE, "..", ".."))
OUT = os.path.join(PROJECT, "assets", "js", "data.js")

products = json.load(open(os.path.join(BASE, 'dns-products.json'), encoding='utf-8'))
cats_raw = json.load(open(os.path.join(BASE, 'categories.json'), encoding='utf-8'))

PARSED_AT = '2026-12-18'

# порядок категорий как в навигации
order = [c['slug'] for c in cats_raw]
products.sort(key=lambda p: (order.index(p['category']), -int(p['hit']), -(p['reviews'] or 0)))

categories = []
for c in cats_raw:
    categories.append({
        'slug': c['slug'],
        'name': c['name'],
        'icon': c['icon'],
        'tint': c['tint'],
        'description': c['description'],
        'dnsId': c['dnsId'],
        'dnsUrl': f"https://www.dns-shop.ru/catalog/{c['dnsId']}/{c['dnsSlug']}/",
        'dnsParent': c['parent'],
        'dnsParentUrl': c['parentUrl'],
    })

products_out = []
for p in products:
    products_out.append({
        'id': p['id'],
        'category': p['category'],
        'title': p['title'],
        'subtitle': p['subtitle'],
        'specs': p['specs'],
        'specPairs': p['specPairs'],
        'rating': p['rating'],
        'reviews': p['reviews'],
        'price': p['price'],
        'hit': p['hit'],
        'image': p['image'],
        'imageFit': p['imageFit'],
        'description': p['description'],
        'dnsId': p['dnsId'],
        'dnsUrl': p['dnsUrl'],
        'source': 'dns',
    })


def js(value):
    return json.dumps(value, ensure_ascii=False, indent=2)


content = f"""/* Ценомер — каталог на данных DNS.
 *
 * Категории и товары спарсены из публичного каталога dns-shop.ru {PARSED_AT}.
 * Для каждого товара реальная цена, рейтинг, число отзывов, характеристики и
 * ссылка на карточку на сайте DNS (поле price / dnsUrl / source: 'dns').
 * Предложения Ozon, WB, Техно Склад и Alexpress — демонстрационные: они
 * детерминированно считаются от реальной цены DNS и помечены demo: true.
 */
(function () {{
  'use strict';

  const PARSED_AT = '{PARSED_AT}';
  const SOURCE_URL = 'https://www.dns-shop.ru/catalog/';

  const STORES = [
    {{ id: 'dns', name: 'DNS', short: 'DNS', mark: 'DNS', delivery: 'Курьер, завтра', color: '#ff6a13', real: true }},
    {{ id: 'ozon', name: 'Ozon', short: 'OZON', mark: 'O', delivery: 'Пункт выдачи, 1–2 дня', color: '#005bff', real: false, demoFactor: 1.052 }},
    {{ id: 'wb', name: 'WB', short: 'WB', mark: 'WB', delivery: 'ПВЗ, 2–3 дня', color: '#e6007e', real: false, demoFactor: 1.081 }},
    {{ id: 'tehnosklad', name: 'Техно Склад', short: 'ТС', mark: 'ТС', delivery: 'Самовывоз, сегодня', color: '#0e7a69', real: false, demoFactor: 1.104 }},
    {{ id: 'alexpress', name: 'Alexpress', short: 'A', mark: 'A', delivery: 'Доставка, 4–7 дней', color: '#e8481c', real: false, demoFactor: 1.031 }}
  ];

  const CATEGORIES = {js(categories)};

  const PRODUCTS = {js(products_out)};

  function hashString(value) {{
    let hash = 2166136261;
    for (let i = 0; i < value.length; i += 1) {{
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }}
    return hash >>> 0;
  }}

  function seeded(value) {{
    const x = Math.sin(hashString(value) + 1) * 10000;
    return x - Math.floor(x);
  }}

  function nicePrice(value) {{
    if (value >= 30000) return Math.max(1000, Math.round(value / 1000) * 1000 - 10);
    if (value >= 10000) return Math.max(1000, Math.round(value / 500) * 500 - 10);
    if (value >= 2000) return Math.max(100, Math.round(value / 100) * 100 - 10);
    return Math.max(10, Math.round(value / 10) * 10 - 1);
  }}

  PRODUCTS.forEach((product) => {{
    const dnsStore = STORES[0];
    const dnsOffer = {{
      storeId: dnsStore.id,
      price: product.price,
      delivery: dnsStore.delivery,
      url: product.dnsUrl,
      real: true,
      demo: false
    }};
    const demoOffers = STORES.slice(1).map((store) => {{
      const jitter = (seeded(product.id + '|' + store.id) - 0.5) * 0.014;
      const price = Math.max(product.price + 100, nicePrice(product.price * (store.demoFactor + jitter)));
      return {{
        storeId: store.id,
        price,
        delivery: store.delivery,
        url: null,
        real: false,
        demo: true
      }};
    }});
    product.offers = [dnsOffer].concat(demoOffers).sort((a, b) => a.price - b.price);

    product.bestOffer = product.offers[0];
    product.bestStore = STORES.find((store) => store.id === product.bestOffer.storeId);
    product.maxPrice = product.offers[product.offers.length - 1].price;
    product.benefit = product.maxPrice - product.bestOffer.price;
    product.benefitPercent = Math.round((product.benefit / product.maxPrice) * 100);
  }});

  const PRODUCT_MAP = Object.fromEntries(PRODUCTS.map((product) => [product.id, product]));
  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((category) => [category.slug, category]));
  const STORE_MAP = Object.fromEntries(STORES.map((store) => [store.id, store]));

  window.SHOP = {{
    STORES,
    CATEGORIES,
    PRODUCTS,
    PRODUCT_MAP,
    CATEGORY_MAP,
    STORE_MAP,
    PARSED_AT,
    SOURCE_URL,
    formatPrice(value) {{
      return new Intl.NumberFormat('ru-RU').format(Math.round(value)) + '\\u00A0₽';
    }},
    formatNumber(value) {{
      return new Intl.NumberFormat('ru-RU').format(value);
    }},
    formatDate(iso) {{
      const parts = String(iso || '').split('-');
      if (parts.length !== 3) return iso || '';
      return parts[2] + '.' + parts[1] + '.' + parts[0];
    }},
    categoryCount(slug) {{
      return PRODUCTS.filter((product) => product.category === slug).length;
    }},
    findStore(id) {{
      return STORE_MAP[id] || STORES[0];
    }}
  }};
}})();
"""

open(OUT, 'w', encoding='utf-8').write(content)
print('written', OUT, len(content), 'bytes;', len(products_out), 'products,', len(categories), 'categories')
