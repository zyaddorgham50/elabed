#!/usr/bin/env python3
"""زرع بيانات الكتالوج الحالية في Supabase (آمن للتشغيل أكثر من مرة)."""
import json, os, sys
import psycopg2
from psycopg2.extras import Json, execute_values

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

def conn():
    return psycopg2.connect(
        host=os.environ.get("DB_HOST", "aws-0-eu-west-1.pooler.supabase.com"),
        port=5432, dbname="postgres",
        user=os.environ.get("DB_USER", "postgres.kibpwrwjhmvtuyecuwur"),
        password=os.environ["PGPASSWORD"], sslmode="require",
    )

def main():
    doc = json.load(open(os.path.join(HERE, "catalogue-seed.json"), encoding="utf-8"))
    cats = doc.get("categories") or []
    prods = doc.get("products") or []
    site = doc.get("site") or {}
    c = conn()
    cur = c.cursor()

    for i, cat in enumerate(cats):
        cur.execute("""
            insert into public.categories (id, name, img, note, sort_order, is_active)
            values (%s,%s,%s,%s,%s,true)
            on conflict (id) do update set name=excluded.name, img=excluded.img,
              note=excluded.note, sort_order=excluded.sort_order
        """, (cat["id"], cat["name"], cat.get("img"), cat.get("note"), i))

    for i, p in enumerate(prods):
        price = p.get("price") or [0, 0]
        cur.execute("""
            insert into public.products
              (id,name,cat,material,w,h,d,price_from,price_to,days,imgs,colors,descr,feats,is_published,sort_order)
            values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            on conflict (id) do update set
              name=excluded.name, cat=excluded.cat, material=excluded.material,
              w=excluded.w, h=excluded.h, d=excluded.d,
              price_from=excluded.price_from, price_to=excluded.price_to,
              days=excluded.days, imgs=excluded.imgs, colors=excluded.colors,
              descr=excluded.descr, feats=excluded.feats,
              is_published=excluded.is_published, sort_order=excluded.sort_order
        """, (
            p["id"], p["name"], p.get("cat"), p.get("material"),
            p.get("w") or 0, p.get("h") or 0, p.get("d") or 0,
            price[0] or None, (price[1] if len(price) > 1 else None) or None,
            p.get("days"), Json(p.get("imgs") or []), Json(p.get("colors") or []),
            p.get("desc"), Json(p.get("feats") or []),
            p.get("visible", True) is not False, i,
        ))

    for k, v in site.items():
        cur.execute("""
            insert into public.site_settings (key, value) values (%s,%s)
            on conflict (key) do update set value=excluded.value, updated_at=now()
        """, (k, None if v is None else str(v)))

    c.commit()
    cur.execute("select (select count(*) from public.categories), (select count(*) from public.products), (select count(*) from public.site_settings)")
    print("categories=%s products=%s settings=%s" % cur.fetchone())
    cur.close(); c.close()

if __name__ == "__main__":
    main()
