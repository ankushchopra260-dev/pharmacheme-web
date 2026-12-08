/* node tools/planner/build-page.js : writes design-tools/project-planner/index.html with JSON-LD that matches the visible FAQ */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), TODAY = new Date().toISOString().slice(0, 10);
let src = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
const strip = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const fb = src.slice(src.indexOf('<!--faq-->'), src.indexOf('<!--/faq-->'));
const faq = [...fb.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [strip(m[1]), strip(m[2])]);
const desc = src.match(/^description: "(.*)"$/m)[1];
const ld = { '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebApplication', name: 'Project Planner with Gantt Chart and Critical Path', url: 'https://www.pharmacheme.in/design-tools/project-planner/', applicationCategory: 'BusinessApplication', operatingSystem: 'Any', description: desc, offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' }, publisher: { '@type': 'Organization', '@id': 'https://www.pharmacheme.in/#organization', name: 'PharmaChemE', url: 'https://www.pharmacheme.in/' } },
  { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] };
src = src.replace('%%LD%%', 'structured_data: |\n' + JSON.stringify(ld, null, 2).split('\n').map(l => '  ' + l).join('\n')).replace('%%TODAY%%', TODAY);
const out = path.join(ROOT, 'design-tools/project-planner/index.html');
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, src);
console.log('written', out, faq.length, 'faq');
