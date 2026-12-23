"""Начертания для кривых в SVG: из переменного Ysabeau Office делаем два обычных. Нужны pip-пакеты fonttools и brotli."""
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
import os
SRC = 'node_modules/@fontsource-variable/ysabeau-office/files/ysabeau-office-%s-wght-normal.woff2'
os.makedirs('public/fonts', exist_ok=True)
for w in (300, 500):
    for part in ('cyrillic', 'cyrillic-ext', 'latin', 'latin-ext'):
        f = instancer.instantiateVariableFont(TTFont(SRC % part), {'wght': w})
        for t in ('GSUB', 'STAT', 'GDEF', 'DSIG', 'MVAR', 'HVAR'):
            if t in f: del f[t]
        f.flavor = None
        f.save(f'public/fonts/{part}-{w}.ttf')
