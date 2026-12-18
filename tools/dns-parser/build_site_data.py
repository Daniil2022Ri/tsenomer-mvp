"""Сборка данных для сайта из спарсенных товаров DNS + скачивание фото.

Результат:
  - assets/img/products/<id>.webp  (в проекте)
  - dns-products.json              (промежуточный, для генерации data.js)
"""
import io
import json
import os
import re
import subprocess
import time

from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.environ.get("TSENOMER_ROOT") or os.path.abspath(os.path.join(BASE, "..", ".."))
IMG_DIR = os.path.join(PROJECT, "assets", "img", "products")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
PARSED_AT = "2026-12-18"
PARSED_AT_RU = "18.12.2026"

TRANSLIT = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z',
    'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r',
    'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'sc',
    'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
}

TYPE_PREFIX = {
    'smartfony': (['Смартфон '], 'Смартфон'),
    'noutbuki': (['Ноутбук '], 'Ноутбук'),
    'televizory': (['Телевизор '], 'Телевизор'),
    'naushniki': (['Наушники TWS ', 'Проводные наушники ', 'Наушники '], 'Наушники'),
    'videokarty': (['Видеокарта '], 'Видеокарта'),
    'monitory': (['Монитор '], 'Монитор'),
    'planshety': (['Планшет '], 'Планшет'),
    'chasy': (['Смарт-часы ', 'Фитнес-браслет '], 'Гаджет'),
    'konsoli': (['Игровая консоль '], 'Игровая консоль'),
    'roboty-pylesosy': (['Робот-пылесос '], 'Робот-пылесос'),
    'routery': (['Wi-Fi-роутер '], 'Wi-Fi-роутер'),
    'kofemashiny': (['Кофемашина автоматическая ', 'Кофемашина '], 'Кофемашина'),
}
TYPE_LABEL = {
    'Наушники TWS ': 'TWS-наушники',
    'Проводные наушники ': 'Проводные наушники',
    'Наушники ': 'Наушники',
    'Смарт-часы ': 'Смарт-часы',
    'Фитнес-браслет ': 'Фитнес-браслет',
    'Кофемашина автоматическая ': 'Кофемашина',
}
COLORS = ['черный', 'белый', 'серый', 'серебристый', 'синий', 'зеленый', 'зелёный', 'фиолетовый',
          'голубой', 'бежевый', 'золотой', 'розовый', 'красный', 'оранжевый', 'желтый', 'жёлтый',
          'графит', 'титановый', 'прозрачный', 'бирюзовый', 'бордовый', 'коричневый', 'мятный',
          'лавандовый', 'хаки', 'медный', 'стальной']


def translit(text):
    out = []
    for ch in text.lower():
        if ch in TRANSLIT:
            out.append(TRANSLIT[ch])
        elif re.match(r'[a-z0-9]', ch):
            out.append(ch)
        else:
            out.append('-')
    s = re.sub(r'-+', '-', ''.join(out)).strip('-')
    return s


def make_id(p, used):
    title = p['title']
    raw = title
    for pref, _ in zip(TYPE_PREFIX[p['category']][0], TYPE_PREFIX[p['category']][0]):
        pass
    prefixes, _ = TYPE_PREFIX[p['category']]
    base = title
    for pref in prefixes:
        if base.startswith(pref):
            base = base[len(pref):]
            break
    base = re.sub(r'\([^)]*\)', '', base)
    base = re.sub(r'\[[^\]]*\]', '', base)
    base = re.sub(r'[«»"]', '', base).strip()
    slug = translit(base)
    # убираем хвосты вроде цвета и года через дефис не нужно — оставляем читаемым
    slug = re.sub(r'-+', '-', slug).strip('-')
    if len(slug) > 64:
        slug = slug[:64].rstrip('-')
    if slug in used:
        slug = slug + '-' + p['dnsId'][:4]
    used.add(slug)
    return slug


def clean_title(p):
    title = p['title']
    category = p['category']
    prefixes, type_default = TYPE_PREFIX[category]
    type_label = type_default
    extra = []
    # диагональ телевизора в начале
    m = re.match(r'^\((\d+\s*см)\)\s*', title)
    if m:
        extra.append(m.group(1) + ' диагональ')
        title = title[m.end():]
    # тип
    for pref in prefixes:
        if title.startswith(pref):
            type_label = TYPE_LABEL.get(pref, type_default)
            title = title[len(pref):]
            break
    # коды в скобках
    def cut_brackets(match):
        extra.append(match.group(1).strip())
        return ''
    title = re.sub(r'\s*\[([^\]]+)\]', cut_brackets, title)
    title = re.sub(r'\s+', ' ', title).strip()
    # цвет в конце
    words = title.split(' ')
    if len(words) > 1 and words[-1].lower() in COLORS:
        extra.insert(0, words[-1].lower())
        title = ' '.join(words[:-1])
    # "+ клавиатура + чехол" и прочие длинные хвосты оставляем в названии
    title = title.strip(' ,')
    subtitle_parts = [type_label] + extra
    subtitle = ' · '.join(s for s in subtitle_parts if s)
    return title, subtitle, type_label


def short_value(value, limit=34):
    v = value.strip()
    if len(v) <= limit:
        return v
    cut = v[:limit]
    if ',' in cut[limit // 2:]:
        cut = cut[:cut.rfind(',')]
    elif ' ' in cut[limit // 2:]:
        cut = cut[:cut.rfind(' ')]
    return cut.rstrip(' ,;') + '…'


def build():
    items = json.load(open(os.path.join(BASE, 'selected-enriched.json'), encoding='utf-8'))
    cats = json.load(open(os.path.join(BASE, 'categories.json'), encoding='utf-8'))
    cat_name = {c['slug']: c['name'] for c in cats}
    cat_count = {}
    for p in items:
        cat_count[p['category']] = cat_count.get(p['category'], 0) + 1

    used_ids = set()
    result = []
    os.makedirs(IMG_DIR, exist_ok=True)
    for p in items:
        title, subtitle, type_label = clean_title(p)
        slug = make_id({**p, 'title': p['title']}, used_ids)
        # описание
        pairs = p['specs'][:4]
        spec_text = '; '.join(f"{k.lower()} — {v}" for k, v in pairs)
        head = f"{title} — {type_label.lower()} из каталога DNS."
        if spec_text:
            spec_text = spec_text[0].upper() + spec_text[1:]
            description = f"{head} {spec_text}. Цена и характеристики — по данным DNS на {PARSED_AT_RU}."
        else:
            description = f"{head} Цена и характеристики — по данным DNS на {PARSED_AT_RU}."
        short_specs = [f"{k}: {short_value(v)}" for k, v in p['specs'][:3]]
        prod = {
            'id': slug,
            'category': p['category'],
            'title': title,
            'subtitle': subtitle,
            'specs': short_specs,
            'specPairs': [[k, v] for k, v in p['specs']],
            'rating': p['rating'],
            'reviews': p['reviews'],
            'price': p['price'],
            'hit': False,
            'image': f"assets/img/products/{slug}.webp",
            'imageFit': 'contain',
            'description': description,
            'dnsId': p['dnsId'],
            'dnsUrl': p['url'],
            'dnsCategoryUrl': p['dnsCategoryUrl'],
            'source': 'dns',
        }
        result.append(prod)

    # хиты: по одному самому обсуждаемому товару в каждой категории
    by_cat = {}
    for prod in result:
        by_cat.setdefault(prod['category'], []).append(prod)
    for slug, lst in by_cat.items():
        top = max(lst, key=lambda x: (x['reviews'] or 0) * (x['rating'] or 0))
        top['hit'] = True

    # скачиваем фото
    for p, prod in zip(items, result):
        dest = os.path.join(IMG_DIR, prod['id'] + '.webp')
        if os.path.exists(dest) and os.path.getsize(dest) > 2000:
            continue
        big = p['image']
        tmp = os.path.join(BASE, 'img-tmp.bin')
        for attempt in range(3):
            r = subprocess.run(['curl', '-sSL', '--max-time', '60', '-A', UA, '-e', 'https://www.dns-shop.ru/',
                                '-o', tmp, '-w', '%{http_code}', big], capture_output=True, text=True)
            if r.stdout.strip() == '200':
                break
            time.sleep(3)
        try:
            im = Image.open(tmp)
            if im.mode == 'P':
                im = im.convert('RGBA')
            if im.mode not in ('RGB', 'RGBA'):
                im = im.convert('RGB')
            # апскейл до 400px по большей стороне не делаем — сохраняем родное качество
            im.save(dest, 'WEBP', quality=86, method=6)
            print('img', prod['id'], im.size, im.mode, os.path.getsize(dest), flush=True)
        except Exception as e:
            print('IMG FAIL', prod['id'], e, flush=True)
        time.sleep(0.3)

    json.dump(result, open(os.path.join(BASE, 'dns-products.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('products:', len(result), 'hits:', sum(1 for x in result if x['hit']))


if __name__ == '__main__':
    build()
