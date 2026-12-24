#!/usr/bin/env python3
"""清單列的小圖:public/photos/<id>-<最大寬>.webp → public/photos/thumbs/<id>.webp(480×270)。

用法(在 site/ 底下):python3 scripts/photo-thumbs.py
只處理 photos.data.json 裡 role 是 head／home 的照片(清單列用的就是這兩種),已經有的不重做。
裁切中心用該筆的 focus,沒有就取正中央。
"""
import json
import os
from PIL import Image, ImageOps

OUT = 'public/photos/thumbs'
os.makedirs(OUT, exist_ok=True)
for photo in json.load(open('src/lib/photos.data.json', encoding='utf8')):
    target = f"{OUT}/{photo['id']}.webp"
    if photo['role'] not in ('head', 'home') or os.path.exists(target):
        continue
    x, y = (float(v.strip('%')) / 100 for v in photo.get('focus', '50% 50%').split())
    source = Image.open(f"public/photos/{photo['id']}-{photo['widths'][-1]}.webp").convert('RGB')
    ImageOps.fit(source, (480, 270), Image.LANCZOS, centering=(x, y)).save(target, quality=74, method=6)
    print(target, os.path.getsize(target))
