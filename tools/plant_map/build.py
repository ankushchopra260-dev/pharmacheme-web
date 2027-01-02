#!/usr/bin/env python3
"""Build /plant-map/, its nine unit pages and /plant-map/follow-a-batch/.

Run after tools/build_guide_index.py:  python3 tools/plant_map/build.py
The GitHub workflow runs both after every push, so a new page appears on the map by itself.

content.py      hand-written text, key pages, roles and the batch tour
placement.json  which unit each page belongs to, checked by hand; pages not in it are placed by RULES
map.svg         the drawing
A page's last_modified_at only moves when its content changes."""
import datetime, html, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from content import *
SITE = 'https://www.pharmacheme.in'
TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5, minutes=30))).date().isoformat()
e = lambda s: html.escape(str(s).replace(' — ', ': '), quote=True)
SVG = open(f'{HERE}/map.svg', encoding='utf-8').read()
placed = json.load(open(f'{HERE}/placement.json'))
slug = lambda k: UNITS[k][0]
name = lambda k: UNITS[k][1]

# ---------- pages ----------
recs = {}
for r in json.load(open(f'{R}/assets/data/site-search.json')):
    if '#' not in r['u'] and '?' not in r['u']: recs.setdefault(r['u'], []).append(r)
def cut(t, n=140):
    return t if len(t) <= n else t[:t.rfind(' ', 0, n)].rstrip(',;:') + '…'
pages = {}
for u, rs in recs.items():
    r = next((x for x in rs if x['k'] != 'Animation'), rs[0])
    pages[u] = {'t': NAMES.get(u, r['t']), 's': cut(TEXTS.get(u, r.get('s') or '')), 'kind': r['k']}
for u in EXTRA:
    if u not in pages: pages[u] = {'t': NAMES[u], 's': TEXTS[u], 'kind': 'Calculator'}

def tag(u, kind):
    if placed.get(u, {}).get('tag'): return placed[u]['tag']
    if re.match(r'^/(whiteboard|games|training|videos|plant-tour|freshers)/', u): return 'Learn'
    if u.startswith('/articles/'): return 'Read'
    return 'Calculate' if kind in ('Calculator', 'Tool', 'Molecule tool') else 'Read'
def rule(u, skip=()):
    key = (u + ' ' + pages[u]['t']).lower()
    return next((k for k, rx in RULES if k not in skip and re.search(rx, key)), None)

incoll = lambda u: any(u.startswith(c[0]) for c in COLL)
units, auto = {k: [] for k in ORDER}, []
for u in pages:
    if re.search(SKIP, u) or incoll(u): continue
    if u in placed: ks = placed[u]['units']
    else:
        lesson = re.match(r'^/(whiteboard|training/modules|games)/[^/]+/$', u)
        ks = [x for x in ((rule(u, ('CR-900',)), 'CR-900') if lesson else (rule(u) or 'CR-900',)) if x]
        auto.append((u, ks))
    for k in ks: units[k].append(u)
gone = [u for u in placed if u not in pages]

# ---------- every hand-written link must exist ----------
hand = [u for v in FIRST.values() for u in v] + [u for v in HELP.values() for _, u in v] + [u for r in ROLES for u in r[3]] + [t[4][0] for t in TOUR]
missing = sorted({u for u in hand if not os.path.exists(f'{R}{u}index.html')})
if missing: sys.exit('Links in content.py point to pages that do not exist: ' + ', '.join(missing))
T = lambda u: NAMES.get(u) or (pages[u]['t'] if u in pages else u)

colls = {k: [] for k in ORDER}
for c, nm, text, k in COLL:
    n = sum(1 for u in pages if u.startswith(c) and u != c and u not in ('/solvents/azeotropes/', '/solvents/peso-licence/'))
    colls[k].append({'u': c, 't': nm, 'n': n, 's': text.format(n=n)})
total = {k: len(units[k]) + sum(c['n'] for c in colls[k]) for k in ORDER}
tagof = {u: tag(u, pages[u]['kind']) for k in ORDER for u in units[k]}
nsol = next(c['n'] for c in colls['T-100'] if c['u'] == '/solvents/')
ntool = sum(1 for v in tagof.values() if v == 'Calculate') + 1      # + the compatibility tool
nart = sum(1 for u in tagof if u.startswith('/articles/'))
hhead = lambda k: HELP_HEAD.get(k, WRONG)
def ktag(u): return 'data' if u in ('/solvents/', '/calculators/compatibility/', '/molecules/') else 'learn' if u == '/gate/' else tagof.get(u, 'Read').lower()

PANEL = {k: {'c': k, 'n': name(k), 'd': UNITS[k][3], 'h': f'/plant-map/{slug(k)}/', 'total': total[k], 'hh': hhead(k)[0],
             'top': [{'u': u, 't': T(u), 'k': ktag(u)} for u in FIRST[k]], 'tr': [{'p': p, 'u': u} for p, u in HELP[k][:2]]} for k in ORDER}

CSS = "<link rel=\"stylesheet\" href=\"{{ '/assets/css/plant-map.css' | relative_url }}?v={{ site.time | date: '%s' }}\">"
JS = "<script src=\"{{ '/assets/js/plant-map.js' | relative_url }}?v={{ site.time | date: '%s' }}\" defer></script>"
changed = []
def strip(x):
    if isinstance(x, list): return [strip(v) for v in x]
    return {k: strip(v) for k, v in x.items() if k not in ('dateModified', 'datePublished')} if isinstance(x, dict) else x
def norm(t):          # what a reader sees: ignores the date stamps and JSON layout that seo_stamp.py writes
    t = re.sub(r'^last_modified_at:.*\n', '', t, flags=re.M)
    m = re.search(r'^structured_data: *\|\n((?:  .*\n)+)', t, re.M)
    return t[:m.start()] + json.dumps(strip(json.loads(m.group(1))), sort_keys=True) + t[m.end():] if m else t
def write(rel, title, seo, desc, crumbs, sd, body):
    assert len(desc) <= 160 and len(seo) <= 60, (rel, len(desc), len(seo))
    f = f'{R}/{rel}/index.html'
    def page(day):
        out = ['---', 'layout: default', f'title: {json.dumps(title)}', f'seo_title: {json.dumps(seo)}', f'description: {json.dumps(desc)}', 'breadcrumbs:']
        for lab, url in crumbs: out += [f'  - label: {json.dumps(lab)}', f'    url: {url}']
        return '\n'.join(out + [f'last_modified_at: {day}', 'structured_data: |', '  ' + json.dumps(sd, ensure_ascii=False), '---']) + '\n' + CSS + '\n' + body + JS + '\n'
    if os.path.exists(f):
        old = open(f, encoding='utf-8').read(); m = re.search(r'^last_modified_at: *(\S+)', old, re.M)
        if m and norm(page(m.group(1))) == norm(old): return
    os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'w', encoding='utf-8').write(page(TODAY)); changed.append(rel)

def panel(k):
    p = PANEL[k]
    return (f'<span class="pm-tag">{k}</span><h2>{e(p["n"])}</h2><p>{e(p["d"])}</p><h3>Open first</h3><ul>' +
            ''.join(f'<li><a href="{x["u"]}">{e(x["t"])}<i>{x["k"]}</i></a></li>' for x in p['top']) + f'</ul><h3>{e(p["hh"])}</h3><ul class="pm-prob">' +
            ''.join(f'<li><a href="{x["u"]}">{e(x["p"])}</a></li>' for x in p['tr']) + f'</ul><a class="pm-open" href="{p["h"]}">Open {e(p["n"])}: {p["total"]} pages</a>')

# ---------- hub ----------
roles = ''.join(f'<div class="pm-role"><h3>{e(r)}</h3><p>{e(d)}</p><ol>' + ''.join(f'<li><a href="{u}">{e(T(u))}</a></li>' for u in us) +
                f'</ol><a class="pm-go" href="/plant-map/{slug(k)}/">Go to {e(name(k))}</a></div>' for r, d, k, us in ROLES)
stations = ''.join(f'<a class="pm-st{" side" if k in SIDE else ""}" href="/plant-map/{slug(k)}/"><span><b>{e(name(k))}</b><small>{total[k]} pages</small></span><code>{k}</code></a>' for k in ORDER)
cards = ''.join(f'<a class="pm-ucard" href="/plant-map/{slug(k)}/"><code>{k}</code><b>{e(name(k))}</b><span>{e(UNITS[k][3])}</span><i>{total[k]} pages</i></a>' for k in ORDER)
write('plant-map', 'Start Here: Plant Map of PharmaChemE', 'Start Here: Plant Map of Tools and Guides | PharmaChemE',
  'Find PharmaChemE calculators, solvent data, articles and lessons by plant unit: stores, reactor, separation, drying, QC, utilities, safety and engineering.',
  [('Start here', '/plant-map/')],
  {"@context": "https://schema.org", "@type": "CollectionPage", "name": "PharmaChemE Plant Map", "url": SITE + "/plant-map/",
   "description": "Every PharmaChemE calculator, data page, article and lesson, grouped by the plant unit it belongs to.",
   "hasPart": [{"@type": "LearningResource", "name": "Follow one batch through the plant", "url": SITE + "/plant-map/follow-a-batch/"}] +
              [{"@type": "CollectionPage", "name": name(k), "url": f"{SITE}/plant-map/{slug(k)}/"} for k in ORDER]},
f'''<div class="pmap">
<section class="pm-hero">
  <div class="pm-hd">
    <div><h1>Start here</h1><p class="pm-sub">This site is laid out like a pharma plant. Pick the unit you work with, search for what you need, or follow one batch from the solvent tank to QA release.</p></div>
    <div class="pm-stats"><div><b>{ntool}</b>tools</div><div><b>{nsol}</b>solvents</div><div><b>{nart}</b>articles</div></div>
  </div>
  <div class="pm-ways">
    <div class="pm-find" id="pmFind" hidden><label for="pmQ">Know what you need?</label><input type="search" id="pmQ" placeholder="Try toluene, NPSH or batch cooling" autocomplete="off" aria-controls="pmRes"><div class="pm-res" id="pmRes" aria-live="polite"></div></div>
    <a class="pm-tourlink" href="/plant-map/follow-a-batch/"><b>New to a plant? Follow one batch</b><span>Nine short steps, each with the sum an engineer does and a tool to try it with.</span></a>
  </div>
  <div class="pm-stage">
    <div class="pm-mapbox">{SVG}</div>
    <aside class="pm-panel" id="pmPanel" aria-live="polite">{panel("R-200")}</aside>
  </div>
  <nav class="pm-stations" aria-label="Plant units">{stations}</nav>
  <p class="pm-hint">Free. No sign-up.</p>
</section>
<h2 class="pm-sec">Start from your role</h2><p class="pm-secp">Five pages to open first in each role.</p>
<div class="pm-roles">{roles}</div>
<div class="pm-all"><h2 class="pm-sec">All nine units</h2><p class="pm-secp">The same map as a list.</p>
<div class="pm-ugrid">{cards}</div></div>
<p class="pm-lists">Prefer plain lists? See <a href="/calculators/">all calculators</a>, <a href="/articles/">all articles</a>, <a href="/design-tools/">design tools</a> or <a href="/free-process-engineering-tools/">every free tool on one page</a>.</p>
</div>
<script type="application/json" id="pmData">{json.dumps(PANEL, ensure_ascii=False).replace("</", "<" + chr(92) + "/")}</script>
''')

# ---------- unit pages ----------
TABS = ['Calculate', 'Read', 'Learn', 'Data']
for i, k in enumerate(ORDER):
    first = [u for u in FIRST[k] if u in units[k]]
    us = sorted(units[k], key=lambda u: (TABS.index(tagof[u]), first.index(u) if u in first else 99, T(u).lower()))
    cnt = {t: sum(1 for u in us if tagof[u] == t) for t in TABS}
    tabs = f'<button type="button" class="on" data-t="All" aria-pressed="true">All<i>{len(us)}</i></button>' + ''.join(f'<button type="button" data-t="{t}" aria-pressed="false">{t}<i>{cnt[t]}</i></button>' for t in TABS if cnt[t])
    cs = ''.join(f'<a class="pm-card" data-k="{tagof[u]}" href="{u}"><h3>{e(T(u))}</h3><p>{e(pages[u]["s"])}</p><span>{tagof[u]}</span></a>' for u in us)
    cl = ''.join(f'<a class="pm-coll" href="{c["u"]}"><b>{c["n"]}</b><span><strong>{e(c["t"])}</strong>{e(c["s"])}</span></a>' for c in colls[k])
    hp = ''.join(f'<a href="{u}"><b>{e(p)}</b><span>{e(T(u))}</span></a>' for p, u in HELP[k])
    if k in FLOW:
        j = FLOW.index(k); a, b, la, lb = (FLOW[j - 1] if j else None), (FLOW[j + 1] if j + 1 < len(FLOW) else None), 'Upstream', 'Downstream'
    else: a, b, la, lb = ORDER[i - 1], (ORDER[i + 1] if i + 1 < len(ORDER) else None), 'Previous unit', 'Next unit'
    lk = lambda x, lab: f'<a href="/plant-map/{slug(x)}/"><span>{lab}</span>{x} {e(name(x))}</a>' if x else '<a href="/plant-map/"><span>Back to</span>Plant map</a>'
    mini = SVG.replace('class="pfd"', f'class="pfd mini-pfd" data-cur="{k}"', 1)
    hh, hs = hhead(k)
    write(f'plant-map/{slug(k)}', UNITS[k][2], f'{UNITS[k][2].split(":")[0]} Unit: Tools and Guides | PharmaChemE', f'{total[k]} PharmaChemE pages for the {name(k) if k == "Q-500" else name(k).lower()} unit: {UNITS[k][4]}',
      [('Start here', '/plant-map/'), (name(k), f'/plant-map/{slug(k)}/')],
      {"@context": "https://schema.org", "@type": "CollectionPage", "name": UNITS[k][2], "url": f"{SITE}/plant-map/{slug(k)}/", "isPartOf": {"@type": "CollectionPage", "name": "PharmaChemE Plant Map", "url": SITE + "/plant-map/"},
       "mainEntity": {"@type": "ItemList", "numberOfItems": len(us), "itemListElement": [{"@type": "ListItem", "position": n + 1, "url": SITE + u, "name": T(u)} for n, u in enumerate(us)]}},
f'''<div class="pmap pm-unit">
<div class="pm-uhead">
  <div><span class="pm-code">{k}</span><h1>{e(UNITS[k][2])}</h1><p>{e(UNITS[k][3])}</p><div class="pm-cnt">{total[k]} pages in this unit</div></div>
  <div class="pm-mini">{mini}</div>
</div>
{f'<div class="pm-colls">{cl}</div>' if cl else ''}
<div class="pm-cols">
  <details class="pm-trb" open><summary><h2>{e(hh)}</h2></summary><p>{e(hs)}</p>{hp}</details>
  <div class="pm-main">
    <div class="pm-tabs" role="group" aria-label="Filter pages">{tabs}</div>
    <div class="pm-cards" id="pmCards">{cs}</div>
    <button type="button" class="pm-more" id="pmMore" hidden></button>
  </div>
</div>
<nav class="pm-flow" aria-label="Plant units">{lk(a, la)}{lk(b, lb)}</nav>
</div>
''')

# ---------- follow one batch ----------
steps = ''.join(f'''<section class="pm-step" id="step-{n}" data-u="{k}">
  <div class="pm-stepno">{n}</div>
  <h2>{e(h)}</h2>
  <p>{e(what)}</p>
  <div class="pm-sum"><h3>The sum</h3><p>{e(calc)}</p></div>
  <p class="pm-watch"><b>What goes wrong:</b> {e(bad)}</p>
  <p class="pm-stepgo"><a class="pm-try" href="{tu}">{e(tt)}</a><a href="/plant-map/{slug(k)}/">All {e(name(k))} pages</a></p>
  <p class="pm-sofar"><b>Batch so far</b>{e(sofar)}</p>
</section>''' for n, (k, h, what, calc, (tu, tt), bad, sofar) in enumerate(TOUR, 1))
write('plant-map/follow-a-batch', 'Follow One Batch Through a Pharma Plant', 'Follow One Batch Through a Pharma Plant | PharmaChemE',
  'How a batch is made, from solvent tank to QA release: nine short steps with the sum an engineer does at each one, what goes wrong and a free tool to try.',
  [('Start here', '/plant-map/'), ('Follow one batch', '/plant-map/follow-a-batch/')],
  {"@context": "https://schema.org", "@type": "LearningResource", "name": "Follow One Batch Through a Pharma Plant", "url": SITE + "/plant-map/follow-a-batch/", "learningResourceType": "Worked example",
   "educationalLevel": "Beginner", "isAccessibleForFree": True, "teaches": [t[1] for t in TOUR], "datePublished": "2026-12-23",
   "author": {"@type": "Person", "@id": SITE + "/about/#ankush-chopra", "name": "Ankush Chopra", "url": SITE + "/about/"},
   "publisher": {"@type": "Organization", "@id": SITE + "/#organization", "name": "PharmaChemE", "url": SITE + "/"}},
f'''<div class="pmap pm-tour">
<h1>Follow one batch through the plant</h1>
<p class="pm-sub">A reacts with B in toluene to make about 194 kg of a solid product. Nine steps, from the solvent tank to QA release, with the sum an engineer does at each one.</p>
<p class="pm-note">The batch is made up for teaching. The properties of toluene and steam are real; A, B, the product and the vessel are invented.</p>
<div class="pm-tcols">
  <div class="pm-steps">{steps}</div>
  <div class="pm-tmap"><div class="pm-mini">{SVG.replace('class="pfd"', 'class="pfd" data-tour="1" data-cur="T-100"', 1)}</div><p id="pmWhere">T-100 Stores</p></div>
</div>
<h2 class="pm-sec">Where next?</h2>
<div class="pm-ugrid">
  <a class="pm-ucard" href="/games/build-and-run/"><b>Build and Run</b><span>Fit the parts to a pump, reactor or centrifuge, then run it and see what fails.</span></a>
  <a class="pm-ucard" href="/games/plant-operator/"><b>Plant Operator</b><span>Take a shift on the plant and keep the batches on track.</span></a>
  <a class="pm-ucard" href="/plant-tour/"><b>Virtual Plant Tour</b><span>Walk round the equipment in 3D.</span></a>
  <a class="pm-ucard" href="/plant-map/"><b>Plant map</b><span>Go back to the map and pick a unit.</span></a>
</div>
</div>
''')

print('changed:', changed or 'nothing')
print('pages per unit:', {name(k): total[k] for k in ORDER}, '| tools', ntool, 'solvents', nsol, 'articles', nart)
if auto: print('placed by rule (add to placement.json to fix the unit):', *[f'\n  {u} -> {", ".join(k)}' for u, k in auto])
if gone: print('in placement.json but no longer on the site:', gone)
