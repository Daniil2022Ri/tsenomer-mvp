"""Полный парсер каталога DNS по нашим категориям.

Что делает:
  1. Берёт список категорий из ../categories.json (12 категорий «Ценомер»).
  2. Обходит ВСЕ страницы листинга категории: https://www.dns-shop.ru/catalog/<id>/<slug>/?p=N
     (у DNS пагинация именно ?p=N, 24 товара на страницу; последняя страница видна в HTML
     как «страница N из M»).
  3. Страницы качаются через r.jina.ai с заголовком X-Return-Format: html (прямой доступ
     к dns-shop.ru с этой сети закрыт Qrator), кешируются в cache/<slug>/<N>.html и
     переиспользуются при перезапуске (resume).
  4. HTML разбирается на карточки: название, категория, цена, рейтинг, отзывы, наличие,
     короткие характеристики, фото (URL CDN), ссылка на товар, код DNS.
  5. Всё складывается в SQLite catalog.db (таблицы products, pages) и выгружается
     в export/<slug>.json + export/index.json.

Запуск:
  python crawl.py                       # все категории (докачка с места остановки)
  python crawl.py --category smartfony  # только одна категория
  python crawl.py --export-only         # только выгрузка JSON из базы
  python crawl.py --parse-only          # разобрать уже скачанные страницы из кеша
  python crawl.py --refresh             # перекачать страницы заново
"""
import argparse
import html as htmlmod
import json
import os
import re
import sqlite3
import subprocess
import sys
import time

BASE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(BASE, "cache")
DB_PATH = os.path.join(BASE, "catalog.db")
EXPORT = os.path.join(BASE, "export")
SITE_DIR = os.path.abspath(os.path.join(BASE, "..", "..", "..", "assets", "data", "catalog"))
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
PARSED_AT = "2026-12-18"
MIN_HTML = 60_000          # валидная страница листинга ~400-500 КБ
CHALLENGE_MAX = 20_000     # 6 КБ заглушка Qrator
CARD_SPLIT = re.compile(r'(?=<div id="[^"]+" data-id="product" class="catalog-product )')

NAME_RE = re.compile(
    r'<a class="catalog-product__name[^"]*"\s+href="([^"]+)"[^>]*>(.*?)</a>', re.S)
SPECS_SPAN_RE = re.compile(r'<span class="catalog-product__short-specs">(.*?)</span>', re.S)
PRICE_RE = re.compile(r'<div class="product-buy__price">([^<]+)</div>')
RATING_RE = re.compile(r'class="catalog-product__rating"[^>]*>(.*?)</a>', re.S)
SPEC_RE = re.compile(
    r'catalog-product__spec-label">\s*(.*?)\s*</div>\s*<div class="catalog-product__spec-value"[^>]*>\s*(.*?)\s*</div>', re.S)
IMG_RE = re.compile(r'https://c\.dns-shop\.ru/thumb/[^"\'\s]+')
AVAIL_RE = re.compile(r'class="available[^"]*">\s*([^<]+)')
PAGES_RE = re.compile(r'страница\s+\d+\s+из\s+(\d+)')
GOODS_RE = re.compile(r'(\d[\d\s\u00a0]*)\s*товар')
TAG_RE = re.compile(r'<[^>]+>')


def clean(value):
    text = htmlmod.unescape(TAG_RE.sub(" ", value or ""))
    return re.sub(r"\s+", " ", text.replace("\u00a0", " ")).strip()


def parse_reviews(text):
    m = re.search(r"([\d.,]+)\s*([kк]?)\s*отзыв", text or "")
    if not m:
        return None
    try:
        value = float(m.group(1).replace(",", "."))
    except ValueError:
        return None
    if m.group(2):
        value *= 1000
    return int(round(value))


def parse_page(page_html, category_slug):
    products = []
    for block in CARD_SPLIT.split(page_html):
        if not block.startswith('<div id="') or 'class="catalog-product ' not in block[:400]:
            continue
        nm = NAME_RE.search(block)
        if not nm:
            continue
        href, name_html = nm.group(1), nm.group(2)
        idm = re.search(r"/product/(?:analog/)?([0-9a-f]{16})/", href)
        if not idm:
            continue
        short = SPECS_SPAN_RE.search(name_html)
        short_specs = clean(short.group(1)).strip("[] ") if short else ""
        title = clean(SPECS_SPAN_RE.sub("", name_html))
        title_attr = re.search(r'<a class="catalog-product__name[^"]*"[^>]*title="([^"]+)"', block)
        if not title and title_attr:
            title = clean(title_attr.group(1))
        pm = PRICE_RE.search(block)
        price = int(re.sub(r"\D", "", pm.group(1))) if pm and re.search(r"\d", pm.group(1)) else None
        rating = reviews = None
        rm = RATING_RE.search(block)
        if rm:
            rating_text = rm.group(1)
            rb = re.search(r"<b>\s*([\d.,]+)\s*</b>", rating_text)
            if rb:
                try:
                    rating = float(rb.group(1).replace(",", "."))
                except ValueError:
                    rating = None
            reviews = parse_reviews(clean(rating_text))
        specs = [[clean(k).rstrip(":"), clean(v)] for k, v in SPEC_RE.findall(block)]
        im = IMG_RE.search(block)
        image = im.group(0) if im else ""
        am = AVAIL_RE.search(block)
        avail = clean(am.group(1)) if am else ""
        avail_status = re.search(r'data-avail-status="([^"]+)"', block)
        code = re.search(r'data-code="(\d+)"', block)
        products.append({
            "dns_id": idm.group(1),
            "category": category_slug,
            "title": title,
            "short_specs": short_specs,
            "price": price,
            "rating": rating,
            "reviews": reviews,
            "availability": avail,
            "availability_code": avail_status.group(1) if avail_status else "",
            "specs": specs,
            "image_url": image,
            "url": "https://www.dns-shop.ru" + href if href.startswith("/") else href,
            "dns_code": code.group(1) if code else "",
        })
    return products


def db_connect():
    con = sqlite3.connect(DB_PATH)
    con.execute("""CREATE TABLE IF NOT EXISTS products (
        dns_id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        title TEXT,
        short_specs TEXT,
        price INTEGER,
        rating REAL,
        reviews INTEGER,
        availability TEXT,
        availability_code TEXT,
        specs_json TEXT,
        image_url TEXT,
        url TEXT,
        dns_code TEXT,
        page INTEGER,
        parsed_at TEXT
    )""")
    con.execute("""CREATE TABLE IF NOT EXISTS pages (
        category TEXT NOT NULL,
        page INTEGER NOT NULL,
        total_pages INTEGER,
        goods_count INTEGER,
        products_found INTEGER,
        fetched_at TEXT,
        PRIMARY KEY (category, page)
    )""")
    con.commit()
    return con


def save_page(con, category_slug, page_no, page_html):
    products = parse_page(page_html, category_slug)
    pages_m = PAGES_RE.search(page_html)
    goods_m = GOODS_RE.search(page_html)
    total_pages = int(pages_m.group(1)) if pages_m else None
    goods_count = int(re.sub(r"\D", "", goods_m.group(1))) if goods_m else None
    now = time.strftime("%Y-%m-%d %H:%M:%S")
    for p in products:
        con.execute("""INSERT INTO products (dns_id, category, title, short_specs, price, rating, reviews,
                        availability, availability_code, specs_json, image_url, url, dns_code, page, parsed_at)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                       ON CONFLICT(dns_id) DO UPDATE SET
                        category=excluded.category, title=excluded.title, short_specs=excluded.short_specs,
                        price=excluded.price, rating=excluded.rating, reviews=excluded.reviews,
                        availability=excluded.availability, availability_code=excluded.availability_code,
                        specs_json=excluded.specs_json, image_url=excluded.image_url, url=excluded.url,
                        dns_code=excluded.dns_code, page=excluded.page, parsed_at=excluded.parsed_at""",
                    (p["dns_id"], p["category"], p["title"], p["short_specs"], p["price"], p["rating"],
                     p["reviews"], p["availability"], p["availability_code"],
                     json.dumps(p["specs"], ensure_ascii=False), p["image_url"], p["url"], p["dns_code"],
                     page_no, PARSED_AT))
    con.execute("""INSERT INTO pages (category, page, total_pages, goods_count, products_found, fetched_at)
                   VALUES (?,?,?,?,?,?)
                   ON CONFLICT(category, page) DO UPDATE SET total_pages=excluded.total_pages,
                    goods_count=excluded.goods_count, products_found=excluded.products_found, fetched_at=excluded.fetched_at""",
                (category_slug, page_no, total_pages, goods_count, len(products), now))
    con.commit()
    return products, total_pages, goods_count


def is_valid(page_html):
    return len(page_html) >= MIN_HTML and 'class="catalog-product ' in page_html and "product-buy__price" in page_html


def fetch_html(url, dest, refresh=False, delay=2.0, attempts=5):
    if not refresh and os.path.exists(dest):
        cached = open(dest, encoding="utf-8", errors="ignore").read()
        if is_valid(cached):
            return cached
    err = ""
    # растём паузу: заглушка Qrator обычно означает, что рендерер Jina временно
    # заблокирован DNS, и быстрый ретрай только продлевает блокировку
    waits = [0, 25, 60, 120, 180]
    for attempt in range(1, attempts + 1):
        wait = waits[min(attempt - 1, len(waits) - 1)]
        if wait:
            print(f"    retry {attempt}/{attempts} через {wait} с ({err})", flush=True)
            time.sleep(wait)
        r = subprocess.run(
            ["curl", "-sSL", "--max-time", "120", "-A", UA, "-H", "X-Return-Format: html",
             "https://r.jina.ai/" + url, "-o", dest, "-w", "%{http_code}"],
            capture_output=True, text=True)
        code = (r.stdout or "").strip()
        body = open(dest, encoding="utf-8", errors="ignore").read() if os.path.exists(dest) else ""
        if code == "200" and is_valid(body):
            time.sleep(delay)
            return body
        if code == "200" and 0 < len(body) <= CHALLENGE_MAX:
            # заглушка Qrator: ретраи бессмысленны (блокировка на стороне рендерера),
            # а частые попытки только продлевают бан — выходим сразу
            print(f"    заглушка Qrator ({len(body)} Б) — ретраи не помогут, выхожу", flush=True)
            break
        err = f"http={code} bytes={len(body)}"
    if os.path.exists(dest):
        os.remove(dest)  # не оставляем заглушку в кеше
    return None


def crawl_category(con, cat, refresh=False, delay=2.0, max_pages=0, parse_only=False, attempts=5):
    slug = cat["slug"]
    cat_dir = os.path.join(CACHE, slug)
    os.makedirs(cat_dir, exist_ok=True)
    base_url = f"https://www.dns-shop.ru/catalog/{cat['dnsId']}/{cat['dnsSlug']}/"

    # страница 1: узнаём total_pages
    first_path = os.path.join(cat_dir, "1.html")
    if parse_only:
        if not os.path.exists(first_path):
            print(f"[{slug}] нет кеша страницы 1 — пропуск", flush=True)
            return 0
        page_html = open(first_path, encoding="utf-8", errors="ignore").read()
    else:
        page_html = fetch_html(base_url + "?p=1", first_path, refresh=refresh, delay=delay, attempts=attempts)
        if page_html is None:
            print(f"[{slug}] НЕ УДАЛОСЬ скачать страницу 1 — пропуск", flush=True)
            return 0
    prods, total_pages, goods_count = save_page(con, slug, 1, page_html)
    total_pages = total_pages or 1
    if max_pages:
        total_pages = min(total_pages, max_pages)
    print(f"[{slug}] {cat['name']}: товаров {goods_count}, страниц {total_pages}; стр.1 -> {len(prods)}", flush=True)

    done = 1
    failed_streak = 0
    blocked = False
    for n in range(2, total_pages + 1):
        path = os.path.join(cat_dir, f"{n}.html")
        if parse_only:
            if not os.path.exists(path):
                print(f"[{slug}] стр.{n}: нет в кеше — пропуск", flush=True)
                continue
            page_html = open(path, encoding="utf-8", errors="ignore").read()
            if not is_valid(page_html):
                print(f"[{slug}] стр.{n}: в кеше заглушка/битый файл — пропуск", flush=True)
                continue
        else:
            page_html = fetch_html(base_url + f"?p={n}", path, refresh=refresh, delay=delay, attempts=attempts)
        if page_html is None:
            failed_streak += 1
            print(f"[{slug}] стр.{n}: НЕ УДАЛОСЬ (будет докачана при следующем запуске)", flush=True)
            if failed_streak >= 2:
                print(f"[{slug}] две страницы подряд не скачались — похоже, рендерер Jina временно "
                      f"заблокирован DNS. Останавливаюсь, прогресс сохранён; перезапустите позже.", flush=True)
                blocked = True
                break
            continue
        failed_streak = 0
        prods, _, _ = save_page(con, slug, n, page_html)
        done += 1
        if n % 5 == 0 or n == total_pages:
            print(f"[{slug}] стр.{n}/{total_pages}: +{len(prods)} (готово страниц: {done})", flush=True)
    return done, blocked


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=1)


def export_json(con, categories):
    os.makedirs(EXPORT, exist_ok=True)
    os.makedirs(SITE_DIR, exist_ok=True)
    index = []
    for cat in categories:
        rows = con.execute(
            "SELECT dns_id, title, short_specs, price, rating, reviews, availability, availability_code, "
            "specs_json, image_url, url, dns_code, page, parsed_at FROM products WHERE category=? ORDER BY page, rowid",
            (cat["slug"],)).fetchall()
        items = []
        for (dns_id, title, short_specs, price, rating, reviews, availability, availability_code,
             specs_json, image_url, url, dns_code, page, parsed_at) in rows:
            items.append({
                "dnsId": dns_id,
                "category": cat["slug"],
                "categoryName": cat["name"],
                "categoryUrl": f"https://www.dns-shop.ru/catalog/{cat['dnsId']}/{cat['dnsSlug']}/",
                "title": title,
                "shortSpecs": short_specs,
                "specs": json.loads(specs_json) if specs_json else [],
                "price": price,
                "rating": rating,
                "reviews": reviews,
                "availability": availability,
                "availabilityCode": availability_code,
                "image": image_url,
                "url": url,
                "dnsCode": dns_code,
                "page": page,
                "parsedAt": parsed_at,
            })
        for target_dir in (EXPORT, SITE_DIR):
            out = os.path.join(target_dir, cat["slug"] + ".json")
            write_json(out, items)
        index.append({
            "slug": cat["slug"], "name": cat["name"], "count": len(items),
            "pages": max([i["page"] for i in items], default=0),
            "file": cat["slug"] + ".json",
            "categoryUrl": f"https://www.dns-shop.ru/catalog/{cat['dnsId']}/{cat['dnsSlug']}/",
        })
        print(f"export {cat['slug']}: {len(items)} товаров -> export/ и assets/data/catalog/", flush=True)
    summary = {"parsedAt": PARSED_AT, "source": "https://www.dns-shop.ru/catalog/",
               "total": sum(x["count"] for x in index), "categories": index}
    for target_dir in (EXPORT, SITE_DIR):
        write_json(os.path.join(target_dir, "index.json"), summary)
    print(f"ИТОГО в выгрузке: {summary['total']} товаров", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--category", action="append", help="slug категории (можно несколько раз)")
    ap.add_argument("--max-pages", type=int, default=0, help="ограничить число страниц на категорию (для теста)")
    ap.add_argument("--delay", type=float, default=2.0, help="пауза между запросами, сек")
    ap.add_argument("--attempts", type=int, default=5, help="попыток скачать одну страницу (1 = без ретраев, для быстрой проверки)")
    ap.add_argument("--refresh", action="store_true", help="перекачать страницы заново")
    ap.add_argument("--parse-only", action="store_true", help="разобрать только кеш, без сети")
    ap.add_argument("--export-only", action="store_true", help="только выгрузить JSON из базы")
    args = ap.parse_args()

    categories = json.load(open(os.path.join(BASE, "..", "categories.json"), encoding="utf-8"))
    if args.category:
        wanted = set(args.category)
        categories = [c for c in categories if c["slug"] in wanted]

    con = db_connect()
    if not args.export_only:
        for cat in categories:
            try:
                _, blocked = crawl_category(con, cat, refresh=args.refresh, delay=args.delay,
                                            max_pages=args.max_pages, parse_only=args.parse_only, attempts=args.attempts)
            except KeyboardInterrupt:
                print("Прервано пользователем — прогресс сохранён", flush=True)
                break
            if blocked:
                break
    export_json(con, json.load(open(os.path.join(BASE, "..", "categories.json"), encoding="utf-8")))
    total = con.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    pages = con.execute("SELECT COUNT(*) FROM pages").fetchone()[0]
    print(f"В базе: {total} товаров, {pages} страниц", flush=True)
    con.close()


if __name__ == "__main__":
    main()
