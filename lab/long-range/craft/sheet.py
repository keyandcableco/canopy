from PIL import Image, ImageDraw
import sys
d = '/tmp/claude-1000/s/775015368456/scratchpad/lr/craft/pic/'
names = [('clean', 'clean'), ('old35', "today's static 0.35"), ('old70', "today's static 0.7"), ('an35', 'analogue 13 dB left'), ('an60', 'analogue 8 dB'), ('an80', 'analogue 4 dB'), ('an97', 'analogue 0.6 dB'), ('di60', 'digital 8 dB'), ('di90', 'digital 2 dB')]
w, h = 800, 450
s = Image.new('RGB', (w * 3, h * 3))
for i, (n, t) in enumerate(names):
    im = Image.open(d + n + '.png').convert('RGB').resize((w, h), Image.LANCZOS)
    g = ImageDraw.Draw(im); g.rectangle((0, 0, 190, 18), fill=(0, 0, 0)); g.text((5, 3), t, fill=(255, 255, 255)); s.paste(im, (i % 3 * w, i // 3 * h))
s.save(d + 'sheet.png')
