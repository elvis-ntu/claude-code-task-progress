# Crops the raw screenshots and builds the animated GIFs.
# usage: python slice.py <out dir of build.mjs> <docs dir> [lang ...]
import json, os, sys
from PIL import Image

out, docs = sys.argv[1], sys.argv[2]
meta = json.load(open(os.path.join(out, 'meta.json'), encoding='utf-8'))
langs = sys.argv[3:] or list(meta)
# the folder for Japanese is docs/jp and for Korean docs/kr; inside the scripts they stay ja and ko,
# which is what fonts and the page's lang attribute need
FOLDER = {'ja': 'jp', 'ko': 'kr'}
# PICTURES=states,bars makes only those (see build.mjs)
PICTURES = [n for n in os.environ.get('PICTURES', '').split(',') if n]
MAXW = 1640  # twice the width GitHub shows a README picture at


def still(lang, name):
    im = Image.open(os.path.join(out, 'raw', f'{lang}-{name}.png')).convert('RGBA')
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    im = im.crop(box)
    if im.width > MAXW:
        im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
    # WebP keeps the backdrop gradient smooth at a fifth of a PNG's size (a 256-colour PNG shows bands)
    dst = os.path.join(docs, FOLDER.get(lang, lang), f'{name}.webp')
    im.save(dst, 'WEBP', quality=92, method=6)
    return dst


def hero(lang):
    m = meta[lang]['hero']
    sheet = Image.open(os.path.join(out, 'raw', f'{lang}-hero.png')).convert('RGB')
    fw, fh = round(m['fw'] * m['scale']), round(m['fh'] * m['scale'])
    frames = []
    for i in range(m['n']):
        x, y = (i % m['cols']) * fw, (i // m['cols']) * fh
        frames.append(sheet.crop((x, y, x + fw, y + fh)))
    # one palette for every frame, so colours do not flicker between frames
    strip = Image.new('RGB', (fw, fh * 3))
    for k, i in enumerate((0, len(frames) // 2, len(frames) - 1)):
        strip.paste(frames[i], (0, k * fh))
    pal = strip.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    from PIL import ImageChops
    # palette indices as plain grey images, so frames can be compared pixel by pixel
    q = [Image.frombytes('L', f.size, f.quantize(palette=pal, dither=Image.Dither.NONE).tobytes()) for f in frames]
    # Only the pixels that changed since the frame before are stored: the rest become the
    # transparent colour (index 255, which the 96-colour palette never uses) and compress to almost nothing
    TR = 255
    deltas = [q[0]]
    for prev, cur in zip(q, q[1:]):
        same = ImageChops.difference(cur, prev).point(lambda v: 255 if v == 0 else 0)
        d = cur.copy()
        d.paste(TR, mask=same)
        deltas.append(d)
    palette = (pal.getpalette() + [0] * 768)[:768]
    out_frames = []
    for d in deltas:
        f = Image.frombytes('P', d.size, d.tobytes())
        f.putpalette(palette)
        out_frames.append(f)
    dur = [170] * len(out_frames)
    dur[0] = 900
    dur[-1] = 3600
    dst = os.path.join(docs, FOLDER.get(lang, lang), 'hero.gif')
    out_frames[0].save(dst, save_all=True, append_images=out_frames[1:], duration=dur, loop=0, optimize=False, disposal=1, transparency=TR)
    return dst


for lang in langs:
    os.makedirs(os.path.join(docs, FOLDER.get(lang, lang)), exist_ok=True)
    made = [hero(lang) if n == 'hero' else still(lang, n)
            for n in ('hero', 'desktop', 'bars', 'bars-desktop', 'themes', 'states', 'layouts') if not PICTURES or n in PICTURES]
    print(FOLDER.get(lang, lang), ' '.join(f'{os.path.basename(p)}={os.path.getsize(p) // 1024}KB' for p in made))
