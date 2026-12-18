"""Скачивание страниц категорий DNS через r.jina.ai (обход Qrator по IP)."""
import os
import subprocess
import sys
import time

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
BASE = os.path.dirname(os.path.abspath(__file__))

CATEGORIES = [
    {"slug": "smartfony", "name": "Смартфоны", "url": "https://www.dns-shop.ru/catalog/17a8a01d16404e77/smartfony/"},
    {"slug": "noutbuki", "name": "Ноутбуки", "url": "https://www.dns-shop.ru/catalog/17a892f816404e77/noutbuki/"},
    {"slug": "televizory", "name": "Телевизоры", "url": "https://www.dns-shop.ru/catalog/17a8ae4916404e77/televizory/"},
    {"slug": "naushniki", "name": "Наушники и гарнитуры", "url": "https://www.dns-shop.ru/catalog/17a9ef1716404e77/nausniki-i-garnitury/"},
    {"slug": "videokarty", "name": "Видеокарты", "url": "https://www.dns-shop.ru/catalog/17a89aab16404e77/videokarty/"},
    {"slug": "monitory", "name": "Мониторы", "url": "https://www.dns-shop.ru/catalog/17a8943716404e77/monitory/"},
    {"slug": "planshety", "name": "Планшеты", "url": "https://www.dns-shop.ru/catalog/17a8a05316404e77/plansety/"},
    {"slug": "chasy", "name": "Смарт-часы и браслеты", "url": "https://www.dns-shop.ru/catalog/251c82c88ed24e77/smart-casy-i-braslety/"},
    {"slug": "konsoli", "name": "Консоли PlayStation", "url": "https://www.dns-shop.ru/catalog/17a8978216404e77/konsoli-playstation/"},
    {"slug": "roboty-pylesosy", "name": "Роботы-пылесосы", "url": "https://www.dns-shop.ru/catalog/17a8face16404e77/roboty-pylesosy/"},
    {"slug": "routery", "name": "Роутеры Wi-Fi", "url": "https://www.dns-shop.ru/catalog/17a8aa1c16404e77/routery-wi-fi/"},
    {"slug": "kofemashiny", "name": "Кофемашины", "url": "https://www.dns-shop.ru/catalog/17a8c93a16404e77/kofemasiny-avtomaticeskie/"},
]


def fetch(url, out_path, attempts=3):
    code = ""
    err = ""
    for attempt in range(attempts):
        res = subprocess.run(
            ["curl", "-sSL", "--max-time", "120", "-A", UA, "https://r.jina.ai/" + url, "-o", out_path,
             "-w", "%{http_code}"],
            capture_output=True, text=True)
        code = (res.stdout or "").strip()
        err = (res.stderr or "").strip()[:200]
        if code == "200" and os.path.exists(out_path) and os.path.getsize(out_path) > 4000:
            return True, code, err
        time.sleep(8 * (attempt + 1))
    return False, code, err


if __name__ == "__main__":
    only = sys.argv[1:] if len(sys.argv) > 1 else None
    for cat in CATEGORIES:
        if only and cat["slug"] not in only:
            continue
        out = os.path.join(BASE, f"cat-{cat['slug']}.md")
        if os.path.exists(out) and os.path.getsize(out) > 4000:
            print("skip exists", cat["slug"], os.path.getsize(out))
            continue
        ok, code, err = fetch(cat["url"], out)
        size = os.path.getsize(out) if os.path.exists(out) else 0
        print(("OK " if ok else "FAIL "), cat["slug"], code, size, err, flush=True)
        time.sleep(4)
