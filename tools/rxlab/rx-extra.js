// Extra sections, FAQs and SEO overrides for reactions with heavy search demand (Dec 2026).
// Merged by slug in build.js. Text must stay plain and checked; no company or software names.
module.exports = {
  'appel-reaction-alcohol-to-bromide': {
    seo: 'Appel Reaction: Mechanism, Conditions and Work-up',
    desc: 'Appel reaction (PPh₃ + CBr₄) turning an alcohol into an alkyl bromide: animated mechanism, typical conditions, removing triphenylphosphine oxide, scale-up.',
    more: [
      { h: 'Typical conditions',
        p: ['A common lab recipe uses 1.1 to 1.5 equivalents each of triphenylphosphine and carbon tetrabromide in dichloromethane, starting at 0 °C and warming to room temperature over one to a few hours. Acetonitrile and THF also work. Primary and secondary alcohols react well; secondary centres invert, as expected for an SN2 step. Tertiary alcohols give mostly elimination and are a poor fit.'] },
      { h: 'Variants: chlorides, iodides and catalytic versions',
        ul: [
          'Chlorides: the original version used carbon tetrachloride. Carbon tetrachloride is now tightly restricted as an ozone-depleting substance, so chlorides are usually made with thionyl chloride, or with triphenylphosphine and another chlorine source such as hexachloroacetone or N-chlorosuccinimide.',
          'Bromides: N-bromosuccinimide with triphenylphosphine is a common alternative to carbon tetrabromide.',
          'Iodides: triphenylphosphine, iodine and imidazole (the Garegg–Samuelsson conditions) give alkyl iodides under similar mild, neutral conditions.',
          'Catalytic versions, which turn the phosphine oxide back into an active reagent with oxalyl chloride or a silane, have been published, but the stoichiometric reaction is still the one most people run.'] },
      { h: 'Getting rid of triphenylphosphine oxide',
        p: ['Every mole of product brings a mole of triphenylphosphine oxide (molar mass 278 g/mol), so for a small alkyl bromide the oxide can outweigh the product two or three times over. It is the main work-up problem.'],
        ul: [
          'Precipitation: concentrate the reaction and add a poor solvent such as hexane, heptane or cold ether; most of the oxide crystallises and is filtered off.',
          'Complexation: adding zinc chloride or magnesium chloride forms an insoluble complex with the oxide in suitable solvents (ethanol for zinc chloride; a less polar solvent for magnesium chloride), which is then filtered.',
          'Distilling the product off is often possible for volatile alkyl bromides, leaving the oxide behind.',
          'Chromatography works in the lab but is rarely acceptable in a plant.'] },
      { h: 'Is it used at plant scale?',
        p: ['Rarely, and mostly for small volumes of high-value material. The reaction is mild and neutral, which suits acid-sensitive molecules, but its atom economy is poor: each mole of product also makes a mole of triphenylphosphine oxide and a mole of bromoform. For larger volumes, plants usually choose phosphorus tribromide, hydrobromic acid, or a mesylate or tosylate followed by sodium or lithium bromide.'] }
    ],
    faqx: [
      ['What reagents are used in the Appel reaction?', 'Triphenylphosphine with a tetrahalomethane: carbon tetrabromide for bromides, and originally carbon tetrachloride for chlorides. Iodides are made with triphenylphosphine, iodine and imidazole. Dichloromethane or acetonitrile at 0 °C to room temperature is typical.'],
      ['Does the Appel reaction invert stereochemistry?', 'Yes. Bromide displaces the activated oxygen from the back side in an SN2 step, so a secondary alcohol gives the bromide with inverted configuration.'],
      ['How do you remove triphenylphosphine oxide after an Appel reaction?', 'Concentrate and add hexane, heptane or cold ether so most of the oxide crystallises out, or add zinc chloride or magnesium chloride to precipitate it as a complex. Volatile products can also be distilled away from it.']
    ]
  },
  'darzens-glycidic-ester-synthesis': {
    seo: 'Darzens Reaction: Mechanism and Glycidic Esters',
    desc: 'Darzens reaction of an aldehyde or ketone with an α-chloroester to a glycidic (epoxy) ester: animated mechanism, bases, conditions and plant uses.',
    more: [
      { h: 'Typical conditions',
        p: ['The carbonyl compound and an α-haloester (usually ethyl or methyl chloroacetate) are treated with a strong base: sodium ethoxide or methoxide in the matching alcohol, potassium tert-butoxide in THF or toluene, or sodium hydride. The base is added slowly at about 0 to 10 °C because the deprotonation and the addition to the carbonyl both give out heat. Phase-transfer versions use concentrated sodium hydroxide with a quaternary ammonium salt.'] },
      { h: 'What the glycidic ester is used for',
        p: ['The epoxy ester is rarely the end product. Hydrolysis to the glycidic acid followed by decarboxylation gives an aldehyde or ketone with one more carbon than the starting carbonyl, a classic homologation.'],
        ul: [
          'Ibuprofen: the original commercial route made the glycidic ester from 4-isobutylacetophenone and ethyl chloroacetate, then hydrolysed and decarboxylated it to the aldehyde one carbon longer.',
          'Diltiazem: the key intermediate, methyl 3-(4-methoxyphenyl)glycidate, is made by a Darzens reaction of anisaldehyde with methyl chloroacetate and then resolved.'] },
      { h: 'Selectivity and side reactions',
        ul: [
          'Both cis and trans epoxides form; with aromatic aldehydes the trans isomer usually dominates, and the ratio depends on base, solvent and temperature.',
          'The α-haloester can condense with itself (Claisen-type) if it sees base without the carbonyl partner, so the two are mixed first and then either the base is added to them or they are added together to the base.',
          'Water or excess hydroxide hydrolyses the ester; keep the system dry unless you are running the phase-transfer version on purpose.',
          'Aldehydes that enolise easily can undergo aldol side reactions.'] }
    ],
    faqx: [
      ['What is the Darzens reaction?', 'It is the base-promoted reaction of an aldehyde or ketone with an α-haloester that gives an α,β-epoxy ester, called a glycidic ester. The ester enolate adds to the carbonyl and the alkoxide formed then displaces the halide inside the same molecule to close the epoxide ring.'],
      ['Which base is used in the Darzens condensation?', 'Sodium ethoxide or methoxide, potassium tert-butoxide or sodium hydride are common. Phase-transfer conditions with concentrated sodium hydroxide and a quaternary ammonium salt are also used.'],
      ['Where is the Darzens reaction used industrially?', 'It was used in the original ibuprofen route to add one carbon to 4-isobutylacetophenone, and it makes the glycidic ester intermediate for diltiazem.']
    ]
  },
  'knoevenagel-condensation': {
    seo: 'Knoevenagel Condensation: Mechanism and Catalysts',
    desc: 'Knoevenagel condensation of an aldehyde with an active methylene compound: animated mechanism, piperidine and other catalysts, Doebner variant, water removal.',
    more: [
      { h: 'Typical conditions',
        p: ['An aldehyde (ketones react more slowly) and an active methylene compound such as diethyl malonate, ethyl cyanoacetate, malononitrile or Meldrum’s acid react with a weak base as catalyst. Piperidine, often with a little acetic acid, is the classic choice; ammonium acetate, β-alanine and pyridine are also used. One mole of water forms per mole of product, so many processes run in toluene under reflux with a Dean–Stark trap to remove it and push the equilibrium forward.'] },
      { h: 'The Doebner modification',
        p: ['With malonic acid in pyridine and a little piperidine, the condensation is followed by loss of carbon dioxide on heating, giving an α,β-unsaturated acid directly, for example cinnamic acid from benzaldehyde. Plan for the CO₂: about 0.42 kg (about 0.23 m³ at 25 °C) per kg of malonic acid that reacts, and it comes off as the batch is heated.'] },
      { h: 'Where it is used',
        ul: [
          'Cinnamic acids and their esters for flavours, fragrances and drug intermediates.',
          'Entacapone, a Parkinson’s disease drug, is made by a Knoevenagel condensation of a substituted benzaldehyde with N,N-diethylcyanoacetamide.',
          'Benzylidene malonates and cyanoacrylates as building blocks for heterocycles.'] },
      { h: 'Control points',
        ul: [
          'Strong bases cause self-condensation of the aldehyde; the weak amine catalyst is chosen to avoid that.',
          'The product is an alkene and can be formed as E and Z isomers when the two activating groups differ; check the isomer ratio by HPLC.',
          'Malononitrile is toxic and can polymerise violently with strong bases such as sodium hydroxide, or when heated above about 130 °C; add it in a controlled way and keep it cool in storage.'] }
    ],
    faqx: [
      ['What catalyst is used in the Knoevenagel condensation?', 'A weak base, most often piperidine with a little acetic acid. Ammonium acetate, β-alanine and pyridine are also used. Strong bases are avoided because they make the aldehyde condense with itself.'],
      ['What is the Doebner modification of the Knoevenagel condensation?', 'Malonic acid is used in pyridine with a little piperidine. After the condensation the product loses carbon dioxide on heating, giving an α,β-unsaturated acid such as cinnamic acid directly.'],
      ['Why is water removed in a Knoevenagel condensation?', 'One mole of water forms per mole of product and the reaction is reversible. Removing water, often with toluene and a Dean–Stark trap, drives it to completion.']
    ]
  }
};
