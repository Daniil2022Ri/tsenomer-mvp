import os
import sqlite3
import time

BASE = os.path.dirname(os.path.abspath(__file__))
con = sqlite3.connect(os.path.join(BASE, "catalog.db"))
rows = con.execute("SELECT category, MAX(total_pages) FROM pages GROUP BY category").fetchall()
expected = sum(r[1] or 0 for r in rows)
have = con.execute("SELECT COUNT(*) FROM pages WHERE products_found > 0").fetchone()[0]
prods = con.execute("SELECT COUNT(*) FROM products").fetchone()[0]
bad = con.execute("SELECT COUNT(*) FROM pages WHERE products_found = 0").fetchone()[0]
print(time.strftime("%H:%M:%S"), "товаров", prods, "страниц", have, "/", expected, "пустых", bad)
for cat, total in sorted(rows):
    done = con.execute("SELECT COUNT(*) FROM pages WHERE category=? AND products_found>0", (cat,)).fetchone()[0]
    print(f"  {cat:18s} {done:3d}/{total}")
