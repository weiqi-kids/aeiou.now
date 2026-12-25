#!/usr/bin/env python3
"""分享圖:照片 → public/photos/og/<id>.jpg(1200×675 JPEG;社群平台不一定吃 WebP)。

用法(在 site/ 底下):python3 scripts/photo-og.py [--src <原圖目錄>]
原圖目錄裡有 <id>.jpg 就用它,沒有就用 public/photos/<id>-<最大寬>.webp。
role 是 question／event 的不做(沒有頁面拿它們當分享圖),已經有的不重做。
作者、授權、來源寫進 EXIF:分享圖離開網頁後,標示仍跟著檔案走。
"""
import argparse
import json
import os
from PIL import Image, ImageOps

ap = argparse.ArgumentParser()
ap.add_argument('--src', default='')
args = ap.parse_args()
OUT = 'public/photos/og'
os.makedirs(OUT, exist_ok=True)
for photo in json.load(open('src/lib/photos.data.json', encoding='utf8')):
    target = f"{OUT}/{photo['id']}.jpg"
    if photo['role'] in ('question', 'event') or os.path.exists(target):
        continue
    original = os.path.join(args.src, f"{photo['id']}.jpg")
    path = original if args.src and os.path.exists(original) else f"public/photos/{photo['id']}-{photo['widths'][-1]}.webp"
    x, y = (float(v.strip('%')) / 100 for v in photo.get('focus', '50% 50%').split())
    image = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    exif = Image.Exif()
    exif[0x013B] = photo['author']
    exif[0x8298] = f"{photo['author']}, {photo['license']} {photo.get('licenseUrl') or ''} - {photo['source']} (cropped)"
    ImageOps.fit(image, (1200, 675), Image.LANCZOS, centering=(x, y)).save(
        target, quality=72, optimize=True, progressive=True, exif=exif)
    print(target, os.path.getsize(target))
