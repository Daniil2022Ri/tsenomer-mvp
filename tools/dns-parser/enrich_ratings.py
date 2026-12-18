"""Догрузка рейтингов со страниц товаров DNS (для карточек, где в листинге нет рейтинга)."""
import json
import os
import re
import subprocess
import time

BASE = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
RATE_RE = re.compile(r'\[(\d+(?:[.,]\d+)?)\s+([\d.,]+\s*[kк]?)\s*отзыв')


def parse_reviews(v):
    v = v.replace(' ', '').replace(',', '.').lower()
    mult = 1
    if v.endswith('k') or v.endswith('к'):
        mult = 1000
        v = v[:-1]
    try:
        return int(round(float(v) * mult))
    except ValueError:
        return None


def fetch(url, out_path):
    for attempt in range(3):
        res = subprocess.run(
            ["curl", "-sSL", "--max-time", "120", "-A", UA, "https://r.jina.ai/" + url, "-o", out_path,
             "-w", "%{http_code}"], capture_output=True, text=True)
        code = (res.stdout or "").strip()
        if code == "200" and os.path.exists(out_path) and os.path.getsize(out_path) > 5000:
            return True
        time.sleep(6 * (attempt + 1))
    return False


items = json.load(open(os.path.join(BASE, 'selected-raw.json'), encoding='utf-8'))
todo = [p for p in items if not p.get('rating')]
print('нужно догрузить:', len(todo))
for p in todo:
    out = os.path.join(BASE, 'prod-' + p['dnsId'] + '.md')
    if not (os.path.exists(out) and os.path.getsize(out) > 5000):
        ok = fetch(p['url'], out)
        print('fetch', p['dnsId'], ok, os.path.getsize(out) if os.path.exists(out) else 0, flush=True)
        time.sleep(3)
    md = open(out, encoding='utf-8').read()
    m = RATE_RE.search(md)
    if m:
        p['rating'] = float(m.group(1).replace(',', '.'))
        p['reviews'] = parse_reviews(m.group(2))
        print('   ->', p['rating'], p['reviews'], p['title'][:50], flush=True)
    else:
        print('   !! рейтинг не найден', p['title'][:50], flush=True)

json.dump(items, open(os.path.join(BASE, 'selected-enriched.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('без рейтинга осталось:', sum(1 for p in items if not p.get('rating')))
