// ================================================================
// PharmaChemE — Materials & Corrosion Compatibility (v2)
// Ratings: the existing CHEM_COMPAT / MATERIALS data in calculators.js
// (unchanged). This file adds: process-stream check (worst case per
// material), temperature limits, sourced warnings, reverse lookup,
// print. Every temperature limit and warning below carries a source.
// ================================================================
(function () {
  "use strict";

  // ---------- Sources ----------
  const SRC = {
    parker: { name: "Parker O-Ring Handbook (ORD 5700), §2.2", url: "https://www.parker.com/content/dam/Parker-com/Literature/O-Ring-Division-Literature/ORD-5700.pdf" },
    harrington: { name: "Harrington Industrial Plastics — Basic Materials Guide", url: "https://www.hipco.com/resources/basic-materials-guide/" },
    bluewhite: { name: "Blue-White — Chemical compatibility of PEEK", url: "https://www.blue-white.com/help/faq/what-is-the-chemical-resistance-of-peek/" },
    timco: { name: "Timco Rubber — Chemical resistances for different rubber materials", url: "https://timcorubber.com/blog/archive/chemical-resistances-for-different-rubber-materials" },
    imd: { name: "Industrial Monitor Direct — Sulphuric acid storage tank vent design for corrosion prevention", url: "https://industrialmonitordirect.com/blogs/knowledgebase/sulphuric-acid-storage-tank-vent-design-for-corrosion-prevention" },
    victrex: { name: "Victrex — A closer PEEK at PEEK", url: "https://www.victrex.com/en/blog/2017/a-closer-peek-at-peek" },
    dedietrich: { name: "De Dietrich — Questions and answers about glass-lined equipment", url: "https://www.dedietrich.com/en/resources/your-questions-and-our-answers-about-glass-lined-equipment" },
    ddps: { name: "De Dietrich Process Systems — Types of chemical attack in glass-lined equipment", url: "https://www.ddpsinc.com/en/knowledge/what-are-different-types-of-chemical-attack-that-can-occur-in-glass-lined-equipment" },
    pfaudler: { name: "Pfaudler — Standard Glass WWG data sheet", url: "https://www.gmmpfaudler.com/uploads/files/F_Pfaudler-Standard-Glass-WWG-616-4E.pdf" },
    timet: { name: "TIMET — Corrosion Resistance of Titanium", url: "https://www.timet.com/assets/local/documents/technicalmanuals/corrosion.pdf" },
    ssina: { name: "SSINA — Chloride Stress Corrosion Cracking", url: "https://www.ssina.com/education/corrosion/chloride-stress-corrosion-cracking/" },
    alleima: { name: "Alleima corrosion tables (3R12 = 304L, 3R60 = 316L, carbon steel, CP titanium)", url: "https://www.alleima.com/en/technical-center/corrosion-tables/" },
    cplab: { name: "CP Lab Safety chemical compatibility charts (stainless steel, aluminum, PTFE, PEEK, PP, PVC, nylon, Viton)", url: "https://www.cplabsafety.com/chemical-compatibility-charts" },
    kalrez: { name: "DuPont Kalrez chemical resistance guide (ratings for NBR, EPDM, FKM)", url: "https://www.dymseal.com/pdf/General_Chemical_Resistance.pdf" },
    ipex: { name: "IPEX PVDF chemical resistance guide, 2nd edition", url: "https://ipexna.com/wp-content/uploads/2022/08/chemical-guide-caen-ipex-pvdf.pdf" },
    zeus: { name: "Zeus — Chemical compatibility of PEEK", url: "https://www.zeusinc.com/wp-content/uploads/2022/03/PEEK-Chemical-Compatibility-Chart-V1R1.pdf" },
    fluorotherm: { name: "Fluorotherm — PTFE properties (chemicals known to attack PTFE)", url: "https://www.fluorotherm.com/technical-information/materials-overview/ptfe-properties/" },
    saferack: { name: "SafeRack — Phosphorus oxychloride bulk handling", url: "https://saferack.com/industries/bulk-chemical/phosphorus-oxychloride/" },
  };

  // ---------- Material groups ----------
  const GROUPS = [
    { name: "Metals", mats: ["SS316", "SS304", "Mild Steel (MS)", "Cast Iron", "Aluminum", "Hastelloy C276", "Titanium"] },
    { name: "Linings", mats: ["Glass-Lined Steel"] },
    { name: "Plastics", mats: ["PTFE", "PEEK", "PVDF (Kynar)", "PP", "PVC", "CPVC", "PE (HDPE/LDPE)", "Nylon"] },
    { name: "Elastomers", mats: ["Viton (FKM)", "EPDM", "Nitrile (Buna-N)", "Neoprene"] },
  ];

  // ---------- Maximum service temperatures (sourced; °C) ----------
  // quote = the source's own words; c = value used here in °C
  const TEMP_LIMITS = {
    "PVC": { c: 60, quote: "maximum service temperature of PVC is 140°F for Type 1", src: "harrington" },
    "CPVC": { c: 99, quote: "temperatures up to 210°F", src: "harrington" },
    "PP": { c: 82, quote: "temperatures up to 180°F in drainage applications", note: "value given for PP homopolymer", src: "harrington" },
    "PVDF (Kynar)": { c: 138, quote: "retains most of its strength to 280°F", src: "harrington" },
    "PE (HDPE/LDPE)": { c: 71, quote: "good for temperatures to 160°F", note: "value given for HDPE", src: "harrington" },
    "PTFE": { c: 260, quote: "liquids or gases up to 500°F", src: "harrington" },
    "Nylon": { c: 121, quote: "wide temperature range from -30°F to 250°F", src: "harrington" },
    "PEEK": { c: 260, quote: "continuous use temperature of 260°C (500°F)", src: "victrex" },
    "Viton (FKM)": { c: 204, quote: "Heat resistance: Up to 204°C (400°F)", src: "parker" },
    "EPDM": { c: 150, quote: "Heat resistance: Up to 150°C (302°F) (max. 204°C in water and/or steam)", src: "parker" },
    "Nitrile (Buna-N)": { c: 100, quote: "Heat resistance: Up to 100°C (212°F) with shorter life @ 121°C", src: "parker" },
    "Neoprene": { c: 121, quote: "Heat resistance: Up to approximately 121°C (250°F)", src: "parker" },
    "Glass-Lined Steel": { c: 260, quote: "The maximum temperature is 260°C.", src: "dedietrich" },
  };

  // ---------- Sourced warnings ----------
  // chems: exact CHEM_COMPAT names; mats: exact MATERIALS names; minTemp: only show at/above this °C
  const CHLORIDE_CHEMS = ["Hydrochloric Acid (37%)", "Salt Brine (NaCl, saturated)", "Ferric Chloride", "Sodium Hypochlorite (<20%)"];
  const WARNINGS = [
    { mats: ["Titanium"], chems: ["Methanol"], src: "timet",
      text: "Methanol can cause stress corrosion cracking in unalloyed titanium when the water content is below 1.5% (TIMET, p.18)." },
    { mats: ["Titanium"], chems: ["Chlorine (Dry)"], src: "timet",
      text: "Dry chlorine can rapidly attack titanium and may even cause ignition if moisture is sufficiently low; about 1% water is generally enough for passivation (TIMET, p.2)." },
    { mats: ["Titanium"], chems: ["Nitric Acid (Concentrated)"], src: "timet",
      text: "Titanium is not recommended for red fuming nitric acid because a pyrophoric reaction product can form (water < 1.34% and NO₂ > 6%) (TIMET, p.10)." },
    { mats: ["Glass-Lined Steel"], chems: ["Sodium Hydroxide (20%)", "Sodium Hydroxide (50%)", "Potassium Hydroxide (Caustic)"], src: ["ddps", "pfaudler"],
      text: "Hot caustic alkalis should be avoided in glass-lined equipment. Silica is very soluble in alkali (NaOH, KOH). Pfaudler WWG data restrict higher alkali concentrations to 50 °C." },
    { mats: ["Glass-Lined Steel"], chems: ["Phosphorus Oxychloride (POCl3)", "Phosphorus Trichloride (PCl3)"], src: "ddps",
      text: "Phosphoric and phosphorus acids are among the few acids that attack glass lining, faster when concentrated and hot. POCl3 and PCl3 give these acids when they meet water, so keep the lining dry and quench elsewhere or check with the glass supplier." },
    { mats: ["Glass-Lined Steel"], chems: ["Aluminum Chloride (anhydrous)"], src: "ddps",
      text: "Acid-forming salt ions such as chlorides and aluminium can attack glass lining. Check with the glass supplier for your concentration and temperature." },
    { mats: ["Glass-Lined Steel"], chems: ["Phosphoric Acid (>40%)"], src: "ddps",
      text: "Phosphoric acid can damage glass lining, especially when concentrated and at elevated temperature." },
    { mats: ["SS316", "SS304"], chems: CHLORIDE_CHEMS, src: "ssina", minTemp: 60,
      text: "Chloride stress corrosion cracking risk: rare below 60 °C when fully immersed, but failures have been reported with as little as 10 ppm chlorides, and evaporation can concentrate them (SSINA)." },
    { mats: ["Mild Steel (MS)", "Cast Iron"], chems: ["Sulfuric Acid (75-100%)"], src: "imd",
      text: "Carbon steel is only suitable near 93 to 98% acid at ambient temperature with controlled velocity, where a protective iron sulfate layer forms. Below about 80 to 85% acid it corrodes actively, so rated Fair across this range." },
    { mats: ["PEEK"], chems: ["Methyl Ethyl Ketone (MEK)", "Tetrahydrofuran (THF)"], src: "bluewhite",
      text: "The PEEK chart rates MEK no interaction at 23 °C, slight at 100 °C and severe at 200 °C, and rates THF at 23 °C only. Check the temperature before specifying PEEK." },
    { mats: ["EPDM", "Neoprene", "Nitrile (Buna-N)"], chems: ["Hydrochloric Acid (37%)"], src: "timco",
      text: "Elastomer charts disagree on strong acids: general charts list EPDM as acid resistant, while neoprene and nitrile can degrade in concentrated or strong acids. Not recommended is kept as the cautious rating, so confirm with the seal supplier for your acid strength and temperature." },
    { mats: ["Aluminum"], chems: ["Methylene Chloride", "Chloroform", "Carbon Tetrachloride", "1,2-Dichloroethane (EDC)", "Trichloroethylene", "Tetrachloroethylene"],
      text: "Aluminium can react violently with chlorinated solvents, and the reaction can start after an induction period once the oxide film is broken (fine powder, scratches, heat or traces of aluminium chloride). Do not use aluminium vessels, pump parts or fittings in this service." },
    { mats: ["SS316", "SS304"], chems: ["Acetyl Chloride", "Thionyl Chloride", "Phosphorus Trichloride (PCl3)", "Phosphorus Oxychloride (POCl3)"],
      text: "Stainless steel holds up only while the liquid is strictly dry. Any moisture hydrolyses it to hydrochloric acid (and SO₂ for thionyl chloride, phosphorus acids for the phosphorus chlorides), which pits and cracks stainless steel. Use glass-lined steel, PTFE or Ni-Cr-Mo alloy where moisture can get in." },
  ];

  const RATING = {
    E: { label: "Excellent", cls: "mc-e", rank: 3 },
    G: { label: "Good", cls: "mc-g", rank: 2 },
    F: { label: "Fair", cls: "mc-f", rank: 1 },
    N: { label: "Not Recommended", cls: "mc-n", rank: 0 },
  };

  let DATA = null, MATS = null, NAMES = [];
  let stream = [];      // selected chemical names
  let tempC = null;     // operating temperature or null
  let mode = "stream";  // "stream" | "material"
  let selMat = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const srcLink = (k) => [].concat(k).map((x) => `<a href="${SRC[x].url}" target="_blank" rel="noopener">${esc(SRC[x].name)}</a>`).join("; ");

  function rating(chem, mat) {
    const i = MATS.indexOf(mat);
    const row = DATA[chem];
    const code = row && i >= 0 ? row[i] : null;
    return RATING[code] ? code : null;
  }

  function warningsFor(mat, chems, t) {
    return WARNINGS.filter((w) => w.mats.includes(mat) && chems.some((c) => w.chems.includes(c)) && (w.minTemp === undefined || (t !== null && t >= w.minTemp)));
  }

  // Worst-case evaluation of a material for the selected stream
  function evaluate(mat) {
    const per = stream.map((c) => ({ chem: c, code: rating(c, mat) }));
    let worst = null, limiting = [], missing = per.filter((p) => !p.code).map((p) => p.chem);
    per.forEach((p) => {
      if (!p.code) return;
      if (!worst || RATING[p.code].rank < RATING[worst].rank) { worst = p.code; limiting = [p.chem]; }
      else if (p.code === worst) limiting.push(p.chem);
    });
    const lim = TEMP_LIMITS[mat] || null;
    const overTemp = lim && tempC !== null && tempC > lim.c;
    const warns = warningsFor(mat, stream, tempC);
    let verdict;
    if (overTemp) verdict = "overtemp";
    else if (worst === "N") verdict = "N";
    else if (missing.length) verdict = "nodata";
    else verdict = worst;
    return { mat, per, worst, limiting, missing, lim, overTemp, warns, verdict };
  }

  // ---------- Rendering ----------
  function shell() {
    return `
      ${typeof plateHeader === "function" ? plateHeader("Chemical–Material Compatibility", "REFERENCE STARTING POINT · VERIFY BEFORE MOC") : ""}
      <div class="mc-tabs" role="tablist">
        <button type="button" class="pill" data-mc-mode="stream" role="tab">Check a process stream</button>
        <button type="button" class="pill" data-mc-mode="material" role="tab">Look up a material</button>
      </div>
      <div id="mc-stream-pane">
        <div class="mc-inputs">
          <div class="mc-search">
            <label class="mc-lbl" for="mc-q">Add chemicals in the stream</label>
            <input id="mc-q" type="text" autocomplete="off" placeholder="Type to search, e.g. toluene, HCl, caustic" aria-autocomplete="list" aria-controls="mc-list">
            <div id="mc-list" class="mc-list" role="listbox" hidden></div>
          </div>
          <div class="mc-temp">
            <label class="mc-lbl" for="mc-t">Operating temp (°C, optional)</label>
            <input id="mc-t" type="number" inputmode="decimal" step="any" placeholder="e.g. 60">
          </div>
        </div>
        <div id="mc-chips" class="mc-chips"></div>
        <div id="mc-results"></div>
      </div>
      <div id="mc-material-pane" hidden>
        <label class="mc-lbl" for="mc-mat">Material</label>
        <select id="mc-mat" class="mc-select"></select>
        <div id="mc-mat-results"></div>
      </div>
      <p class="mc-foot">Ratings are a compiled starting reference, not a substitute for a vendor datasheet or in-house trial. Always confirm against your actual concentration, temperature and duty before finalizing MOC. The ratings are not temperature-specific. Temperature limits and warnings are shown only where a source is cited.</p>
    `;
  }

  function chip(code) {
    if (!code) return `<span class="mc-chip mc-x">No data</span>`;
    return `<span class="mc-chip ${RATING[code].cls}">${RATING[code].label}</span>`;
  }

  function renderChips() {
    $("mc-chips").innerHTML = stream.length
      ? stream.map((c, i) => `<span class="mc-tag">${esc(c)}<button type="button" aria-label="Remove ${esc(c)}" data-mc-remove="${i}">×</button></span>`).join("") +
        `<button type="button" class="mc-clear" id="mc-clear">Clear all</button>`
      : "";
  }

  function verdictChip(ev) {
    if (ev.verdict === "overtemp") return `<span class="mc-chip mc-n">Above temp limit</span>`;
    if (ev.verdict === "nodata") return `<span class="mc-chip mc-x">Incomplete data</span>`;
    return chip(ev.verdict);
  }

  function materialRow(ev) {
    const multi = stream.length > 1;
    const bits = [];
    if (ev.verdict !== "overtemp" && ev.verdict !== "nodata" && multi && ev.worst && ev.worst !== "E")
      bits.push(`<span class="mc-why">Limited by: ${ev.limiting.map(esc).join(", ")}</span>`);
    if (ev.missing.length) bits.push(`<span class="mc-why">No data for: ${ev.missing.map(esc).join(", ")}</span>`);
    if (ev.overTemp) bits.push(`<span class="mc-why mc-why-bad">${tempC} °C is above the ${ev.lim.c} °C service limit</span>`);
    const perChem = multi ? `<div class="mc-per">${ev.per.map((p) => `<span class="mc-per-item">${esc(p.chem)}: ${chip(p.code)}</span>`).join("")}</div>` : "";
    const warns = ev.warns.map((w) => `<div class="mc-warn">⚠ ${esc(w.text)} <span class="mc-src">${w.src ? 'Source: ' + srcLink(w.src) : ''}</span></div>`).join("");
    const coupon = ev.verdict === "F" ? `<a class="mc-coupon" href="/calculators/corrosion-coupon-calculator/">Fair: confirm with a coupon test →</a>` : "";
    const limTxt = ev.lim ? `<span class="mc-lim" title="${esc(ev.lim.quote)}">max ${ev.lim.c} °C</span>` : "";
    return `<div class="mc-row mc-v-${ev.verdict || "x"}">
      <div class="mc-row-main"><span class="mc-mat">${esc(ev.mat)}</span>${limTxt}<span class="mc-verdict">${verdictChip(ev)}</span></div>
      ${bits.length ? `<div class="mc-bits">${bits.join("")}</div>` : ""}
      ${perChem}${warns}${coupon}
    </div>`;
  }

  function renderStream() {
    const out = $("mc-results");
    renderChips();
    if (!stream.length) {
      out.innerHTML = `<div class="mc-empty">Add one or more chemicals to see how each material of construction holds up. With several chemicals, each material is rated by its <b>worst</b> result across the stream.</div>`;
      return;
    }
    const evs = {};
    MATS.forEach((m) => { evs[m] = evaluate(m); });
    const suitable = MATS.filter((m) => evs[m].verdict === "E" || evs[m].verdict === "G");
    const withWarn = suitable.filter((m) => evs[m].warns.length);
    let summary = `<div class="mc-summary"><div class="mc-sum-title">Rated Excellent or Good for ${stream.length > 1 ? "every chemical in this stream" : esc(stream[0])}${tempC !== null ? ` and within temperature limits at ${tempC} °C` : ""}</div>`;
    summary += suitable.length
      ? `<div class="mc-sum-list">${suitable.map((m) => `<span class="mc-sum-item ${evs[m].verdict === "E" ? "mc-e" : "mc-g"}">${esc(m)}${evs[m].warns.length ? " ⚠" : ""}</span>`).join("")}</div>`
      : `<div class="mc-sum-none">No material in this list is rated Good or better for the whole stream.</div>`;
    if (withWarn.length) summary += `<div class="mc-sum-note">⚠ = has a specific warning below. Read it before selecting.</div>`;
    const fam = stream.filter((c) => BASIS[c]);
    if (fam.length) summary += `<div class="mc-sum-note">${fam.map((c) => `<b>${esc(c)}</b>: rated by chemical family (${esc(BASIS[c])})`).join("; ")}. Family ratings are a screening guide: confirm with the gasket, lining or equipment supplier&rsquo;s chart before ordering.</div>`;
    const rg = stream.filter((c) => REAGENT_SRC[c]);
    if (rg.length) summary += `<div class="mc-sum-note">${rg.map((c) => `<b>${esc(c)}</b>: only materials with a published rating are rated (blank = no published rating found; where sources differ the lower rating is used)${REAGENT_NOTE[c] ? "; " + esc(REAGENT_NOTE[c].replace(/\.$/, "")) : ""}. Sources: ${srcLink(REAGENT_SRC[c])}`).join("<br>")}</div>`;
    if (tempC !== null) summary += `<div class="mc-sum-note">Metals and ratings are not adjusted for temperature; only the polymer, elastomer and glass-lining service limits are checked.</div>`;
    summary += `</div>`;

    const groups = GROUPS.map((g) => `<h3 class="mc-h">${g.name}</h3><div class="mc-group">${g.mats.filter((m) => MATS.includes(m)).map((m) => materialRow(evs[m])).join("")}</div>`).join("");
    out.innerHTML = summary + `<div class="mc-actions"><button type="button" class="pill" id="mc-print">Print / save as PDF</button><button type="button" class="pill" id="mc-share">Copy link to this check</button><span id="mc-share-msg" class="mc-share-msg"></span></div>` + groups + sourcesBlock();
  }

  function sourcesBlock() {
    return `<details class="mc-sources"><summary>Sources for temperature limits and warnings</summary><ul>
      ${Object.entries(TEMP_LIMITS).map(([m, l]) => `<li><b>${esc(m)}</b>: max ${l.c} °C, “${esc(l.quote)}”${l.note ? ` (${esc(l.note)})` : ""}. Source: ${srcLink(l.src)}</li>`).join("")}
      ${WARNINGS.map((w) => `<li><b>${esc(w.mats.join(", "))}</b> with ${esc(w.chems.join(", "))}: ${esc(w.text)} ${w.src ? 'Source: ' + srcLink(w.src) : ''}</li>`).join("")}
    </ul></details>`;
  }

  function renderMaterial() {
    const out = $("mc-mat-results");
    const mat = selMat;
    const byRating = { E: [], G: [], F: [], N: [], x: [] };
    NAMES.forEach((c) => { const r = rating(c, mat); byRating[r || "x"].push(c); });
    const lim = TEMP_LIMITS[mat];
    const warns = WARNINGS.filter((w) => w.mats.includes(mat));
    let html = lim ? `<div class="mc-mat-lim">Maximum service temperature: <b>${lim.c} °C</b>, “${esc(lim.quote)}”${lim.note ? ` (${esc(lim.note)})` : ""} (${srcLink(lim.src)})</div>` : "";
    html += ["E", "G", "F", "N"].map((k) => byRating[k].length ? `<div class="mc-mat-block"><div class="mc-mat-head">${chip(k)} <span class="mc-count">${byRating[k].length}</span></div><div class="mc-mat-list">${byRating[k].map((c) => `<span class="mc-mat-chem">${esc(c)}${warns.some((w) => w.chems.includes(c)) ? " ⚠" : ""}</span>`).join("")}</div></div>` : "").join("");
    if (warns.length) html += `<h3 class="mc-h">Warnings for ${esc(mat)}</h3>` + warns.map((w) => `<div class="mc-warn">⚠ <b>${esc(w.chems.join(", "))}:</b> ${esc(w.text)} <span class="mc-src">${w.src ? 'Source: ' + srcLink(w.src) : ''}</span></div>`).join("");
    out.innerHTML = html;
  }

  function setMode(m) {
    mode = m;
    document.querySelectorAll("[data-mc-mode]").forEach((b) => { b.classList.toggle("active", b.dataset.mcMode === m); b.setAttribute("aria-selected", b.dataset.mcMode === m); });
    $("mc-stream-pane").hidden = m !== "stream";
    $("mc-material-pane").hidden = m !== "material";
    if (m === "material") renderMaterial(); else renderStream();
  }

  // ---------- Search ----------
  const ALIASES = {
    "Hydrochloric Acid (37%)": "hcl muriatic",
    "Sodium Hydroxide (20%)": "naoh caustic soda lye", "Sodium Hydroxide (50%)": "naoh caustic soda lye",
    "Potassium Hydroxide (Caustic)": "koh caustic potash",
    "Methylene Chloride": "dcm mdc dichloromethane",
    "Methyl Ethyl Ketone (MEK)": "mek butanone",
    "N,N-Dimethylformamide (DMF)": "dmf", "Dimethyl Sulfoxide (DMSO)": "dmso", "Tetrahydrofuran (THF)": "thf",
    "Isopropyl Alcohol": "ipa isopropanol 2-propanol", "Ethanol": "etoh alcohol", "Methanol": "meoh methyl alcohol",
    "Ethyl Acetate": "etoac", "Hydrogen Peroxide (30%)": "h2o2", "Sodium Hypochlorite (<20%)": "bleach naocl hypo",
    "Salt Brine (NaCl, saturated)": "sodium chloride nacl brine", "Ammonia, Anhydrous": "nh3",
    "Nitric Acid (5-10%)": "hno3", "Nitric Acid (Concentrated)": "hno3", "Phosphoric Acid (>40%)": "h3po4",
    "Acetic Acid, Glacial": "ethanoic acid aa", "Ferric Chloride": "fecl3 iron chloride", "Chloroform": "chcl3 trichloromethane",
    "Toluene (Toluol)": "methylbenzene", "Sulfuric Acid (<10%)": "h2so4 sulphuric", "Sulfuric Acid (10-75%)": "h2so4 sulphuric", "Sulfuric Acid (75-100%)": "h2so4 sulphuric",
    "Water, Distilled": "dm water di water demineralized", "Formaldehyde (40%)": "formalin",
    "Phenol (Carbolic Acid)": "phenol", "Triethylamine": "tea et3n",
  };
  // Chemicals added in October 2026: ratings follow the published ratings of the closest chemical family
  // (elastomer family behaviour per Parker O-Ring Handbook §2.2). BASIS is shown with the results.
  const BASIS = {"n-Propanol": "higher alcohols (like isopropyl alcohol)", "n-Butanol": "higher alcohols (like isopropyl alcohol)", "Isobutanol": "higher alcohols (like isopropyl alcohol)", "sec-Butanol": "higher alcohols (like isopropyl alcohol)", "tert-Butanol": "higher alcohols (like isopropyl alcohol)", "Benzyl Alcohol": "aromatic alcohols", "Cyclohexanol": "higher alcohols", "Furfuryl Alcohol": "furan alcohols", "Propylene Glycol": "glycols (like ethylene glycol)", "Diethylene Glycol": "glycols (like ethylene glycol)", "2-Methoxyethanol": "glycol ethers", "2-Ethoxyethanol": "glycol ethers", "Methyl Isobutyl Ketone (MIBK)": "ketones (like MEK)", "Cyclohexanone": "ketones (like MEK)", "Cyclopentanone": "ketones (like MEK)", "Methyl Acetate": "esters (like ethyl acetate)", "n-Propyl Acetate": "esters (like ethyl acetate)", "Isopropyl Acetate": "esters (like ethyl acetate)", "n-Butyl Acetate": "esters (like ethyl acetate)", "Isobutyl Acetate": "esters (like ethyl acetate)", "tert-Butyl Acetate": "esters (like ethyl acetate)", "Methyl Formate": "esters (like ethyl acetate)", "Ethyl Formate": "esters (like ethyl acetate)", "Diethyl Carbonate": "esters (like ethyl acetate)", "Ethyl Acetoacetate": "esters (like ethyl acetate)", "Methyl tert-Butyl Ether (MTBE)": "dialkyl ethers", "Diisopropyl Ether (DIPE)": "dialkyl ethers", "Dibutyl Ether": "dialkyl ethers", "2-Methyltetrahydrofuran (2-MeTHF)": "cyclic ethers (like THF)", "1,4-Dioxane": "cyclic ethers and glymes", "1,2-Dimethoxyethane (DME)": "cyclic ethers and glymes", "Diglyme": "cyclic ethers and glymes", "Methylal": "cyclic ethers and glymes", "Anisole": "aromatics (like toluene)", "Ethylene Oxide": "epoxides and ethers", "Ethylbenzene": "aromatics (like toluene)", "Cumene": "aromatics (like toluene)", "Mesitylene": "aromatics (like toluene)", "Chlorobenzene": "chlorinated aromatics", "o-Dichlorobenzene": "chlorinated aromatics", "Nitrobenzene": "nitro and nitrile aromatics", "Benzonitrile": "nitro and nitrile aromatics", "Pyridine": "heterocyclic amines", "N,N-Dimethylaniline": "aromatic amines (like aniline)", "n-Heptane": "aliphatic hydrocarbons (like hexane)", "n-Pentane": "aliphatic hydrocarbons (like hexane)", "n-Octane": "aliphatic hydrocarbons (like hexane)", "Isooctane": "aliphatic hydrocarbons (like hexane)", "Methylcyclohexane": "aliphatic hydrocarbons (like hexane)", "Petroleum Ether": "aliphatic hydrocarbons (like hexane)", "Carbon Tetrachloride": "chlorinated solvents", "1,2-Dichloroethane (EDC)": "chlorinated solvents (like methylene chloride)", "Trichloroethylene": "chlorinated solvents", "Tetrachloroethylene": "chlorinated solvents", "Epichlorohydrin": "epoxides and polar chlorinated solvents", "N,N-Dimethylacetamide (DMAc)": "polar aprotic solvents (like DMF)", "N-Methyl-2-pyrrolidone (NMP)": "polar aprotic solvents (like DMF)", "Sulfolane": "polar aprotic solvents (like DMSO)", "Acetonitrile": "nitriles", "Nitromethane": "nitroalkanes", "Formamide": "amides (like DMF)", "Diethylamine": "aliphatic amines (like triethylamine)", "Diisopropylamine": "aliphatic amines (like triethylamine)", "Isopropylamine": "aliphatic amines (like triethylamine)", "Ethylenediamine": "aliphatic amines (like triethylamine)", "Morpholine": "aliphatic amines (like triethylamine)", "Propionic Acid": "carboxylic acids (like acetic acid)", "Acetic Anhydride": "acid anhydrides", "Trifluoroacetic Acid (TFA)": "strong organic acids", "Carbon Disulfide": "sulfur solvents", "Chlorotrimethylsilane (TMCS)": "chlorosilanes (give HCl with moisture)", "Ammonia, Aqueous (25%)": "aqueous alkalis and ammonia", "Phosphorus Pentachloride": "acid chlorides (like hydrochloric acid)", "Paraformaldehyde": "formaldehyde", "Special Denatured Spirit (SDS)": "ethanol"};
  const MORE_ALIASES = {"n-Propanol": "npa 1-propanol propyl alcohol 71-23-8", "n-Butanol": "butanol butyl alcohol 71-36-3", "Isobutanol": "isobutyl alcohol 78-83-1", "sec-Butanol": "2-butanol 78-92-2", "tert-Butanol": "tbuoh 75-65-0", "Benzyl Alcohol": "100-51-6", "Cyclohexanol": "108-93-0", "Furfuryl Alcohol": "ffa 98-00-0", "Propylene Glycol": "mpg 1,2-propanediol 57-55-6", "Diethylene Glycol": "deg 111-46-6", "2-Methoxyethanol": "methyl cellosolve 109-86-4", "2-Ethoxyethanol": "cellosolve 110-80-5", "Methyl Isobutyl Ketone (MIBK)": "mibk 4-methyl-2-pentanone 108-10-1", "Cyclohexanone": "108-94-1", "Cyclopentanone": "120-92-3", "Methyl Acetate": "79-20-9", "n-Propyl Acetate": "propyl acetate 109-60-4", "Isopropyl Acetate": "ipac 108-21-4", "n-Butyl Acetate": "butyl acetate 123-86-4", "Isobutyl Acetate": "110-19-0", "tert-Butyl Acetate": "540-88-5", "Methyl Formate": "107-31-3", "Ethyl Formate": "109-94-4", "Diethyl Carbonate": "105-58-8", "Ethyl Acetoacetate": "eaa 141-97-9", "Methyl tert-Butyl Ether (MTBE)": "mtbe 1634-04-4", "Diisopropyl Ether (DIPE)": "dipe ipe isopropyl ether 108-20-3", "Dibutyl Ether": "butyl ether 142-96-1", "2-Methyltetrahydrofuran (2-MeTHF)": "2-methf methf 96-47-9", "1,4-Dioxane": "dioxane 123-91-1", "1,2-Dimethoxyethane (DME)": "dme glyme monoglyme 110-71-4", "Diglyme": "diethylene glycol dimethyl ether 111-96-6", "Methylal": "dimethoxymethane 109-87-5", "Anisole": "methoxybenzene 100-66-3", "Ethylene Oxide": "eo oxirane 75-21-8", "Ethylbenzene": "100-41-4", "Cumene": "isopropylbenzene 98-82-8", "Mesitylene": "108-67-8", "Chlorobenzene": "mcb monochlorobenzene 108-90-7", "o-Dichlorobenzene": "odcb 1,2-dichlorobenzene 95-50-1", "Nitrobenzene": "98-95-3", "Benzonitrile": "100-47-0", "Pyridine": "110-86-1", "N,N-Dimethylaniline": "dma 121-69-7", "n-Heptane": "heptane 142-82-5", "n-Pentane": "pentane 109-66-0", "n-Octane": "octane 111-65-9", "Isooctane": "2,2,4-trimethylpentane 540-84-1", "Methylcyclohexane": "mch 108-87-2", "Petroleum Ether": "petroleum spirit light petroleum 8032-32-4", "Carbon Tetrachloride": "ccl4 tetrachloromethane 56-23-5", "1,2-Dichloroethane (EDC)": "edc ethylene dichloride 107-06-2", "Trichloroethylene": "tce 79-01-6", "Tetrachloroethylene": "pce perchloroethylene perc 127-18-4", "Epichlorohydrin": "ech eph 106-89-8", "N,N-Dimethylacetamide (DMAc)": "dmac dma 127-19-5", "N-Methyl-2-pyrrolidone (NMP)": "nmp 872-50-4", "Sulfolane": "tetramethylene sulfone 126-33-0", "Acetonitrile": "acn mecn 75-05-8", "Nitromethane": "75-52-5", "Formamide": "75-12-7", "Diethylamine": "dea 109-89-7", "Diisopropylamine": "dipa 108-18-9", "Isopropylamine": "mipa monoisopropylamine 75-31-0", "Ethylenediamine": "eda 107-15-3", "Morpholine": "110-91-8", "Propionic Acid": "propanoic acid 79-09-4", "Acetic Anhydride": "108-24-7", "Trifluoroacetic Acid (TFA)": "tfa 76-05-1", "Carbon Disulfide": "cs2 75-15-0", "Chlorotrimethylsilane (TMCS)": "tmcs trimethylchlorosilane 75-77-4", "Ammonia, Aqueous (25%)": "liquor ammonia ammonium hydroxide 1336-21-6", "Phosphorus Pentachloride": "pcl5 10026-13-8", "Paraformaldehyde": "pfa 30525-89-4", "Special Denatured Spirit (SDS)": "sds denatured alcohol 64-17-5", "Water, Distilled": "7732-18-5", "Sulfuric Acid (<10%)": "7664-93-9", "Sulfuric Acid (10-75%)": "7664-93-9", "Sulfuric Acid (75-100%)": "7664-93-9", "Hydrochloric Acid (37%)": "7647-01-0", "Nitric Acid (5-10%)": "7697-37-2", "Nitric Acid (Concentrated)": "7697-37-2", "Acetic Acid, Glacial": "64-19-7", "Phosphoric Acid (>40%)": "7664-38-2", "Sodium Hydroxide (20%)": "1310-73-2", "Sodium Hydroxide (50%)": "1310-73-2", "Ammonia, Anhydrous": "7664-41-7", "Chlorine (Dry)": "7782-50-5", "Sodium Hypochlorite (<20%)": "7681-52-9", "Toluene (Toluol)": "108-88-3", "Xylene": "1330-20-7", "Benzene": "71-43-2", "Cyclohexane": "110-82-7", "Acetone": "67-64-1", "Methanol": "67-56-1", "Ethanol": "64-17-5", "Isopropyl Alcohol": "67-63-0", "Methylene Chloride": "75-09-2", "Chloroform": "67-66-3", "Ethyl Acetate": "141-78-6", "Hexane": "110-54-3", "Methyl Ethyl Ketone (MEK)": "78-93-3", "N,N-Dimethylformamide (DMF)": "68-12-2", "Dimethyl Sulfoxide (DMSO)": "67-68-5", "Tetrahydrofuran (THF)": "109-99-9", "Diethyl Ether": "60-29-7", "Ethylene Glycol": "107-21-1", "Glycerin": "56-81-5", "Formaldehyde (40%)": "50-00-0", "Hydrogen Peroxide (30%)": "7722-84-1", "Bromine": "7726-95-6", "Salt Brine (NaCl, saturated)": "7647-14-5", "Triethylamine": "121-44-8", "Aniline": "62-53-3", "Phenol (Carbolic Acid)": "108-95-2", "Formic Acid": "64-18-6", "Oxalic Acid (cold)": "144-62-7", "Citric Acid": "77-92-9", "Potassium Hydroxide (Caustic)": "1310-58-3", "Ferric Chloride": "7705-08-0"};
  Object.assign(MORE_ALIASES, { "Phosphorus Oxychloride (POCl3)": "phosphoryl chloride 10025-87-3", "Phosphorus Trichloride (PCl3)": "7719-12-2", "Thionyl Chloride": "socl2 7719-09-7", "Sulfuryl Chloride": "so2cl2 sulphuryl 7791-25-5", "Oxalyl Chloride": "79-37-8", "Acetyl Chloride": "75-36-5", "Benzoyl Chloride": "98-88-4", "Aluminum Chloride (anhydrous)": "alcl3 aluminium 7446-70-0", "Titanium Tetrachloride": "ticl4 7550-45-0", "Methanesulfonic Acid (MSA)": "msa 75-75-2", "p-Toluenesulfonic Acid (PTSA)": "ptsa pts tosic 104-15-4", "Sodium Methoxide (in methanol)": "naome sodium methylate 124-41-4", "Potassium tert-Butoxide": "kotbu t-buok 865-47-4", "Sodium Hydride": "nah 7646-69-7", "Lithium Aluminum Hydride (LAH)": "lah lialh4 aluminium 16853-85-3", "Sodium Borohydride": "nabh4 16940-66-2", "n-Butyllithium (in hexane)": "nbuli buli butyl lithium 109-72-8", "Sodium Metal": "na 7440-23-5", "Potassium Permanganate": "kmno4 7722-64-7", "Sodium Nitrite": "nano2 7632-00-0", "Sodium Azide": "nan3 26628-22-8", "Sodium Cyanide": "nacn 143-33-9", "Hydrazine Hydrate": "hydrazine n2h4 7803-57-8 302-01-2", "Triphosgene": "btc 32315-10-9", "DIPEA (Hunig's base)": "hunig diisopropylethylamine 7087-68-5" });
  Object.keys(MORE_ALIASES).forEach((k) => { ALIASES[k] = ((ALIASES[k] || "") + " " + MORE_ALIASES[k]).trim(); });
  // Reagents added October 2026: every filled cell comes from one of these sources. Where two sources
  // disagree, the lower rating is used. Blank cells mean no published rating was found. Stainless steel with acetyl and
  // thionyl chloride is held at F, and nylon with acetyl chloride at N, because traces of moisture give HCl (see WARNINGS).
  const REAGENT_SRC = {
    "Phosphorus Oxychloride (POCl3)": ["saferack", "ipex", "fluorotherm"],
    "Phosphorus Trichloride (PCl3)": ["cplab", "ipex", "kalrez", "zeus", "fluorotherm"],
    "Thionyl Chloride": ["alleima", "ipex", "kalrez", "fluorotherm"],
    "Sulfuryl Chloride": ["cplab", "fluorotherm"],
    "Oxalyl Chloride": ["fluorotherm"],
    "Acetyl Chloride": ["cplab", "alleima", "ipex", "kalrez", "fluorotherm"],
    "Benzoyl Chloride": ["ipex", "kalrez", "fluorotherm"],
    "Aluminum Chloride (anhydrous)": ["cplab", "alleima", "ipex", "kalrez", "zeus", "fluorotherm"],
    "Titanium Tetrachloride": ["ipex", "kalrez", "fluorotherm"],
    "Methanesulfonic Acid (MSA)": ["ipex", "fluorotherm"],
    "p-Toluenesulfonic Acid (PTSA)": ["fluorotherm"],
    "Sodium Methoxide (in methanol)": ["fluorotherm"],
    "Potassium tert-Butoxide": ["fluorotherm"],
    "Sodium Hydride": ["fluorotherm"],
    "Lithium Aluminum Hydride (LAH)": ["fluorotherm"],
    "Sodium Borohydride": ["fluorotherm"],
    "n-Butyllithium (in hexane)": ["fluorotherm"],
    "Sodium Metal": ["fluorotherm", "zeus"],
    "Potassium Permanganate": ["cplab", "alleima", "ipex", "zeus", "fluorotherm"],
    "Sodium Nitrite": ["alleima", "ipex", "zeus", "fluorotherm"],
    "Sodium Azide": ["fluorotherm"],
    "Sodium Cyanide": ["cplab", "alleima", "ipex", "kalrez", "fluorotherm"],
    "Hydrazine Hydrate": ["cplab", "ipex", "kalrez", "zeus", "fluorotherm"],
    "Triphosgene": ["fluorotherm"],
    "DIPEA (Hunig's base)": ["fluorotherm"],
  };
  const REAGENT_NOTE = {
    "Sodium Methoxide (in methanol)": "the solution is mostly methanol, so add Methanol to the stream as well.",
    "n-Butyllithium (in hexane)": "the solution is mostly hexane, so add Hexane to the stream as well.",
    "Aluminum Chloride (anhydrous)": "most published tests are on aluminium chloride solutions; with moisture it releases HCl.",
    "Sodium Metal": "PTFE is attacked by molten alkali metals; the PEEK rating is for hot sodium.",
    "Phosphorus Oxychloride (POCl3)": "SafeRack lists it as corrosive to aluminium and carbon steel, with stainless steel acceptable.",
    "Phosphorus Trichloride (PCl3)": "the stainless steel and Viton ratings are marked satisfactory to 22 °C.",
  };
  let listIdx = -1;
  function matches(q) {
    q = q.trim().toLowerCase();
    const pool = NAMES.filter((n) => !stream.includes(n));
    if (!q) return pool;
    // Rank: exact alias/word match, then name prefix, then word prefix, then substring
    const score = (n) => {
      const name = n.toLowerCase();
      const words = (name + " " + (ALIASES[n] || "")).split(/[^a-z0-9]+/).filter(Boolean);
      if (words.includes(q)) return 0;
      if (name.startsWith(q)) return 1;
      if (words.some((w) => w.startsWith(q))) return 2;
      if ((name + " " + (ALIASES[n] || "")).includes(q)) return 3;
      return 9;
    };
    return pool.map((n) => [n, score(n)]).filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map((x) => x[0]);
  }
  function showList() {
    const items = matches($("mc-q").value);
    const list = $("mc-list");
    listIdx = -1;
    list.innerHTML = items.length ? items.map((n, i) => `<div class="mc-opt" role="option" data-mc-add="${esc(n)}" id="mc-opt-${i}">${esc(n)}</div>`).join("") : `<div class="mc-opt mc-opt-none">No match in this database</div>`;
    list.hidden = false;
  }
  function hideList() { $("mc-list").hidden = true; }
  function addChem(name) {
    if (!DATA[name] || stream.includes(name)) return;
    stream.push(name);
    $("mc-q").value = "";
    hideList();
    syncUrl();
    renderStream();
  }

  // ---------- URL state (shareable checks) ----------
  function syncUrl() {
    if (window.PCE_COMPAT_TAB && window.PCE_COMPAT_TAB !== "material") return;
    try {
      const p = new URLSearchParams();
      if (stream.length) p.set("c", stream.join("|"));
      if (tempC !== null) p.set("t", String(tempC));
      const qsStr = p.toString();
      history.replaceState(null, "", location.pathname + (qsStr ? "?" + qsStr : ""));
    } catch (e) { /* ignore */ }
  }
  function readUrl() {
    if (window.PCE_COMPAT_TAB && window.PCE_COMPAT_TAB !== "material") return;
    try {
      const p = new URLSearchParams(location.search);
      const c = p.get("c");
      if (c) stream = c.split("|").filter((n) => DATA[n]);
      const t = parseFloat(p.get("t"));
      if (isFinite(t)) { tempC = t; $("mc-t").value = t; }
    } catch (e) { /* ignore */ }
  }

  // ---------- Init ----------
  function init() {
    const mount = $("calc-mount");
    if (!mount) return;
    if (typeof CHEM_COMPAT === "undefined" || typeof MATERIALS === "undefined") { mount.innerHTML = `<p style="color:var(--rust)">Compatibility data failed to load. Please reload.</p>`; return; }
    DATA = CHEM_COMPAT; MATS = MATERIALS; NAMES = Object.keys(DATA).sort((a, b) => a.localeCompare(b));
    mount.innerHTML = shell();
    $("mc-mat").innerHTML = GROUPS.map((g) => `<optgroup label="${g.name}">${g.mats.filter((m) => MATS.includes(m)).map((m) => `<option>${esc(m)}</option>`).join("")}</optgroup>`).join("");
    selMat = $("mc-mat").value;
    readUrl();
    // "Download PDF": the stream check as shown, never the full rating table
    window.PCME_PDF_CUSTOM = () => {
      if (mode !== "stream") return { error: "Switch to \u201cCheck a process stream\u201d and add your chemicals to download a PDF." };
      if (!stream.length) return { error: "Add one or more chemicals first." };
      const label = (ev) => ev.verdict === "overtemp" ? "Above temp limit" : ev.verdict === "nodata" ? "Incomplete data" : ev.verdict ? RATING[ev.verdict].label : "No data";
      const evs = MATS.map((m) => evaluate(m));
      const order = { E: 0, G: 1, F: 2, N: 3, nodata: 4, overtemp: 5 };
      evs.sort((x, y) => (order[x.verdict] ?? 6) - (order[y.verdict] ?? 6));
      return { title: "Chemical\u2013material compatibility", sub: "Process stream check: each material rated by its worst result across the stream",
        sections: [
          { title: "Stream", head: ["Item", "Value"], widths: [0.35, 0.65], rows: [["Chemicals", stream.join(", ")], ["Temperature", tempC !== null ? tempC + " \u00b0C" : "Not given"]] },
          { title: "Materials of construction", head: ["Material", "Rating", "Notes"], widths: [0.24, 0.18, 0.58], bold: [1], rows: evs.map((ev) => {
            const n = [];
            if (stream.length > 1 && ev.worst && ev.worst !== "E" && ev.verdict !== "overtemp" && ev.verdict !== "nodata") n.push("Limited by: " + ev.limiting.join(", "));
            if (ev.missing.length) n.push("No data for: " + ev.missing.join(", "));
            if (ev.overTemp) n.push(tempC + " \u00b0C is above the " + ev.lim.c + " \u00b0C service limit");
            else if (ev.lim) n.push("Service limit " + ev.lim.c + " \u00b0C");
            ev.warns.forEach((w) => n.push("\u26a0 " + w.text));
            return [ev.mat, label(ev), n.join(". ")];
          }) }],
        notes: ["Ratings are a compiled starting reference, not a substitute for a vendor datasheet or in-house trial. Confirm against your actual concentration, temperature and duty before finalising the MOC.", "Fair ratings should be confirmed with a corrosion coupon test."] };
    };

    mount.addEventListener("click", (e) => {
      const t = e.target;
      const modeBtn = t.closest("[data-mc-mode]"); if (modeBtn) { setMode(modeBtn.dataset.mcMode); return; }
      const add = t.closest("[data-mc-add]"); if (add) { addChem(add.dataset.mcAdd); $("mc-q").focus(); return; }
      const rm = t.closest("[data-mc-remove]"); if (rm) { stream.splice(+rm.dataset.mcRemove, 1); syncUrl(); renderStream(); return; }
      if (t.id === "mc-clear") { stream = []; syncUrl(); renderStream(); return; }
      if (t.id === "mc-print") { window.print(); return; }
      if (t.id === "mc-share") {
        const msg = $("mc-share-msg");
        navigator.clipboard.writeText(location.href).then(() => { msg.textContent = "Link copied"; }, () => { msg.textContent = "Copy the address bar link"; });
        setTimeout(() => { msg.textContent = ""; }, 2000);
      }
    });
    const q = $("mc-q");
    q.addEventListener("focus", showList);
    q.addEventListener("input", showList);
    q.addEventListener("keydown", (e) => {
      const opts = [...$("mc-list").querySelectorAll("[data-mc-add]")];
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (!opts.length) return;
        listIdx = (listIdx + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
        opts.forEach((o, i) => o.classList.toggle("mc-opt-active", i === listIdx));
        opts[listIdx].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        const pick = opts[listIdx >= 0 ? listIdx : 0]; if (pick) addChem(pick.dataset.mcAdd);
      } else if (e.key === "Escape") hideList();
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".mc-search")) hideList(); });
    $("mc-t").addEventListener("input", (e) => { const v = parseFloat(e.target.value); tempC = isFinite(v) ? v : null; syncUrl(); renderStream(); });
    $("mc-mat").addEventListener("change", (e) => { selMat = e.target.value; renderMaterial(); });
    setMode("stream");
  }

  window.PCEMaterialsInit = init;
  // used by the combined Compatibility page to carry chemicals between tabs
  window.PCEMaterials = {
    get: () => stream.slice(),
    set: (names) => { stream = names.filter((n) => DATA && DATA[n]); if (mode !== "stream") setMode("stream"); else renderStream(); syncUrl(); },
    sync: () => syncUrl(),
  };
  window.PCEMaterialsTest = { evaluate: (s, t) => { stream = s; tempC = t; return MATS.map(evaluate); }, setData: (d, m) => { DATA = d; MATS = m; }, WARNINGS, TEMP_LIMITS };
})();
