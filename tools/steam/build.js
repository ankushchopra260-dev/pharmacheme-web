/* Builds the steam pages from IAPWS-IF97 (assets/js/if97.js):
   calculators/steam-tables/full-table/, calculators/steam-tables/how-to-read/ (numbers only, text is in learn.html),
   calculators/steam-tables/mollier-chart/ (page shell; the chart is drawn in the browser by assets/js/steam-chart.js).
   Run: node tools/steam/build.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const I = require(path.join(ROOT, 'assets/js/if97.js'));
const KJ = 4.1868, ATM = 1.01325, TODAY = '2026-12-08';

const fx = (x, d) => x.toFixed(d);
function sig(x, n) { // significant figures, no exponent for the range used here
  if (x === 0) return '0';
  const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(x))));
  return x.toFixed(d);
}
function satT(tc) { const T = tc + 273.15, P = I.psat(T); return { T: tc, P: P * 10, L: I.region1(T, P), V: I.region2(T, P) }; }
function satP(ba) { const s = I.sat(ba / 10); return { T: s.T - 273.15, P: ba, L: s.L, V: s.V }; }
// energy cell: kcal shown, kJ in data-j
const E = (kj, d) => '<td data-j="' + fx(kj, d) + '">' + fx(kj / KJ, d) + '</td>';
const z0 = v => Math.abs(v) < 5e-5 ? 0 : v;
const S = (kj) => '<td data-j="' + fx(z0(kj), 4) + '">' + fx(z0(kj / KJ), 4) + '</td>';
const H = (kcal, kj) => '<th scope="col"><span class="u-k">' + kcal + '</span><span class="u-j" hidden>' + kj + '</span></th>';

/* ---------- Table 1: saturated steam by temperature ---------- */
const tRows = [0.01];
for (let t = 5; t <= 350; t += 5) tRows.push(t);
function satRow(s, first) {
  const g = s.P - ATM;
  return '<tr data-k="' + first.k + '"><th scope="row">' + first.label + '</th>' + first.next +
    E(s.L.h, 1) + E(s.V.h - s.L.h, 1) + E(s.V.h, 1) +
    '<td>' + sig(s.V.v, 4) + '</td><td>' + sig(1 / s.V.v, 4) + '</td><td>' + sig(s.L.v * 1000, 4) + '</td>' + S(s.L.s) + S(s.V.s) + '</tr>';
  void g;
}
const commonHead = H('h<sub>f</sub><br>kcal/kg', 'h<sub>f</sub><br>kJ/kg') + H('h<sub>fg</sub><br>kcal/kg', 'h<sub>fg</sub><br>kJ/kg') + H('h<sub>g</sub><br>kcal/kg', 'h<sub>g</sub><br>kJ/kg') +
  '<th scope="col">v<sub>g</sub><br>m³/kg</th><th scope="col">ρ<sub>g</sub><br>kg/m³</th><th scope="col">v<sub>f</sub><br>L/kg</th>' +
  H('s<sub>f</sub><br>kcal/kg·K', 's<sub>f</sub><br>kJ/kg·K') + H('s<sub>g</sub><br>kcal/kg·K', 's<sub>g</sub><br>kJ/kg·K');
let t1 = '<table class="st-t" id="tbl-t"><caption>Saturated steam by temperature, 0.01 to 350 °C</caption><thead><tr><th scope="col">T<br>°C</th><th scope="col">P<br>bar abs</th><th scope="col">P<br>barg</th>' + commonHead + '</tr></thead><tbody>';
for (const tc of tRows) {
  const s = satT(tc), g = s.P - ATM;
  t1 += satRow(s, { k: tc, label: tc === 0.01 ? '0.01' : String(tc), next: '<td>' + sig(s.P, 4) + '</td><td>' + (g < 0 ? '<span class="st-vac">' + fx(g, 3) + '</span>' : (g < 10 ? fx(g, 3) : fx(g, 2))) + '</td>' });
}
t1 += '</tbody></table>';

/* ---------- Table 2: saturated steam by pressure ---------- */
const vac = [0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.10, 0.15, 0.20, 0.25, 0.30, 0.40, 0.50, 0.60, 0.70, 0.80, 0.90];
const gauge = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 25, 26, 28, 30, 32, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 110, 120, 140, 160];
let t2 = '<table class="st-t" id="tbl-p"><caption>Saturated steam by pressure, 0.01 bar abs (deep vacuum) to 160 barg</caption><thead><tr><th scope="col">P<br>barg</th><th scope="col">P<br>bar abs</th><th scope="col">mmHg<br>abs</th><th scope="col">T<sub>sat</sub><br>°C</th>' + commonHead + '</tr></thead><tbody>';
const pRow = (ba) => {
  const s = satP(ba), g = ba - ATM, mm = ba * 750.0617;
  return satRow(s, { k: fx(g, 4), label: g < 0 ? '<span class="st-vac">' + fx(g, 3) + '</span>' : String(+fx(g, 2)), next: '<td>' + sig(ba, 4) + '</td><td>' + (ba < 1.2 ? fx(mm, 0) : '') + '</td><td>' + fx(s.T, 2) + '</td>' });
};
for (const ba of vac) t2 += pRow(ba);
for (const g of gauge) t2 += pRow(g + ATM);
t2 += '</tbody></table>';

/* ---------- Table 3: superheated steam grid ---------- */
const supP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60, 80, 100];
const supT = [120, 150, 180, 200, 220, 250, 280, 300, 350, 400, 450, 500, 550, 600];
function grid(kind) {
  const unit = kind === 'h' ? ['kcal/kg', 'kJ/kg'] : kind === 's' ? ['kcal/kg·K', 'kJ/kg·K'] : ['m³/kg', 'm³/kg'];
  const name = { h: 'Enthalpy h', v: 'Specific volume v', s: 'Entropy s' }[kind];
  let t = '<table class="st-t st-grid" id="tbl-s' + kind + '"' + (kind === 'h' ? '' : ' hidden') + '><caption>Superheated steam: ' + name.toLowerCase() + ', <span class="u-k">' + unit[0] + '</span><span class="u-j" hidden>' + unit[1] + '</span>. Blank cells are below the boiling point: the water is liquid there.</caption><thead><tr><th scope="col">P<br>barg</th><th scope="col">T<sub>sat</sub><br>°C</th><th scope="col">Sat.<br>steam</th>';
  for (const tc of supT) t += '<th scope="col">' + tc + ' °C</th>';
  t += '</tr></thead><tbody>';
  for (const g of supP) {
    const ba = g + ATM, s = satP(ba);
    const cell = (r) => kind === 'h' ? E(r.h, 1) : kind === 's' ? S(r.s) : '<td>' + sig(r.v, 4) + '</td>';
    t += '<tr data-k="' + g + '"><th scope="row">' + g + '</th><td>' + fx(s.T, 1) + '</td>' + cell(s.V).replace('<td', '<td class="st-sat"');
    for (const tc of supT) {
      if (tc <= s.T + 0.05) { t += '<td class="st-liq" aria-label="liquid water"></td>'; continue; }
      const r = I.pt(tc + 273.15, ba / 10);
      if (!r || r.region !== 2) throw new Error('not region 2 at ' + g + ' barg ' + tc);
      t += cell(r);
    }
    t += '</tr>';
  }
  return t + '</tbody></table>';
}
const t3 = grid('h') + grid('v') + grid('s');

/* ---------- checks against IAPWS verification values and common table values ---------- */
(function check() {
  const near = (a, b, tol, msg) => { if (Math.abs(a - b) > tol) throw new Error(msg + ': ' + a + ' vs ' + b); };
  near(I.tsat(0.1), 372.755919, 1e-5, 'Tsat 0.1 MPa');
  near(I.psat(300), 0.00353658941, 1e-10, 'psat 300 K');
  near(I.region1(300, 3).h, 115.331273, 1e-5, 'r1 h');
  near(I.region2(300, 0.0035).h, 2549.91145, 1e-4, 'r2 h');
  near(I.region2(700, 30).v, 0.00542946619, 1e-9, 'r2 v');
  near(satT(100).P, 1.01418, 1e-4, 'psat 100 C');
})();

function page(fm, body) { return '---\n' + fm + '\n---\n' + body; }
const css = '<link rel="stylesheet" href="{{ \'/assets/css/articles.css\' | relative_url }}?v={{ site.time | date: \'%s\' }}">\n<link rel="stylesheet" href="{{ \'/assets/css/steam.css\' | relative_url }}?v={{ site.time | date: \'%s\' }}">\n';
const js = (...f) => f.map(n => '<script src="{{ \'/assets/js/' + n + '\' | relative_url }}?v={{ site.time | date: \'%s\' }}"></script>').join('\n') + '\n';
const crumbs = (label, url) => 'breadcrumbs:\n  - label: "Calculators"\n    url: /calculators/\n  - label: "Steam Tables"\n    url: /calculators/steam-tables/\n  - label: "' + label + '"\n    url: ' + url + '\n';
const strip = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
function ld(obj) { return 'structured_data: |\n' + JSON.stringify(obj, null, 2).split('\n').map(l => '  ' + l).join('\n') + '\n'; }
function faqLD(faq) { return { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) }; }
const pub = { '@type': 'Organization', '@id': 'https://www.pharmacheme.in/#organization', name: 'PharmaChemE', url: 'https://www.pharmacheme.in/' };
const steamNav = (here) => '<nav class="st-family" aria-label="Steam table pages">' + [
  ['/calculators/steam-tables/', 'Calculator: any pressure'], ['/calculators/steam-tables/full-table/', 'Full steam table'],
  ['/calculators/steam-tables/mollier-chart/', 'Mollier and T–s chart'], ['/calculators/steam-tables/how-to-read/', 'How to read a steam table']
].map(([u, t]) => u === here ? '<span aria-current="page">' + t + '</span>' : '<a href="{{ \'' + u + '\' | relative_url }}">' + t + '</a>').join('') + '</nav>\n';
const related = '<div class="related-box">\n  <h3>Related</h3>\n  <a href="{{ \'/calculators/steam-heating-calculator/\' | relative_url }}">Steam needed to heat a batch</a>\n  <a href="{{ \'/utilities/steam-boiler/\' | relative_url }}">Steam &amp; Boiler: fuel, flash steam and trap losses</a>\n  <a href="{{ \'/whiteboard/steam-and-steam-traps/\' | relative_url }}">Steam and steam traps: whiteboard lesson</a>\n  <a href="{{ \'/utilities/mee-steam-economy/\' | relative_url }}">MEE steam economy</a>\n  <a href="{{ \'/articles/steam-system-efficiency/\' | relative_url }}">Steam system efficiency</a>\n</div>\n';
function write(rel, txt) { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); }

/* ---------- Page: full table ---------- */
{
  const s3 = satP(3 + ATM), s0 = satP(ATM), s10 = satP(10 + ATM);
  const faq = [
    ['What is the steam temperature at 3 barg?', 'Saturated steam at 3 barg (4.013 bar abs) is at ' + fx(s3.T, 1) + ' °C. Its latent heat h<sub>fg</sub> is ' + fx((s3.V.h - s3.L.h) / KJ, 1) + ' kcal/kg and the steam enthalpy h<sub>g</sub> is ' + fx(s3.V.h / KJ, 1) + ' kcal/kg.'],
    ['What is the latent heat of steam in kcal/kg?', 'At atmospheric pressure (0 barg, 100 °C) the latent heat of steam is ' + fx((s0.V.h - s0.L.h) / KJ, 1) + ' kcal/kg (' + fx(s0.V.h - s0.L.h, 0) + ' kJ/kg). It falls as pressure rises: ' + fx((s3.V.h - s3.L.h) / KJ, 1) + ' kcal/kg at 3 barg and ' + fx((s10.V.h - s10.L.h) / KJ, 1) + ' kcal/kg at 10 barg.'],
    ['Why does this steam table stop at 350 °C?', 'Above 350 °C on the saturation line, water is close to its critical point (374 °C, 220.6 bar abs) and IAPWS-IF97 uses a separate set of equations (region 3) for it. Process plant steam is far below this, so the table covers 0.01 to 350 °C and up to 160 barg.'],
    ['Is this steam table in kcal or kJ?', 'Both. The table opens in kcal/kg and kcal/kg·K, which most Indian plants use. The kJ button switches every enthalpy and entropy column to kJ/kg and kJ/kg·K. 1 kcal = 4.1868 kJ.']
  ];
  const fm = 'layout: default\ntitle: "Steam Table in kcal/kg: Saturated and Superheated Steam (IAPWS-IF97)"\nseo_title: "Full Steam Table in kcal/kg, Printable (IAPWS-IF97)"\ndescription: "Full steam table in kcal/kg and kJ/kg: saturated steam by temperature and by pressure (vacuum to 160 barg) and superheated steam to 600 °C. Printable."\nkeywords: "steam table, steam table kcal, saturated steam table, superheated steam table, steam table pdf, latent heat of steam, steam table barg"\n' +
    ld({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'Dataset', name: 'Steam table: saturated and superheated steam (IAPWS-IF97)', url: 'https://www.pharmacheme.in/calculators/steam-tables/full-table/', description: 'Saturated steam properties from 0.01 to 350 °C and 0.01 bar abs to 160 barg, and superheated steam enthalpy, specific volume and entropy to 600 °C and 100 barg, in kcal and kJ, calculated from IAPWS-IF97.', creator: pub, isAccessibleForFree: true, license: 'https://www.pharmacheme.in/terms/', variableMeasured: ['Saturation temperature', 'Pressure', 'Enthalpy', 'Latent heat', 'Specific volume', 'Entropy'] },
      faqLD(faq)] }) + crumbs('Full steam table', '/calculators/steam-tables/full-table/') + 'last_modified_at: ' + TODAY;
  const body = css + '<div class="container article-body st-page st-wide">\n<h1>Steam Table: Saturated and Superheated Steam in kcal/kg</h1>\n' +
    '<p class="art-lede">The full steam table on one page: saturated steam by temperature and by pressure, from deep vacuum to 160 barg, and superheated steam up to 600 °C. Every value is calculated from IAPWS-IF97, the same standard boiler and turbine makers use. Values are in kcal/kg; switch to kJ/kg with one tap. Print it or save it as a PDF for the control room.</p>\n' + steamNav('/calculators/steam-tables/full-table/') +
    '<div class="st-bar" role="group" aria-label="Table options"><div class="st-tabs" role="tablist" aria-label="Choose a table"><button type="button" role="tab" aria-selected="true" aria-controls="st-p" id="tab-p">By pressure</button><button type="button" role="tab" aria-selected="false" aria-controls="st-t" id="tab-t">By temperature</button><button type="button" role="tab" aria-selected="false" aria-controls="st-s" id="tab-s">Superheated</button></div>' +
    '<div class="st-units" role="group" aria-label="Units"><button type="button" data-u="k" aria-pressed="true">kcal</button><button type="button" data-u="j" aria-pressed="false">kJ</button></div><button type="button" class="btn btn-outline btn-sm st-print">Print or save PDF</button></div>\n' +
    '<section class="st-sec" id="st-p" role="tabpanel" aria-labelledby="tab-p"><form class="st-find" data-t="tbl-p" data-kind="p"><label for="fp">Find a pressure</label><input id="fp" type="number" step="any" inputmode="decimal" placeholder="e.g. 3.7"><select aria-label="Pressure unit"><option value="barg">barg</option><option value="bara">bar abs</option><option value="kscg">kg/cm² g</option><option value="mmhga">mmHg abs</option></select><button type="submit" class="btn btn-primary btn-sm">Find</button><output class="st-out" aria-live="polite"></output></form><div class="st-wrap" tabindex="0" aria-label="Saturated steam by pressure, scrollable">' + t2 + '</div></section>\n' +
    '<section class="st-sec" id="st-t" role="tabpanel" aria-labelledby="tab-t" hidden><form class="st-find" data-t="tbl-t" data-kind="t"><label for="ft">Find a temperature</label><input id="ft" type="number" step="any" inputmode="decimal" placeholder="e.g. 143"><span class="st-unit">°C</span><button type="submit" class="btn btn-primary btn-sm">Find</button><output class="st-out" aria-live="polite"></output></form><div class="st-wrap" tabindex="0" aria-label="Saturated steam by temperature, scrollable">' + t1 + '</div></section>\n' +
    '<section class="st-sec" id="st-s" role="tabpanel" aria-labelledby="tab-s" hidden><div class="st-sub" role="group" aria-label="Property"><button type="button" data-g="h" aria-pressed="true">Enthalpy h</button><button type="button" data-g="v" aria-pressed="false">Specific volume v</button><button type="button" data-g="s" aria-pressed="false">Entropy s</button></div><form class="st-find" data-kind="s"><label for="fsp">Any point</label><input id="fsp" type="number" step="any" inputmode="decimal" placeholder="e.g. 10" aria-label="Pressure in barg"><span class="st-unit">barg</span><input id="fst" type="number" step="any" inputmode="decimal" placeholder="e.g. 250" aria-label="Temperature in °C"><span class="st-unit">°C</span><button type="submit" class="btn btn-primary btn-sm">Find</button><output class="st-out" aria-live="polite"></output></form><div class="st-wrap" tabindex="0" aria-label="Superheated steam, scrollable">' + t3 + '</div></section>\n' +
    '<h2 id="columns">What the columns mean</h2>\n<ul>\n<li><b>barg and bar abs:</b> gauge pressure is what the plant gauge shows; absolute pressure adds the atmosphere (1.01325 bar). Steam tables work in absolute pressure, so 3 barg is 4.013 bar abs. Negative barg means vacuum.</li>\n<li><b>T<sub>sat</sub>:</b> the temperature at which steam condenses (and water boils) at that pressure. This is the temperature your jacket or coil sees.</li>\n<li><b>h<sub>f</sub>:</b> heat in 1 kg of boiling water (condensate) at that pressure, measured from water at 0 °C.</li>\n<li><b>h<sub>fg</sub>:</b> latent heat, the heat 1 kg of steam gives when it condenses. This is the number for heating duty.</li>\n<li><b>h<sub>g</sub>:</b> total heat in 1 kg of dry saturated steam: h<sub>g</sub> = h<sub>f</sub> + h<sub>fg</sub>.</li>\n<li><b>v<sub>g</sub> and ρ<sub>g</sub>:</b> volume and density of the steam, for line and valve sizing. v<sub>f</sub> is the water volume in litres per kg.</li>\n<li><b>s<sub>f</sub> and s<sub>g</sub>:</b> entropy, used for turbines, ejectors and the Mollier chart.</li>\n</ul>\n' +
    '<p>For a step-by-step guide with plant examples, read <a href="{{ \'/calculators/steam-tables/how-to-read/\' | relative_url }}">how to read a steam table</a>. For a pressure that is not in the table, the Find box above calculates it exactly, so you do not need to interpolate.</p>\n' +
    '<p class="st-print-foot">Printed from www.pharmacheme.in/calculators/steam-tables/full-table/. Calculated from IAPWS-IF97.</p>\n<div class="art-note st-src"><b>Source and accuracy</b><p>Calculated from the IAPWS Industrial Formulation 1997 (IAPWS R7-97, 2012), regions 1, 2 and 4, and checked against the verification values in the release. Enthalpy and entropy are zero for liquid water at the triple point (0.01 °C), as in standard steam tables. 1 kcal = 4.1868 kJ (International Table calorie). Gauge pressures assume a 1.01325 bar atmosphere; at high altitude use bar abs.</p></div>\n' +
    '<h2 id="faq">Frequently asked questions</h2>\n' + faq.map(([q, a]) => '<h3>' + q + '</h3>\n<p>' + a + '</p>\n').join('') + related + '</div>\n' + js('if97.js', 'steam-tables.js');
  write('calculators/steam-tables/full-table/index.html', page(fm, body));
}

/* ---------- Page: Mollier / T-s chart ---------- */
{
  const faq = [
    ['What is a Mollier chart?', 'A Mollier chart plots the enthalpy of steam against its entropy (an h–s diagram). Lines of constant pressure and temperature are drawn on it, so you can read the state of steam and follow a process, such as expansion through a turbine or a pressure-reducing valve, as a line on the chart.'],
    ['How do you read a T–s diagram for steam?', 'The dome is the saturation line. Left of it the water is liquid, inside it is a mix of water and steam (wet steam), and right of it the steam is superheated. Horizontal lines inside the dome are boiling at constant temperature and pressure. The width of the dome at a temperature, times that temperature in kelvin, is the latent heat.'],
    ['Why is a throttling valve a horizontal line on the Mollier chart?', 'A pressure-reducing valve does not add or remove heat or work, so the enthalpy of the steam stays the same. On an h–s chart that is a horizontal line moving to the right. Saturated steam throttled from 10 barg to 1 barg ends up at about 156 °C, superheated by about 35 °C.']
  ];
  const fm = 'layout: default\ntitle: "Interactive Mollier Chart (h–s) and T–s Diagram for Steam"\nseo_title: "Interactive Mollier Chart and T–s Diagram for Steam"\ndescription: "Interactive Mollier (h–s) chart and T–s diagram for steam in kcal and °C. Tap any point to read pressure, temperature, enthalpy, entropy and dryness."\nkeywords: "mollier chart, mollier diagram steam, h-s diagram, T-s diagram steam, steam chart, interactive mollier chart"\n' +
    ld({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebApplication', name: 'Interactive Mollier chart and T–s diagram for steam', url: 'https://www.pharmacheme.in/calculators/steam-tables/mollier-chart/', applicationCategory: 'EngineeringApplication', operatingSystem: 'Any', description: 'Interactive Mollier (h–s) chart and T–s diagram for steam in kcal and °C. Tap any point to read pressure, temperature, enthalpy, entropy and dryness.', offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' }, publisher: pub },
      faqLD(faq)] }) + crumbs('Mollier and T–s chart', '/calculators/steam-tables/mollier-chart/') + 'last_modified_at: ' + TODAY;
  const body = css + '<div class="container article-body st-page st-wide">\n<h1>Interactive Mollier Chart and T–s Diagram for Steam</h1>\n' +
    '<p class="art-lede">Tap or drag anywhere on the chart to read the steam there: pressure, temperature, enthalpy, entropy, and dryness or degrees of superheat. Switch between the Mollier (h–s) chart and the T–s diagram. Every point is calculated from IAPWS-IF97, not read off a picture.</p>\n' + steamNav('/calculators/steam-tables/mollier-chart/') +
    '<div class="sc" id="sc"><div class="sc-bar"><div class="st-tabs" role="tablist" aria-label="Chart"><button type="button" role="tab" aria-selected="true" data-view="hs">Mollier h–s</button><button type="button" role="tab" aria-selected="false" data-view="ts">T–s diagram</button></div><div class="st-units" role="group" aria-label="Units"><button type="button" data-u="k" aria-pressed="true">kcal</button><button type="button" data-u="j" aria-pressed="false">kJ</button></div></div>' +
    '<div class="sc-fig"><svg class="sc-svg" role="img" aria-labelledby="sc-title sc-desc"><title id="sc-title">Steam chart</title><desc id="sc-desc">Saturation dome with lines of constant pressure and temperature. Use the form below the chart to place a point without a mouse.</desc></svg><noscript><p>The chart needs JavaScript. The <a href="{{ \'/calculators/steam-tables/full-table/\' | relative_url }}">full steam table</a> has the same data.</p></noscript></div>' +
    '<div class="sc-read" aria-live="polite"><p class="sc-hint">Tap the chart to read a point.</p></div>' +
    '<form class="sc-form"><fieldset><legend>Place a point</legend><label>Pressure <input name="p" type="number" step="any" inputmode="decimal" value="10"></label><select name="pu" aria-label="Pressure unit"><option value="barg">barg</option><option value="bara">bar abs</option></select><label>and <select name="m" aria-label="Second property"><option value="t">temperature, °C</option><option value="x">dryness, 0 to 1</option></select></label><input name="v" type="number" step="any" inputmode="decimal" value="250" aria-label="Value"><button type="submit" class="btn btn-primary btn-sm">Show</button><button type="button" class="btn btn-outline btn-sm sc-prv">Add a pressure-reducing valve to</button><input name="p2" type="number" step="any" inputmode="decimal" value="1" aria-label="Downstream pressure, barg"><span class="st-unit">barg</span></fieldset></form></div>\n' +
    '<h2 id="read">How to use the chart</h2>\n<ul>\n<li><b>Saturation dome:</b> the thick curve. Inside it the steam is wet (a mix of steam and water); the dryness lines show the fraction that is steam. Right of it the steam is superheated.</li>\n<li><b>Pressure lines</b> (brass) are labelled in bar abs. On the Mollier chart they rise steeply to the right; on the T–s diagram they run flat across the dome, because boiling happens at constant temperature.</li>\n<li><b>Temperature lines</b> (blue, Mollier chart only) flatten out as steam becomes more superheated, because hot, low-pressure steam behaves almost like an ideal gas.</li>\n<li><b>Pressure-reducing valve:</b> enter the steam state, then the downstream pressure, and the chart draws the valve as a horizontal line (constant enthalpy). You can see how much superheat you get after the valve.</li>\n</ul>\n' +
    '<div class="art-note"><b>Range</b><p>The chart covers 0.006 to 100 bar abs and up to 600 °C, which covers process and utility steam. Near the critical point (above 350 °C on the saturation line) the dome is drawn dashed: IAPWS-IF97 uses a separate set of equations there that this page does not include.</p></div>\n' +
    '<h2 id="faq">Frequently asked questions</h2>\n' + faq.map(([q, a]) => '<h3>' + q + '</h3>\n<p>' + a + '</p>\n').join('') + related + '</div>\n' + js('if97.js', 'steam-chart.js');
  write('calculators/steam-tables/mollier-chart/index.html', page(fm, body));
}

/* ---------- Page: how to read (text in learn.html with {{n:...}} number markers) ---------- */
{
  const N = {};
  const add = (k, v) => { N[k] = v; };
  const sg = g => satP(g + ATM);
  const hfg = s => (s.V.h - s.L.h) / KJ;
  // gauge vs absolute
  const s3g = sg(3), s3a = satP(3);
  add('t3g', fx(s3g.T, 1)); add('t3a', fx(s3a.T, 1)); add('dt3', fx(s3g.T - s3a.T, 1));
  add('hfg3', fx(hfg(s3g), 1)); add('hf3', fx(s3g.L.h / KJ, 1)); add('hg3', fx(s3g.V.h / KJ, 1)); add('vg3', sig(s3g.V.v, 3));
  // example 1: batch heating
  const Q1 = 4000 * 0.5 * (110 - 30);
  add('q1', Q1.toLocaleString('en-IN')); add('m1', fx(Q1 / hfg(s3g), 0));
  const s1 = sg(1); add('hf1', fx(s1.L.h / KJ, 1));
  // example 2: pressure choice
  const s8 = sg(8); add('t8', fx(s8.T, 1)); add('hfg8', fx(hfg(s8), 1)); add('m1_8', fx(Q1 / hfg(s8), 0));
  add('pct38', fx((hfg(s3g) / hfg(s8) - 1) * 100, 1));
  // example 3: flash
  const s7 = sg(7), s0 = sg(0);
  add('hf7', fx(s7.L.h / KJ, 1)); add('hf0', fx(s0.L.h / KJ, 1)); add('hfg0', fx(hfg(s0), 1));
  const fl = (s7.L.h - s0.L.h) / (s0.V.h - s0.L.h); add('fl7', fx(fl * 100, 1)); add('fl7kg', fx(fl * 1000, 0));
  const s1b = sg(1), fl1 = (s7.L.h - s1b.L.h) / (s1b.V.h - s1b.L.h); add('fl71', fx(fl1 * 100, 1)); add('hf1b', fx(s1b.L.h / KJ, 1)); add('hfg1b', fx(hfg(s1b), 1));
  // example 4: wet steam
  const s5 = sg(5); add('hf5', fx(s5.L.h / KJ, 1)); add('hfg5', fx(hfg(s5), 1)); add('t5', fx(s5.T, 1));
  add('hw5', fx((s5.L.h + 0.95 * (s5.V.h - s5.L.h)) / KJ, 1)); add('lat95', fx(0.95 * hfg(s5), 1)); add('m95', fx((1 / 0.95 - 1) * 100, 1));
  // example 5: superheat
  const s10 = sg(10), r = I.pt(250 + 273.15, (10 + ATM) / 10);
  add('t10', fx(s10.T, 1)); add('sh10', fx(250 - s10.T, 1)); add('h10_250', fx(r.h / KJ, 1)); add('hg10', fx(s10.V.h / KJ, 1)); add('hf10', fx(s10.L.h / KJ, 1));
  add('give10', fx(+fx(r.h / KJ, 1) - +fx(s10.L.h / KJ, 1), 1)); add('sens10', fx((r.h - s10.V.h) / KJ, 1));
  // example 6: vacuum
  const sv = satP(100 / 750.0617); add('tv100', fx(sv.T, 1)); add('hfgv', fx(hfg(sv), 1)); add('vgv', sig(sv.V.v, 3));
  const sv50 = satP(50 / 750.0617); add('tv50', fx(sv50.T, 1));
  // interpolation
  const a3 = sg(3), a4 = sg(4), x = 3.7, lin = +fx(a3.T, 2) + (+fx(a4.T, 2) - +fx(a3.T, 2)) * (x - 3), ex = sg(3.7);
  add('ti3', fx(a3.T, 2)); add('ti4', fx(a4.T, 2)); add('tilin', fx(lin, 2)); add('tiex', fx(ex.T, 2)); add('tierr', fx(Math.abs(+fx(lin, 2) - +fx(ex.T, 2)), 2));
  add('hfgi3', fx(hfg(a3), 1)); add('hfgi4', fx(hfg(a4), 1)); add('hfgilin', fx(+fx(hfg(a3), 1) + (+fx(hfg(a4), 1) - +fx(hfg(a3), 1)) * 0.7, 1)); add('hfgiex', fx(hfg(ex), 1));
  // table excerpt rows
  let ex1 = '';
  for (const g of [0, 1, 2, 3, 5, 7, 10]) { const s = sg(g); ex1 += '<tr><th scope="row">' + g + '</th><td>' + fx(g + ATM, 3) + '</td><td>' + fx(s.T, 1) + '</td><td>' + fx(s.L.h / KJ, 1) + '</td><td>' + fx(hfg(s), 1) + '</td><td>' + fx(s.V.h / KJ, 1) + '</td><td>' + sig(s.V.v, 3) + '</td></tr>'; }
  add('excerpt', ex1);
  let src = fs.readFileSync(path.join(__dirname, 'learn.html'), 'utf8');
  src = src.replace(/\{\{n:([a-z0-9_]+)\}\}/g, (m, k) => { if (!(k in N)) throw new Error('missing number ' + k); return N[k]; });
  src = src.replace('%%STEAMNAV%%', steamNav('/calculators/steam-tables/how-to-read/')).replace('%%RELATED%%', related).replace('%%TODAY%%', TODAY);
  // FAQ JSON-LD from the visible FAQ block (<!--faq--> ... <!--/faq-->)
  const fb = src.slice(src.indexOf('<!--faq-->'), src.indexOf('<!--/faq-->'));
  const faq = [...fb.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [strip(m[1]), m[2]]);
  if (faq.length < 3) throw new Error('faq parse');
  src = src.replace('%%LD%%', ld({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: 'How to Read a Steam Table: Worked Examples for Plant Engineers', url: 'https://www.pharmacheme.in/calculators/steam-tables/how-to-read/', description: (src.match(/^description: "(.*)"$/m) || [])[1], author: { '@type': 'Person', name: 'Ankush Chopra' }, publisher: pub, dateModified: TODAY, inLanguage: 'en-IN' },
    faqLD(faq)] }).trimEnd());
  write('calculators/steam-tables/how-to-read/index.html', src);
}
console.log('built 3 steam pages');
