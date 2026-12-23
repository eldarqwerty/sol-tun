"""Склеить снимки в один лист для просмотра: sheet.py out.png a.png b.png ..."""
import sys
from PIL import Image
ims=[Image.open(f'shots/{n}.png').convert('RGB') for n in sys.argv[2:]]
h=640
ims=[i.resize((round(i.width*h/i.height),h),Image.LANCZOS) for i in ims]
rows=[];row=[];w=0
for i in ims:
    if w+i.width>2100 and row: rows.append(row);row=[];w=0
    row.append(i);w+=i.width+8
rows.append(row)
W=max(sum(i.width+8 for i in r) for r in rows)
o=Image.new('RGB',(W,len(rows)*(h+8)),'#777')
for y,r in enumerate(rows):
    x=0
    for i in r:o.paste(i,(x,y*(h+8)));x+=i.width+8
o.save(f'shots/{sys.argv[1]}.png')
