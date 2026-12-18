"""Надзиратель за полным обходом: ждёт, пока рендерер Jina перестанет упираться в Qrator,
и автоматически продолжает crawl.py, пока не будут скачаны все страницы категорий.

Запуск:  python supervisor.py [--max-hours 4]
"""
import argparse
import os
import sqlite3
import subprocess
import sys
import time

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE, "catalog.db")
PROBE_URL = "https://r.jina.ai/https://www.dns-shop.ru/"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"


LOG_PATH = os.path.join(BASE, "supervisor.log")


def log(msg):
    line = time.strftime("%H:%M:%S ") + msg
    print(line, flush=True)
    try:
        with open(LOG_PATH, "a", encoding="utf-8") as fh:
            fh.write(line + "\n")
    except Exception:
        pass


LOCK = os.path.join(BASE, "supervisor.lock")


def pid_alive(pid):
    r = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True)
    return str(pid) in (r.stdout or "")


def acquire_lock():
    """Не даём запустить два супервизора одновременно (иначе двойной обход и блокировки SQLite)."""
    if os.path.exists(LOCK):
        try:
            pid = int(open(LOCK, encoding="utf-8").read().strip())
        except Exception:
            pid = 0
        if pid and pid_alive(pid):
            log(f"supervisor уже запущен (PID {pid}) — выхожу")
            sys.exit(0)
    open(LOCK, "w", encoding="utf-8").write(str(os.getpid()))


def release_lock():
    try:
        if os.path.exists(LOCK) and open(LOCK, encoding="utf-8").read().strip() == str(os.getpid()):
            os.remove(LOCK)
    except Exception:
        pass


def progress():
    if not os.path.exists(DB_PATH):
        return 0, 0, 0
    con = sqlite3.connect(DB_PATH)
    rows = con.execute("SELECT category, MAX(total_pages) FROM pages GROUP BY category").fetchall()
    expected = sum(r[1] or 0 for r in rows)
    have = con.execute("SELECT COUNT(*) FROM pages WHERE products_found > 0").fetchone()[0]
    prods = con.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    con.close()
    return have, expected, prods


def jina_ready():
    """Пробуем получить через Jina СВЕЖИЙ (не закешированный Jina) URL листинга.
    Кешированные страницы Jina отдаёт даже когда её fetcher заблокирован DNS,
    поэтому пробу надо делать по уникальному URL с случайным параметром."""
    tmp = os.path.join(BASE, "probe.tmp")
    probe_url = "https://www.dns-shop.ru/catalog/17a8a01d16404e77/smartfony/?p=1&_probe=" + str(int(time.time() * 1000))
    r = subprocess.run(["curl", "-sSL", "--max-time", "90", "-A", UA, "-H", "X-Return-Format: html",
                        "https://r.jina.ai/" + probe_url, "-o", tmp, "-w", "%{http_code}"],
                       capture_output=True, text=True)
    size = os.path.getsize(tmp) if os.path.exists(tmp) else 0
    body = open(tmp, encoding="utf-8", errors="ignore").read() if os.path.exists(tmp) else ""
    ok = r.stdout.strip() == "200" and size > 200_000 and "catalog-product" in body
    log(f"проба Jina (свежий URL): http={r.stdout.strip()} bytes={size} -> {'OK' if ok else 'заблокирован'}")
    if os.path.exists(tmp):
        os.remove(tmp)
    return ok


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-hours", type=float, default=4.0)
    ap.add_argument("--delay", type=float, default=1.0)
    args = ap.parse_args()
    acquire_lock()
    started = time.time()
    blocked_streak = 0
    try:
        while True:
            have, expected, prods = progress()
            log(f"прогресс: страниц {have}/{expected}, товаров {prods}")
            if expected and have >= expected:
                log("ВСЕ СТРАНИЦЫ СОБРАНЫ")
                return
            if time.time() - started > args.max_hours * 3600:
                log("лимит времени вышел — выхожу, прогресс в catalog.db")
                return
            if not jina_ready():
                blocked_streak += 1
                wait = min(7200, 1800 * (2 ** (blocked_streak - 1)))  # 30, 60, 120, далее по 120 мин
                log(f"ждём разблокировки {wait // 60} мин (подряд неудач: {blocked_streak})")
                time.sleep(wait)
                continue
            blocked_streak = 0
            log("рендерер доступен — запускаю crawl.py")
            with subprocess.Popen([sys.executable, "-u", os.path.join(BASE, "crawl.py"), "--delay", str(args.delay)],
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                  encoding="utf-8", errors="ignore", bufsize=1) as proc:
                for line in proc.stdout:
                    line = line.rstrip("\n")
                    print(line, flush=True)
                    try:
                        with open(LOG_PATH, "a", encoding="utf-8") as fh:
                            fh.write(line + "\n")
                    except Exception:
                        pass
            have, expected, prods = progress()
            if expected and have >= expected:
                log(f"ВСЕ СТРАНИЦЫ СОБРАНЫ: {prods} товаров")
                return
            time.sleep(300)
    finally:
        release_lock()


if __name__ == "__main__":
    main()
