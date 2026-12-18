"""Отбор 48 товаров (по 4 на категорию) из распарсенных страниц DNS."""
import json
import os
import re

from parse_dns import parse_page

BASE = os.path.dirname(os.path.abspath(__file__))

CATEGORIES = [
    ("smartfony", "Смартфоны", "17a8a01d16404e77", "smartfony"),
    ("noutbuki", "Ноутбуки", "17a892f816404e77", "noutbuki"),
    ("televizory", "Телевизоры", "17a8ae4916404e77", "televizory"),
    ("naushniki", "Наушники и гарнитуры", "17a9ef1716404e77", "nausniki-i-garnitury"),
    ("videokarty", "Видеокарты", "17a89aab16404e77", "videokarty"),
    ("monitory", "Мониторы", "17a8943716404e77", "monitory"),
    ("planshety", "Планшеты", "17a8a05316404e77", "plansety"),
    ("chasy", "Смарт-часы и браслеты", "251c82c88ed24e77", "smart-casy-i-braslety"),
    ("konsoli", "Консоли PlayStation", "17a8978216404e77", "konsoli-playstation"),
    ("roboty-pylesosy", "Роботы-пылесосы", "17a8face16404e77", "roboty-pylesosy"),
    ("routery", "Роутеры Wi-Fi", "17a8aa1c16404e77", "routery-wi-fi"),
    ("kofemashiny", "Кофемашины", "17a8c93a16404e77", "kofemasiny-avtomaticeskie"),
]

COLORS = ['черный', 'белый', 'серый', 'серебристый', 'синий', 'зеленый', 'зелёный', 'фиолетовый',
         'голубой', 'бежевый', 'золотой', 'розовый', 'красный', 'оранжевый', 'желтый', 'жёлтый',
         'графит', 'титановый', 'темно-серый', 'светло-серый', 'прозрачный', 'бирюзовый', 'бордовый',
         'коричневый', 'мятный', 'лавандовый', 'хаки', 'медный', 'стальной']

# ручные правки выбора, чтобы в категории были разные модели
PICKS = {
    'televizory': ['3b07a22ef159d582', 'eaf4f0de9d9ad9cb', '82c2cfd0b2d38b3e', '717a77a32fd5b64f'],
    'planshety': ['6b6bbfed37a5d0a4', 'b96612c2f97ad21a', 'ce617ba778ded582', 'a642723b6ed3d9cb'],
    'konsoli': ['2fa72ff1a4e7d582', '24b43fd00d24d582', '433f048a5ee4d582'],
}


def model_key(title):
    t = title.lower()
    t = re.sub(r'\b(' + '|'.join(COLORS) + r')\b', '', t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t


def pick(cat_products, limit=4):
    chosen, keys = [], set()
    for p in cat_products:
        k = model_key(p['title'])
        if k in keys:
            continue
        keys.add(k)
        chosen.append(p)
        if len(chosen) >= limit:
            break
    return chosen


if __name__ == '__main__':
    all_selected = []
    seen_ids = set()
    for slug, name, cat_id, cat_slug in CATEGORIES:
        md = open(os.path.join(BASE, f'cat-{slug}.md'), encoding='utf-8').read()
        products = parse_page(md, slug)
        if slug in PICKS:
            by_id = {p['dnsId']: p for p in products}
            chosen = [by_id[i] for i in PICKS[slug] if i in by_id]
        else:
            chosen = pick(products)
        if len(chosen) < 4 and slug not in PICKS:
            # добираем без фильтра дублей, если моделей мало
            for p in products:
                if p not in chosen and len(chosen) < 4:
                    chosen.append(p)
        print(f"{name:26s} из {len(products):2d} выбрано {len(chosen)}")
        for p in chosen:
            if p['dnsId'] in seen_ids:
                continue
            seen_ids.add(p['dnsId'])
            p['categorySlug'] = slug
            p['categoryName'] = name
            p['dnsCategoryId'] = cat_id
            p['dnsCategorySlug'] = cat_slug
            p['dnsCategoryUrl'] = f"https://www.dns-shop.ru/catalog/{cat_id}/{cat_slug}/"
            all_selected.append(p)
            print('   ', p['price'], '|', p['title'], '| r=', p['rating'], p['reviews'])
    json.dump(all_selected, open(os.path.join(BASE, 'selected-raw.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('ИТОГО', len(all_selected), '| без рейтинга:', sum(1 for p in all_selected if not p['rating']))
