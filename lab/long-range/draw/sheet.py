# contact sheet: sheet.py out.jpg columns width img [img ...]
import sys
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = sys.argv[4:]
h = w * 9 // 16
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w, rows * h))
d = ImageDraw.Draw(S)
for i, p in enumerate(ims):
    im = Image.open(p).convert('RGB').resize((w, h), Image.LANCZOS)
    x, y = i % cols * w, i // cols * h
    S.paste(im, (x, y))
    d.rectangle([x, y, x + 9 * len(p.split('/')[-1]) // 1, y + 14], fill=(0, 0, 0))
    d.text((x + 3, y + 1), p.split('/')[-1], fill=(255, 255, 0))
S.save(out, quality=90)
