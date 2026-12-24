# Reads Steam's public review feed for a few games and prints how often themes come up, with short snippets for reading (not for quoting).
import json, re, sys, time, urllib.request, urllib.parse, collections
APPS = {'Liftoff': 410340, 'Uncrashed': 1682970, 'TRYP': 1881200, 'VelociDrone?': 0, 'DCL': 964570, 'Liftoff Micro': 1432320, 'FPV Labs?': 0}
THEMES = {
  'long range': r'long[- ]?range|mountain|surf', 'explore': r'explor|open world|huge map|big map|large map|wander', 'relax': r'relax|chill|zen|calm|unwind|therap|peaceful',
  'maps few/small': r'(more|few|small|same|lack|limited)[^.]{0,25}maps?|maps?[^.]{0,25}(small|boring|empty|repetitive|limited)', 'reset/crash': r'reset|respawn|crash(ed|ing)? (into|your|the|a)|recover|turtle', 'wind/battery': r'battery|wind\b|signal|video (noise|static|break)|failsafe',
  'missions/goals': r'mission|challenge|career|progress|goal|objective|nothing to do|achievement', 'graphics': r'graphic|visual|beautiful|realistic look|gorgeous', 'physics': r'physics|feel[s]? (like|real)|floaty', 'chase': r'chase|follow(ing)? (a |the )?(car|train|moto|vehicle)|train|wingsuit' }
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) review-reader'}
def reviews(app, kind, pages):
    cur, out = '*', []
    for _ in range(pages):
        u = f'https://store.steampowered.com/appreviews/{app}?json=1&language=english&filter=recent&purchase_type=all&review_type={kind}&num_per_page=100&cursor=' + urllib.parse.quote(cur)
        try: d = json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30))
        except Exception as e: print('   failed', e); break
        r = d.get('reviews', []);
        if not r: break
        out += r; cur = d.get('cursor', cur); time.sleep(0.6)
    return out
which = sys.argv[1:] or [k for k, v in APPS.items() if v]
store = {}
for name in which:
    app = APPS[name]
    for kind in ('positive', 'negative'):
        R = reviews(app, kind, 6); store[name + ' ' + kind] = [{'h': round(r['author'].get('playtime_forever', 0) / 60), 'up': r['votes_up'], 't': r['review']} for r in R]
        n = collections.Counter()
        for r in R:
            for th, rx in THEMES.items():
                if re.search(rx, r['review'], re.I): n[th] += 1
        hours = sorted(r['author'].get('playtime_forever', 0) / 60 for r in R)
        print(f'{name:14s} {kind:9s} n={len(R):4d} median hours {hours[len(hours)//2] if hours else 0:.0f}  ' + '  '.join(f'{k}: {v}' for k, v in n.most_common()))
json.dump(store, open('/tmp/claude-1000/s/775015368456/scratchpad/lr/fun/reviews.json', 'w'))
