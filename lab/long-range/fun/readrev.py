# Prints the text of the Steam community reviews fetched into r_<app>_<sort>.html, shortened, for reading.
import re, html, glob
seen = set()
for f in sorted(glob.glob('/tmp/claude-1000/s/775015368456/scratchpad/lr/fun/r_*.html')):
    s = open(f, encoding='utf8', errors='replace').read(); print('=====', f.split('/')[-1])
    for card in s.split('apphub_UserReviewCardContent')[1:]:
        up = 'Not Recommended' not in card; h = re.search(r'([\d,.]+) hrs on record', card); t = re.search(r'apphub_CardTextContent">(.*?)</div>\s*</div>', card, re.S)
        if not t: continue
        x = re.sub(r'<div class="date_posted">.*?</div>', '', t.group(1), flags=re.S); x = html.unescape(re.sub(r'<[^>]+>', ' ', x)); x = re.sub(r'\s+', ' ', x).strip()
        if x[:80] in seen: continue
        seen.add(x[:80]); print(('+' if up else '-'), h.group(1) if h else '?', 'h |', x[:900]); print()
