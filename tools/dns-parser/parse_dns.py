"""Парсер markdown-выдачи r.jina.ai по страницам каталога DNS -> товары.

Поддерживает два варианта рендера Jina:
  * компактный: [![Image: ALT](img)](product_url) + характеристики + цена
  * полный:     картинка, затем ссылка-заголовок, рейтинг, характеристики, цена
"""
import re
import sys
import json

IMG_LINK = re.compile(
    r'^\[!\[Image \d+: (?P<alt>.+?)\]\((?P<img>https://c\.dns-shop\.ru/[^)\s]+)\)'
    r'.*\]\((?P<url>https://www\.dns-shop\.ru/product/(?:analog/)?(?P<id>[0-9a-f]+)/[^)\s]+)\)\s*$'
)
TITLE_LINK = re.compile(
    r'^\[(?P<title>.+?)\]\((?P<url>https://www\.dns-shop\.ru/product/(?:analog/)?(?P<id>[0-9a-f]+)/[^)\s]+)'
    r'(?:\s+"(?:[^"\\]|\\.)*")?\)\s*$'
)
RATING_LINK = re.compile(r'\[\*\*(?P<rating>\d[.,]\d+)\*\*\|(?P<reviews>[^\]]*?)(?:отзыв[^\]]*)?\]')
RATING_PLAIN = re.compile(r'^\*\*(?P<rating>\d[.,]\d+)\*\*\|(?P<reviews>.*)$')
PRICE_RE = re.compile(r'^(?P<price>[\d\s\u00a0]+)₽\s*$')


def parse_reviews(value):
    v = (value or '').strip().lower().replace(',', '.').replace('\u00a0', '')
    v = re.sub(r'отзыв\w*', '', v).strip()
    if not v:
        return None
    mult = 1
    if v.endswith('k') or v.endswith('к'):
        mult = 1000
        v = v[:-1]
    try:
        return int(round(float(v) * mult))
    except ValueError:
        return None


def parse_page(md, category_slug=None):
    lines = md.replace('\r', '').split('\n')
    products = []
    by_id = {}
    current = None
    pending_key = None
    for raw in lines:
        line = raw.strip()
        if not line:
            continue

        m = IMG_LINK.match(line)
        if m:
            pid = m.group('id')
            cur = by_id.get(pid)
            if cur is None:
                cur = {
                    'dnsId': pid,
                    'url': m.group('url'),
                    'title': '',
                    'subtitle': '',
                    'price': None,
                    'rating': None,
                    'reviews': None,
                    'image': m.group('img'),
                    'specs': [],
                    'category': category_slug,
                    '_alt': m.group('alt'),
                }
                by_id[pid] = cur
                products.append(cur)
            current = cur
            pending_key = None
            continue

        if line.startswith('[![') or line.startswith('!['):
            continue

        if '*   ' in line or line.startswith('* ') or line.startswith('- '):
            # пункты меню/фильтров — не товар
            continue

        tm = TITLE_LINK.match(line)
        if tm:
            pid = tm.group('id')
            if '?opinion' in tm.group('url') or '?communicator' in tm.group('url'):
                continue
            title = tm.group('title').strip()
            if title.startswith('**') and 'отзыв' in title:
                cur = by_id.get(pid)
                if cur is not None and cur['rating'] is None:
                    rp = re.match(r'\*\*(?P<r>\d[.,]\d+)\*\*\|(?P<reviews>.*?)\s*(?:отзыв|$)', title)
                    if rp:
                        cur['rating'] = float(rp.group('r').replace(',', '.'))
                        cur['reviews'] = parse_reviews(rp.group('reviews'))
                continue
            cur = by_id.get(pid)
            if cur is None:
                cur = {
                    'dnsId': pid, 'url': tm.group('url'), 'title': '', 'subtitle': '',
                    'price': None, 'rating': None, 'reviews': None, 'image': '',
                    'specs': [], 'category': category_slug, '_alt': '',
                }
                by_id[pid] = cur
                products.append(cur)
            if ' [' in title and title.endswith(']'):
                k = title.rfind(' [')
                cur['subtitle'] = title[k + 2:-1].strip()
                title = title[:k].strip()
            cur['title'] = title
            current = cur
            pending_key = None
            continue

        if current is None:
            continue

        # рейтинг: либо отдельной строкой, либо в начале строки со ссылками
        rm = RATING_LINK.search(line)
        if rm:
            if current['rating'] is None:
                current['rating'] = float(rm.group('rating').replace(',', '.'))
                current['reviews'] = parse_reviews(rm.group('reviews'))
            continue
        rm = RATING_PLAIN.match(line)
        if rm:
            if current['rating'] is None:
                current['rating'] = float(rm.group('rating').replace(',', '.'))
                current['reviews'] = parse_reviews(rm.group('reviews'))
            continue

        pm = PRICE_RE.match(line)
        if pm:
            digits = re.sub(r'\D', '', pm.group('price'))
            if digits and current['price'] is None:
                current['price'] = int(digits)
            pending_key = None
            continue

        if line.startswith('от ') and '/ мес' in line:
            continue

        # если строка — ссылка на другой товар (без завершающего ")") — пропускаем
        if 'dns-shop.ru/product/' in line and line.startswith('['):
            continue

        if line.endswith(':') and len(line) < 70 and not line.startswith('http'):
            pending_key = line[:-1].strip()
            continue
        if pending_key:
            if not line.startswith('от ') and len(line) < 200:
                current['specs'].append([pending_key, line])
            pending_key = None

    result = []
    for p in products:
        if p['price'] is None:
            continue
        if not p['title']:
            alt = p.pop('_alt', '') or ''
            # ALT: 6.1" Смартфон Apple iPhone 15 128 ГБ черный
            t = alt
            if t.startswith('"') is False:
                pass
            p['title'] = t.strip()
        else:
            p.pop('_alt', None)
        p['title'] = clean_title(p['title'])
        result.append(p)
    return result


def clean_title(title):
    t = re.sub(r'^\d+(?:[.,]\d+)?["″]\s*', '', title.strip())
    return t.strip()


if __name__ == '__main__':
    md = open(sys.argv[1], encoding='utf-8').read()
    for p in parse_page(md, 'test'):
        print(p['price'], '|', p['title'][:70], '|', p['subtitle'][:45], '| r=', p['rating'], p['reviews'],
              '| specs', len(p['specs']), '| img', bool(p['image']))
