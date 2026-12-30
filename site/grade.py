# Colour grading, the last step: turns the renders into the pictures in site/img. Usage: python grade.py RENDER_FOLDER site/img
# Glow around the lamps, a gentle film curve, cool shadows against warm highlights, darker corners and fine grain
import sys, os, glob, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
def grade(p, to, q, glow=0, gain=1.0, corner=.2, grain=.007, sat=1.08, soft=0):
    i = Image.open(p); i = i.filter(ImageFilter.GaussianBlur(soft)) if soft else i; a = np.asarray(i.convert('RGBA')).astype('f') / 255; x, al = a[..., :3] * gain, a[..., 3:]; h, w = x.shape[:2]
    if glow:
        k = np.clip(x - .62, 0, 1) * x; k = Image.fromarray((np.clip(k, 0, 1) * 255).astype('uint8')); g = sum(np.asarray(k.filter(ImageFilter.GaussianBlur(w * s))).astype('f') / 255 * f for s, f in ((.003, .6), (.011, .8), (.035, 1))); x = 1 - (1 - np.clip(x, 0, 1)) * (1 - np.clip(g * glow, 0, 1))
    x = np.clip(x, 0, 1); x = x * .62 + (x * x * (3 - 2 * x)) * .38                     # curve
    l = (x @ np.array([.2126, .7152, .0722], 'f'))[..., None]; x = l + (x - l) * sat
    x = x + (1 - l) ** 3 * l * np.array([-.045, .0, .07], 'f') + l * l * np.array([.035, .012, -.03], 'f')   # split tone
    if corner: Y, X = np.mgrid[0:h, 0:w]; d = ((X / w - .5) ** 2 + (Y / h - .5) ** 2) * 2; x = x * (1 - corner * d ** 1.3)[..., None]
    if grain: x = x + (np.random.default_rng(7).normal(0, grain, (h, w, 1)) * (.35 + l)).astype('f')
    x = (np.clip(x, 0, 1) * 255 + .5).astype('uint8')
    if i.mode == 'RGBA': x = np.dstack([x, (al * 255).astype('uint8')])
    Image.fromarray(x).save(to, quality=q, method=6)
for name, to, kw in [('back', 'lake', dict(q=90, glow=.55)), ('back-tall', 'lake-tall', dict(q=90, glow=.55)), ('front', 'lake-bell', dict(q=90)), ('front-tall', 'lake-bell-tall', dict(q=90)), ('wide', 'night', dict(q=88, glow=.7)), ('wall', 'street', dict(q=80, glow=.7, soft=7)), ('clinic', 'clinic', dict(q=90, glow=.3)), ('study', 'study', dict(q=90, glow=.3)), ('gym', 'gym', dict(q=90, glow=.3))]:
    p = f'{src}/{name}.png'
    if os.path.exists(p): grade(p, f'{out}/{to}.webp', **kw); print(to)
for name, to in [('depth', 'lake-far'), ('depth-tall', 'lake-far-tall')]:
    p = f'{src}/{name}.png'
    if os.path.exists(p): Image.open(p).convert('RGB').save(f'{out}/{to}.webp', quality=88, method=6); print(to)
for p in sorted(glob.glob(f'{src}/seq/*.png')): grade(p, f'{out}/parts/{os.path.basename(p)[:-4]}.webp', 80, corner=0, grain=0)
