"""PESO (India) status for every chemical in /solvents/: one row on each page, one column on the index, and /solvents/peso-licence/.
Run: python3 tools/build_peso.py   Safe to run again. Edit the sets below, never the generated rows.
Basis: Petroleum Act 1934 s.2 (liquid hydrocarbons and inflammable mixtures containing them), Inflammable Substances Act 1952 s.3
(acetone, ethyl alcohol, methyl alcohol, wood naphtha), PESO 'List of Petroleum Requiring License', Gas Cylinders Rules 2016."""
import re, os, json, html, glob
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(R)
NAMED_P = {'benzene', 'toluene', 'xylene', 'n-hexane'}
NAMED_I = {'acetone', 'ethanol', 'methanol'}
HC = {'n-heptane', 'n-octane', 'isooctane', 'n-pentane', 'cyclohexane', 'methylcyclohexane', 'cumene', 'ethylbenzene', 'mesitylene', 'petroleum-ether'}
MIX = {'n-butyllithium': 'hexane', 'special-denatured-spirit': 'ethyl alcohol', 'sodium-methoxide': 'methanol', 'sodium-hydride': 'mineral oil'}
GAS = {'chlorine', 'ethylene-oxide'}
ix = open('solvents/index.html').read()
txt = lambda h: html.unescape(re.sub('<[^>]+>', '', h))
def flash(s):
    p = open(f'solvents/{s}/index.html').read(); f = txt(re.search(r'Flash point</th><td>(.*?)</td>', p)[1]).replace('−', '-')
    n = [float(x) for x in re.findall(r'(?<![\d.])-?\d+(?:\.\d+)?(?= ?(?:to|°C|$))', f.split('(')[0].split('.')[0])]
    return f, (min(n) if n else None), (max(n) if n else None)
def cls(v): return 'A' if v < 23 else 'B' if v < 65 else 'C' if v < 93 else None
WHY = {'A': 'flash point below 23 &deg;C', 'B': 'flash point 23 &deg;C or above but below 65 &deg;C', 'C': 'flash point 65 &deg;C or above but below 93 &deg;C'}
D = []
for m in re.finditer(r'<tr data-q="([^"]*)">(.*?)</tr>', ix, re.S):
    s = re.search(r'/solvents/([^/]+)/', m[2])[1]; name = txt(re.search(r'<a[^>]*>(.*?)</a>', m[2])[1]); f, lo, hi = flash(s)
    c = cls(lo) if lo is not None else None; c2 = cls(hi) if hi is not None else None
    k = 'named' if s in NAMED_P | NAMED_I else 'hc' if s in HC else 'mix' if s in MIX else 'gas' if s in GAS else 'no' if c else 'nf'
    D.append(dict(s=s, n=name, q=html.unescape(m[1]), k=k, c=c, c2=c2, f=re.sub(r'\s*\(closed cup.*', '', f).split('. ')[0]))
assert len(D) == 138, len(D)
def short(d):
    return {'named': f"Class {d['c']}", 'hc': f"Class {d['c']}", 'mix': 'Ask PESO' if d['s'] in ('sodium-hydride', 'sodium-methoxide') else f"Class {d['c']}", 'gas': 'Gas rules', 'no': 'Not named', 'nf': 'No'}[d['k']]
def long(d):
    k, c, s = d['k'], d['c'], d['s']
    if s in NAMED_P: return f"Yes, petroleum <b>Class {c}</b> ({WHY[c]}). Named in PESO&rsquo;s list of petroleum"
    if s in NAMED_I: return f"Yes, <b>Class {c}</b> ({WHY[c]}). Named in the Inflammable Substances Act, 1952, so the Petroleum Rules apply"
    if k == 'hc': return f"Yes, petroleum <b>Class {c}</b> ({WHY[c]}). It is a liquid hydrocarbon, which is how the Petroleum Act defines petroleum"
    if s == 'n-butyllithium': return 'Yes, petroleum <b>Class A</b>. The solution is a flammable mixture that contains a liquid hydrocarbon (hexane)'
    if s == 'special-denatured-spirit': return 'Yes, <b>Class A</b> (flash point below 23 &deg;C), as ethyl alcohol. PESO&rsquo;s FAQ mentions 99.5 % alcohol, so confirm for a weaker grade. State excise rules apply too'
    if s == 'sodium-methoxide': return 'Ask PESO. The methanol it is dissolved in is covered (Class A), but the law does not name this solution'
    if s == 'sodium-hydride': return 'Ask PESO. It is supplied in mineral oil, and a flammable solid mixture containing a liquid hydrocarbon fits the wording of the Petroleum Act'
    if k == 'gas': return 'Yes, as a toxic compressed gas: Gas Cylinders Rules, 2016 for cylinders and tonners, and the SMPV(U) Rules, 2016 for a pressure vessel above 1,000 litres. Not under the Petroleum Rules'
    if k == 'no':
        g = f"Class {c}" if d['c2'] == c or not d['c2'] else f"Class {c} or {d['c2']}" if d['c2'] else f"Class {c}"
        return f"Not named in the Petroleum Act or the Inflammable Substances Act. A flammable mixture with a liquid hydrocarbon is covered. Its flash point matches {g}, so store it to that standard and get PESO&rsquo;s view in writing"
    return 'Not under the Petroleum Rules: ' + ('flash point is 93 &deg;C or above' if re.search(r'\d', d['f']) else 'it is a solid, not petroleum' if 'solid' in d['f'] else 'it has no flash point in normal tests' if 'no flash' in d['f'] else 'it is not flammable')
for d in D:
    p = f"solvents/{d['s']}/index.html"; t = open(p).read()
    t = re.sub(r'\n      <tr class="sv-peso">.*?</tr>', '', t)
    row = f"\n      <tr class=\"sv-peso\"><th>PESO licence (India)</th><td>{long(d)}. <a href=\"{{{{ '/solvents/peso-licence/' | relative_url }}}}?s={d['s']}\">Check your quantity &rarr;</a></td></tr>"
    a = '<tr class="sv-sec"><th colspan="2">Health and regulatory</th></tr>'; assert t.count(a) == 1, p
    open(p, 'w').write(t.replace(a, a + row))
# index column, next to the name so it shows on a phone
ix = re.sub(r'<th class="sv-pc">.*?</th>', '', ix); ix = re.sub(r'<td class="sv-pc">.*?</td>', '', ix)
ix = ix.replace('<thead><tr><th>Solvent</th>', '<thead><tr><th>Solvent</th><th class="sv-pc">PESO (India)</th>')
B = {d['s']: d for d in D}
def cell(m):
    d = B[m[2]]; return f"{m[1]}<td class=\"sv-pc\"><a href=\"{{{{ '/solvents/peso-licence/' | relative_url }}}}?s={d['s']}\">{short(d)}</a></td>"
ix, n = re.subn(r"(<tr data-q=\"[^\"]*\"><td><a href=\"\{\{ '/solvents/([^/]+)/' \| relative_url \}\}\">.*?</a></td>)", cell, ix); assert n == 138, n
open('solvents/index.html', 'w').write(ix)
json.dump([dict(s=d['s'], n=d['n'], q=d['q'], k=d['k'], c=d['c'] or '', c2=d['c2'] or '', f=d['f'], t=long(d)) for d in D], open('assets/data/peso.json', 'w'), ensure_ascii=False, separators=(',', ':'))
# tables on the PESO page
P = 'solvents/peso-licence/index.html'
if os.path.exists(P):
    t = open(P).read()
    L = lambda d: f"<a href=\"{{{{ '/solvents/{d['s']}/' | relative_url }}}}\">{html.escape(d['n'])}</a>"
    yes = sorted([d for d in D if d['k'] in ('named', 'hc') or d['s'] in ('n-butyllithium', 'special-denatured-spirit')], key=lambda d: (d['c'], d['n'].lower().lstrip('n-')))
    why = lambda d: 'Named in PESO&rsquo;s list' if d['s'] in NAMED_P else 'Named in the Inflammable Substances Act' if d['s'] in NAMED_I else 'As ethyl alcohol' if d['s'].startswith('special') else 'Mixture containing hexane' if d['s'] == 'n-butyllithium' else 'Liquid hydrocarbon'
    ty = ''.join(f"<tr><td>{L(d)}</td><td>Class {d['c']}</td><td>{html.escape(d['f'])}</td><td>{why(d)}</td></tr>" for d in yes)
    no = [d for d in D if d['k'] == 'no']
    tn = ''.join(f"<tr><th>{g}</th><td>{', '.join(L(d) for d in sorted(x, key=lambda d: d['n'].lower()))}</td></tr>" for g, x in (('Below 23 &deg;C', [d for d in no if d['c'] == 'A']), ('23 to below 65 &deg;C', [d for d in no if d['c'] == 'B']), ('65 to below 93 &deg;C', [d for d in no if d['c'] == 'C'])))
    t = re.sub(r'(<!-- yes:start -->).*?(<!-- yes:end -->)', lambda m: m[1] + ty + m[2], t, flags=re.S); t = re.sub(r'(<!-- no:start -->).*?(<!-- no:end -->)', lambda m: m[1] + tn + m[2], t, flags=re.S)
    open(P, 'w').write(t)
from collections import Counter
print(Counter(d['k'] for d in D), Counter((d['k'], d['c']) for d in D if d['k'] in ('named', 'hc', 'mix')))
if __name__ == '__main__' and os.environ.get('V'): [print(d['s'], '|', d['f'], '|', short(d), '|', d['c2']) for d in D]
