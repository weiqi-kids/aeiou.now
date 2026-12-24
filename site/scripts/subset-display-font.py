#!/usr/bin/env python3
"""產生標題字的自架子集(public/fonts/*.woff2)。

字表 = 各語系的 Topic 標題 + i18n 介面字串 + 國名 + 各地原名(local_name)+ 逐國問句。
新 Topic 帶進字表外的字時,那個字會退回系統黑體(不會缺字,只是字形不同);
`--check` 會列出缺哪些字並以 1 結束,重跑本檔即可補齊。

來源字型(皆 SIL OFL 1.1)放在 --src 目錄,不進 repo:
  Archivo[wdth,wght].ttf             github.com/google/fonts/tree/main/ofl/archivo
  NotoSansCJK{tc,sc,jp}-Black.otf    github.com/notofonts/noto-cjk/tree/main/Sans/OTF
  NotoSansDevanagari[wdth,wght].ttf  github.com/google/fonts/tree/main/ofl/notosansdevanagari

用法(cwd = repo 根):
  python3 site/scripts/subset-display-font.py --src <字型目錄>
  python3 site/scripts/subset-display-font.py --check
需要 fonttools 與 brotli。
"""
import argparse, glob, json, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'site', 'public', 'fonts')
LOCALES = ['zh-TW', 'zh-CN', 'ja', 'hi', 'en', 'id', 'pt-BR']


def load(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def charsets():
    names = set()
    per = {loc: set() for loc in LOCALES}
    for loc in LOCALES:
        for value in load(os.path.join(ROOT, 'site', 'src', 'i18n', f'{loc}.json')).values():
            if len(str(value)) <= 40:  # 長句是內文,不用標題字
                per[loc].update(str(value))
    for facts_path in glob.glob(os.path.join(ROOT, 'data', 'topics', '*', 'facts.json')):
        facts = load(facts_path)
        for obs in facts.get('observances') or []:
            names.update(obs.get('local_name') or '')
        i18n = load(os.path.join(os.path.dirname(facts_path), 'i18n.json'))
        for loc in LOCALES:
            per[loc].update((i18n.get('locales', {}).get(loc) or {}).get('title') or '')
    countries = load(os.path.join(ROOT, 'data', 'meta', 'countries.json')) if os.path.exists(
        os.path.join(ROOT, 'data', 'meta', 'countries.json')) else {}
    blob = json.dumps(countries, ensure_ascii=False)
    questions = os.path.join(ROOT, 'data', 'questions')
    for loc in LOCALES:
        per[loc].update(blob)
        for q in glob.glob(os.path.join(questions, f'*{loc}*.json')):
            data = load(q)
            rows = data if isinstance(data, list) else data.get('questions', [])
            for row in rows:
                per[loc].update(row.get('text') or '')
    # 頁面小標寫在 seo.mjs(「快速回答」等);店家與活動名稱在 data/places、data/events
    with open(os.path.join(ROOT, 'site', 'src', 'lib', 'seo.mjs'), encoding='utf-8') as fh:
        copy = {c for c in fh.read() if CJK(c)}
    cities = {'zh-TW': 'taipei', 'zh-CN': 'shanghai', 'ja': 'tokyo'}
    for loc, city in cities.items():
        per[loc].update(copy)
        for kind in ('places', 'events'):
            path = os.path.join(ROOT, 'data', kind, f'{city}.json')
            if os.path.exists(path):
                for row in load(path).get(kind) or []:
                    per[loc].update(str(row.get('name') or ''))
    return per, names


CJK = lambda c: 0x2E80 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFAFF or 0xFF00 <= ord(c) <= 0xFFEF
DEVA = lambda c: 0x0900 <= ord(c) <= 0x097F


def plan():
    per, names = charsets()
    name_cjk = {c for c in names if CJK(c)}
    base = set('、。，：；？！「」『』（）／・ー—…《》　0123456789年月日')
    return {
        'display-zh-TW': ('NotoSansCJKtc-Black.otf', {c for c in per['zh-TW'] if CJK(c)} | name_cjk | base),
        'display-zh-CN': ('NotoSansCJKsc-Black.otf', {c for c in per['zh-CN'] if CJK(c)} | name_cjk | base),
        'display-ja': ('NotoSansCJKjp-Black.otf', {c for c in per['ja'] if CJK(c)} | name_cjk | base),
        'display-names': ('NotoSansCJKtc-Black.otf', name_cjk | base),
    }


def check():
    from fontTools.ttLib import TTFont
    bad = 0
    for name, (_, chars) in plan().items():
        have = set(TTFont(os.path.join(OUT, f'{name}.woff2')).getBestCmap())
        missing = sorted(c for c in chars if ord(c) not in have)
        if missing:
            bad = 1
            print(f'{name}: 缺 {len(missing)} 字 {"".join(missing)}')
    print('字表檢查完成' if not bad else '重跑 subset-display-font.py --src <字型目錄>')
    return bad


def build(src):
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont

    def save(font, chars, name, features):
        opt = subset.Options()
        opt.flavor = 'woff2'
        opt.layout_features = features
        opt.hinting = False
        opt.notdef_outline = True
        sub = subset.Subsetter(opt)
        sub.populate(unicodes=[ord(c) for c in chars])
        sub.subset(font)
        font.flavor = 'woff2'
        path = os.path.join(OUT, f'{name}.woff2')
        font.save(path)
        print(f'{name}.woff2 {len(chars)} 字 {os.path.getsize(path) // 1024} KB')

    os.makedirs(OUT, exist_ok=True)
    for name, (file, chars) in plan().items():
        save(TTFont(os.path.join(src, file)), chars, name, ['kern', 'palt', 'vert'])
    latin = instantiateVariableFont(TTFont(os.path.join(src, 'Archivo[wdth,wght].ttf')), {'wdth': 75, 'wght': 800})
    save(latin, [chr(c) for c in [*range(0x20, 0x250), *range(0x1E00, 0x1F00), *range(0x2010, 0x2028), 0x20B9]],
         'archivo-condensed', ['kern', 'liga', 'ccmp', 'mark', 'mkmk', 'locl', 'tnum', 'lnum'])
    deva = instantiateVariableFont(TTFont(os.path.join(src, 'NotoSansDevanagari[wdth,wght].ttf')), {'wdth': 87.5, 'wght': 800})
    save(deva, [chr(c) for c in [*range(0x900, 0x980), 0x200C, 0x200D, 0x25CC]], 'display-hi', ['*'])


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--src')
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    if args.check:
        sys.exit(check())
    if not args.src:
        ap.error('要給 --src 或 --check')
    build(args.src)
