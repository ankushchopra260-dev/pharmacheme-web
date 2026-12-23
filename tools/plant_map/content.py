"""Hand-written content of the plant map. Edit here, then run: python3 tools/plant_map/build.py"""
ORDER = ["T-100", "R-200", "C-300", "D-400", "Q-500", "E-800", "U-600", "S-700", "CR-900"]
FLOW = ["T-100", "R-200", "C-300", "D-400", "Q-500"]          # upstream to downstream
SIDE = {"E-800", "U-600", "S-700", "CR-900"}

# slug, name, page title, description on the page, short description for search engines
UNITS = {
 "T-100": ("stores", "Stores", "Stores: Solvent Data, Chemical Compatibility and Molecules",
   "Solvent and chemical data you need before anything is charged: boiling points under vacuum, azeotropes, compatibility, storage and basic chemistry.",
   "solvent data, chemical compatibility, molecules and basic chemistry."),
 "R-200": ("reactor", "Reactor", "Reactor: Batch Heating, Mixing, Dosing and Scale-up",
   "Charging, heating and cooling, mixing, dosing, kinetics and scale-up of batch reactors, plus technology transfer from R&D.",
   "batch heating and cooling, mixing, dosing, kinetics and scale-up."),
 "C-300": ("separation", "Separation", "Separation: Distillation, Filtration and Crystallisation",
   "Distillation, solvent recovery, work-up, filtration, crystallisation, evaporation and scrubbing.",
   "distillation, solvent recovery, filtration, crystallisation and scrubbing."),
 "D-400": ("drying", "Drying", "Drying: Centrifuges, Dryers and Moisture",
   "Centrifuges, dryers and the moisture targets that decide when a batch is finished.",
   "centrifuges, dryers and moisture targets."),
 "Q-500": ("qc-gmp", "QC and GMP", "QC and GMP: Validation, URS, Licences and Effluent",
   "ICH Q7, URS and qualification, cleaning validation, documentation, licences and environmental consents.",
   "ICH Q7, URS, validation, licences and effluent compliance."),
 "E-800": ("engineering", "Engineering", "Engineering: Pumps, Piping, P&ID, Projects and Costs",
   "Pumps, pipes, valves and instruments; P&ID and PFD drawing; projects, plant economics and capex, maintenance and the industrial processes.",
   "pumps, piping, instruments, P&ID, projects and plant costs."),
 "U-600": ("utilities", "Utilities", "Utilities: Steam, Cooling Water, Chillers, Air and Nitrogen",
   "Steam, cooling water, chillers, compressed air, nitrogen, power and energy saving.",
   "steam, cooling water, chillers, compressed air, nitrogen and power."),
 "S-700": ("process-safety", "Process safety", "Process Safety: Relief, Runaway, Static and HAZOP",
   "Relief sizing, runaway reactions, inerting, static, HAZOP and what real accidents teach.",
   "relief sizing, runaway, inerting, static, HAZOP and case studies."),
 "CR-900": ("control-room", "Control room", "Control Room: Training, Games, GATE and Interviews",
   "Training modules, whiteboard lessons, games, videos, GATE, interviews and the digital side of running a plant.",
   "training modules, whiteboard lessons, games, GATE and interviews."),
}

# collections shown as one box instead of a card per page: url, name, text, unit
COLL = [
 ("/solvents/", "Solvent data", "Boiling point under vacuum, flash point, density and TLV for {n} solvents, plus azeotrope tables.", "T-100"),
 ("/calculators/compatibility/", "Chemical compatibility", "Which chemicals can share a line, drum or tank, one page per chemical.", "T-100"),
 ("/molecules/", "Molecules and reactions", "Structure builder, reaction builder and the Reaction Lab with plant work-up for named reactions.", "T-100"),
 ("/gate/", "GATE Chemical Engineering", "Free mock tests, topic tests and the formula sheet.", "CR-900"),
]

# the four pages shown first for each unit, picked by hand
FIRST = {
 "T-100": ["/solvents/", "/calculators/compatibility/", "/molecules/", "/design-tools/storage-tank-design/"],
 "R-200": ["/process-modelling/heating-cooling-time-simulator/", "/calculators/heat-load-calculator/", "/process-modelling/semi-batch-dosing-simulator/", "/calculators/agitator-simulator/"],
 "C-300": ["/calculators/solvent-recovery-calculator/", "/calculators/batch-distillation-simulator/", "/calculators/filtration-calculator/", "/calculators/mccabe-thiele/"],
 "D-400": ["/calculators/loss-on-drying-calculator/", "/calculators/dryer-drying-time-calculator/", "/calculators/centrifuge-cake-weight-calculator/", "/articles/drying-and-dryer-scale-up/"],
 "Q-500": ["/articles/ich-q7-gmp-for-apis/", "/gmp/cleaning-validation-limits/", "/gmp/impurity-limits/", "/design-tools/urs-builder/"],
 "E-800": ["/design-tools/line-sizing/", "/calculators/npsh-calculator/", "/calculators/pump-head-calculator/", "/design-tools/pid/"],
 "U-600": ["/calculators/steam-tables/", "/utilities/steam-boiler/", "/utilities/cooling-tower/", "/utilities/chillers-vam/"],
 "S-700": ["/calculators/relief-valve-sizing/", "/calculators/mtsr-calculator/", "/calculators/nitrogen-purge-calculator/", "/articles/hazop-made-practical/"],
 "CR-900": ["/gate/", "/process-engineering-faq/", "/whiteboard/", "/games/"],
}

WRONG = ("When something goes wrong", "Start from what you see on the plant.")
ASK = ("Questions people bring here", "Start from what you need to know.")
HELP_HEAD = {"T-100": ASK, "S-700": ASK, "CR-900": ASK}      # every other unit uses WRONG
HELP = {
 "T-100": [("At what temperature does it boil under vacuum?", "/solvents/"), ("Can these two chemicals share a line or drum?", "/calculators/compatibility/"),
           ("How much solvent does the tank lose through its vent?", "/articles/storage-tank-breathing-losses/"), ("Which solvent for this swap?", "/articles/solvent-swap-and-selection/")],
 "R-200": [("Batch takes too long to heat or cool", "/process-modelling/heating-cooling-time-simulator/"), ("Temperature overshoots while dosing", "/articles/semi-batch-dosing-accumulation/"),
           ("Lab yield not reached in the plant", "/articles/scale-up-troubleshooting-playbook/"), ("Poor mixing, solids settling", "/articles/mixing-scale-up/"),
           ("Reaction stalls, conversion low", "/articles/improve-reaction-conversion-and-yield/")],
 "C-300": [("Solvent recovery taking longer than before", "/articles/solvent-recovery-troubleshooting/"), ("Filtration takes hours", "/articles/filtration-calculation/"),
           ("Distillate purity falling", "/articles/distillation-basics/"), ("Emulsion in the work-up", "/articles/workup-and-phase-separation/"), ("Crystals too fine to filter", "/articles/crystallisation-scale-up/")],
 "D-400": [("Drying takes longer than in the lab", "/calculators/dryer-drying-time-calculator/"), ("LOD not coming down", "/articles/drying-and-dryer-scale-up/"), ("Cake too wet after spinning", "/articles/centrifuge-cake-weight/"), ("Solvent too wet for the next step", "/calculators/drying-agent-calculator/")],
 "Q-500": [("Audit observation on cleaning", "/articles/cleaning-validation-api-plants/"), ("Test result out of specification", "/articles/qc-lab-basics-oos-oot/"),
           ("Gaps in batch records", "/articles/gmp-documentation-data-integrity/"), ("Impurity above the limit", "/articles/scale-up-troubleshooting-playbook/"), ("Consent to operate about to expire", "/articles/pollution-control-consent-cte-cto/")],
 "E-800": [("Pump cavitating or noisy", "/calculators/npsh-calculator/"), ("High pressure drop in a line", "/design-tools/line-sizing/"), ("Control valve hunting", "/articles/pid-control-tuning/"),
           ("Mechanical seal keeps failing", "/articles/pump-and-mechanical-seal-troubleshooting/"), ("Heat exchanger not reaching its duty", "/whiteboard/heat-exchangers/")],
 "U-600": [("Steam bill too high", "/articles/steam-system-efficiency/"), ("Cooling tower approach is poor", "/articles/cooling-tower-calculations/"), ("Chiller drawing more power per TR", "/utilities/chillers-vam/"),
           ("Nitrogen or air use higher than it should be", "/articles/compressed-air-and-nitrogen/"), ("Electricity bill higher than expected", "/articles/plant-energy-map-and-electricity-bill-analysis/")],
 "S-700": [("Is the relief valve big enough?", "/calculators/relief-valve-sizing/"), ("Could this reaction run away at plant scale?", "/articles/how-to-read-dsc-arc-rc1-tsu/"),
           ("How much nitrogen to inert a vessel?", "/calculators/nitrogen-purge-calculator/"), ("Can charging solvent cause a spark?", "/articles/static-electricity-solvent-fires/"), ("How do I run a HAZOP?", "/articles/hazop-made-practical/")],
 "CR-900": [("Interview next week?", "/process-engineering-faq/"), ("Starting GATE preparation?", "/gate/"), ("Too many alarms on the DCS?", "/articles/alarm-management-basics-plants/"),
            ("New operators to train?", "/games/plant-operator/"), ("Where does AI fit in a plant?", "/articles/ai-basics-for-chemical-engineers/")],
}

ROLES = [
 ("Student", "B.Tech or M.Tech in chemical engineering", "CR-900",
  ["/whiteboard/", "/training/modules/", "/games/build-and-run/", "/games/", "/articles/dimensionless-numbers/"]),
 ("Fresher or GATE aspirant", "First job, an interview or GATE this year", "CR-900",
  ["/process-engineering-faq/", "/articles/process-design-engineer-interview-questions/", "/articles/how-to-read-a-pid/", "/articles/lab-to-plant-scale-up-checklist/", "/gate/"]),
 ("Plant or process engineer", "Running batches and fixing daily problems", "R-200",
  ["/calculators/heat-load-calculator/", "/process-modelling/heating-cooling-time-simulator/", "/calculators/solvent-recovery-calculator/", "/calculators/pipe-pressure-drop/", "/articles/batch-cycle-time-debottlenecking/"]),
 ("Safety and EHS", "Hazard studies, relief and statutory work", "S-700",
  ["/articles/hazop-made-practical/", "/calculators/relief-valve-sizing/", "/calculators/tank-vent-sizing/", "/articles/static-electricity-solvent-fires/", "/processes/licences/"]),
 ("Project and design engineer", "New block, new plant, new equipment", "E-800",
  ["/design-tools/pid/", "/design-tools/urs-builder/", "/calculators/design-pressure-temperature/", "/design-tools/project-planner/", "/articles/epc-epcm-lstk-project-types/"]),
 ("Manager or plant head", "Cost, capacity and compliance", "E-800",
  ["/plant-economics/", "/articles/opex-reduction-api-plants/", "/articles/oee-batch-plants/", "/articles/ich-q7-gmp-for-apis/", "/articles/role-of-site-head/"]),
]

# names used on the map where the page's own title is unclear out of context
NAMES = {
 "/gate/": "GATE mock tests and formula sheet", "/games/": "All chemical engineering games", "/games/build-and-run/": "Build and Run game", "/games/plant-operator/": "Plant Operator game",
 "/whiteboard/": "Whiteboard lessons", "/training/modules/": "Free training modules", "/plant-economics/": "Plant economics for engineers", "/solvents/": "Solvent data",
 "/calculators/compatibility/": "Chemical compatibility", "/molecules/": "Molecules and reactions", "/training/": "Training for your team", "/plant-tour/": "Virtual Plant Tour in 3D",
 "/process-safety/": "Process Safety: lessons, quiz and case studies", "/calculators/agitator-simulator/": "Agitator Comparison Simulator",
}
TEXTS = {
 "/calculators/agitator-simulator/": "Compare two agitator setups side by side: flow pattern, blending and solids lift, with Reynolds number, tip speed and power draw.",
}
EXTRA = ["/calculators/agitator-simulator/"]                  # public pages without front matter, so not in the search data

# where a NEW page goes until someone places it in placement.json (first match wins)
RULES = [
 ("S-700", r"^/process-safety/|relief|vent-siz|tank-vent|runaway|hazop|hazid|lopa|fmea|\binert|static-elec|explos|flammab|\bfire\b|rupture|hazard|toxic|\bdsc\b|incident|accident|permit|\bsil\b|safety|emergency|\bdust\b"),
 ("Q-500", r"gmp|ich-q|\burs\b|validation|qualification|cleaning|audit|statutory|complian|licen|regulat|documentation|deviation|capa\b|\betp\b|effluent|pollution|consent|residual-solvent"),
 ("CR-900", r"^/(gate|training|whiteboard|games|videos|freshers)/|interview|career|\bai\b|machine-learning|alarm|historian|\bdcs\b|automation|dashboard"),
 ("U-600", r"^/utilities/|steam|boiler|cooling-tower|chiller|compressor|compressed-air|nitrogen|psychrom|power-factor|insulation|energy|utilit|water-treat"),
 ("D-400", r"\bdry|dryer|centrifug|\bmill|sifter|\blod\b|loss-on-drying|nutsche|granulat|particle-size"),
 ("C-300", r"distill|mccabe|filtrat|filter|extract|scrubber|absor|evapor|crystal|column|solvent-recovery|separat|membrane|condens|adsor"),
 ("T-100", r"compatib|solvent|azeotrop|organic|stoichi|warehouse|storage|density|boiling|flash-point|molecular"),
 ("E-800", r"^/design-tools/|^/processes/|pipe|line-siz|pressure-drop|valve|pump|npsh|\bpfd\b|\bpid\b|project|equipment|instrument|cost|capex|economic|npv|layout|corrosion|exchanger|maintenance"),
 ("R-200", r"reactor|batch|jacket|agitat|mix|scale-up|dosing|heat-load|heat-transfer|kinetic|^/process-modelling/|exotherm|yield|conversion|reaction|transfer"),
]
SKIP = r"^/$|^/(about|contact|privacy-policy|terms|custom-solutions|exclusive|admin|plant-map|PCCPL-LALRU)(/|$)|^/(articles|calculators)/$|release-notes|free-process-engineering-tools|/live/$"

# ---------------- "Follow one batch" ----------------
# unit, heading, what happens, the sum, (tool url, link text), what goes wrong, batch so far
TOUR = [
 ("T-100", "Check what is going into the reactor",
  "The recipe calls for 1,000 litres of toluene, 150 kg of A and 110 kg of B. Before anything moves, the stores and the shift engineer check three things: that each material is the right one and the right grade, that A, B and toluene can safely share the same lines, and what toluene does when it warms up.",
  "1,000 L × 0.867 kg/L = 867 kg of toluene. It boils at 110.6 °C and has a flash point of 4 °C, so it gives off a flammable vapour at any normal room temperature.",
  ("/solvents/toluene/", "Open the toluene data page"),
  "The wrong drum. Check the label against the batch record before it is opened.",
  "Nothing charged yet"),
 ("S-700", "Take the air out before the solvent goes in",
  "Toluene vapour needs oxygen to burn, so the empty 2,000 L reactor is purged with nitrogen first. If the vessel is rated for it, it is pressurised to 1 bar g, vented to a safe place, and the cycle is repeated.",
  "In absolute pressure the vessel goes from 1.01 to 2.01 bar and back, so with pure nitrogen and good mixing each cycle multiplies the oxygen by 1.01 ÷ 2.01, about half: 21 → 10.6 → 5.3 → 2.7 %. Three cycles bring it below a 5 % target.",
  ("/calculators/nitrogen-purge-calculator/", "Work out purge cycles for your vessel"),
  "Counting cycles on a vessel that never reached pressure. Read the gauge, or better, an oxygen analyser.",
  "Reactor empty, under nitrogen"),
 ("E-800", "Move the solvent",
  "The toluene is pumped from its tank to the reactor in about 20 minutes. Toluene holds static charge, so the pipe, pump and reactor are bonded and earthed, and the toluene goes in slowly through a dip pipe, not in free fall.",
  "1 m³ in 20 minutes is 3 m³/h. In a 1½ inch schedule 40 pipe (40.9 mm bore) that is 0.63 m/s, below the 1 m/s used as a limit until the end of the dip pipe is covered.",
  ("/design-tools/line-sizing/", "Size a line"),
  "A bigger pump to save ten minutes. Double the flow and the velocity goes above 1 m/s.",
  "867 kg toluene in the reactor"),
 ("U-600", "Heat it with steam",
  "A is charged through a closed system, so the reactor stays under nitrogen. If the manhole was opened, the oxygen is brought back below 5 % before any heating. The batch is then heated from 25 to 80 °C. Steam condenses in the jacket and gives up its latent heat.",
  "Take specific heats of 0.43 for toluene (the average over 25 to 80 °C), 0.35 for A and 0.12 kcal/kg·°C for 900 kg of steel. Together they take up about 533 kcal for each °C. For 55 °C that is 29,300 kcal. Steam at 3.5 bar g gives about 506 kcal/kg, so the batch needs about 58 kg of steam before losses.",
  ("/calculators/steam-heating-calculator/", "Calculate steam for a batch"),
  "A steam trap that has failed shut. The jacket fills with condensate and heating almost stops.",
  "867 kg toluene and 150 kg A at 80 °C"),
 ("R-200", "Dose the reagent and take the heat away",
  "B is added over two hours. It reacts as it goes in and gives off heat, so the condensate is drained, the jacket is switched to cooling water and the batch is held at 80 °C.",
  "The reaction gives off 30,000 kcal. The full batch, with B at about 0.4 kcal/kg·°C, takes up about 470 kcal for each °C. Added all at once with no cooling, that is a rise of about 64 °C if the steel is ignored, enough to take the batch from 80 °C past the boiling point of toluene. Spread over two hours, with B reacting as fast as it is added, it is 15,000 kcal/h. With U = 300 kcal/h·m²·°C and 4 m² of jacket, a difference of 12.5 °C between batch and jacket is enough.",
  ("/process-modelling/semi-batch-dosing-simulator/", "Run the dosing simulator"),
  "Dosing while the batch is too cold. B collects unreacted and then reacts all together when the batch warms up, or if cooling fails.",
  "About 1,127 kg in the reactor, reaction complete"),
 ("C-300", "Get the product out of solution",
  "The batch is cooled slowly to 10 °C, with chilled water at the end. The product crystallises, the slurry goes to a centrifuge under nitrogen, and the toluene that leaves with the liquid goes for recovery.",
  "The theoretical yield is 230 kg of product. The reaction gives 92 % of that, 212 kg. At 10 °C toluene still holds 0.02 kg of product per kg, so about 17 kg stays dissolved and about 194 kg crystallises. Washing losses are ignored here.",
  ("/process-modelling/solubility-curve-crystallisation/", "Plot a solubility curve and yield"),
  "Cooling too fast. The crystals come out fine, and filtration can take hours.",
  "194 kg of product as crystals"),
 ("D-400", "Dry the cake",
  "The centrifuge takes out most of the liquid, but the cake still holds toluene. The rest is removed under vacuum with a warm jacket.",
  "At 15 % loss on drying (wet basis) the wet cake weighs 194 ÷ 0.85 = 228 kg. Dried to 0.5 % it weighs 195 kg, so the dryer removes about 33 kg of toluene.",
  ("/calculators/dryer-drying-time-calculator/", "Estimate a drying time"),
  "Raising the jacket temperature to hurry it. The outside of a lump dries hard and traps solvent inside.",
  "195 kg of dry product at 0.5 % LOD"),
 ("Q-500", "Prove it is good enough to use",
  "A sample goes to the laboratory for assay, impurities and residual solvent. The batch waits until QA releases it.",
  "The ICH Q3C limit for toluene is 890 ppm, based on a dose of up to 10 g a day. A loss on drying of 0.5 % could be up to 5,000 ppm of toluene, more than five times that. Here gas chromatography confirms it is mostly toluene, so the batch is dried further until it passes.",
  ("/articles/api-impurities-solvents-elemental-nitrosamines/", "See the solvent and impurity limits"),
  "Treating LOD as a residual solvent test. LOD can't tell toluene from water; gas chromatography can.",
  "Dried further, tested and released: about 194 kg"),
 ("CR-900", "Look back at the trend",
  "The batch is finished, and its temperature, pressure and flow records show where the time went.",
  "The reactor was busy for 16 hours, so it can make 24 ÷ 16 = 1.5 batches a day, about 292 kg. Six of those hours were cooling. If a trial shows the crystals still filter well with four hours of cooling, it makes 24 ÷ 14 = 1.71 batches a day, about 334 kg: 14 % more from the same reactor.",
  ("/design-tools/historian-simulator/", "Practise reading plant trends"),
  "Speeding up a step that isn't the bottleneck. If the dryer is the slow step, a faster reactor only makes batches queue.",
  "Batch closed: about 194 kg, and an idea for the next one"),
]
