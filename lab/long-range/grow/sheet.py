import sys
from PIL import Image, ImageDraw
out, cols, *files = sys.argv[1:]; cols = int(cols); w, h = 960, 540
S = Image.new('RGB', (w * cols, h * ((len(files) + cols - 1) // cols)))
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS); ImageDraw.Draw(im).text((10, 10), f.split('/')[-1], fill=(255, 60, 60)); S.paste(im, (w * (i % cols), h * (i // cols)))
S.save(out, quality=88)
