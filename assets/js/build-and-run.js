/* Build and Run: assemble six pieces of plant (pump, reactor, centrifuge, exchanger, filter-dryer, column), then run them.
   Each level has a hook-up stage (what goes around the equipment) and an inside stage (what goes in it).
   Wrong parts show what would happen on the plant, with the reason. Progress stays in this browser. */
(function () {
  'use strict';
  var root = document.getElementById('ba-root');
  if (!root) return;

  /* ---------- parts ---------- */
  var P = {
    ball: ['Ball valve (full bore)', 'v', 'ball'], gate: ['Gate valve', 'v', 'gate'], globe: ['Globe valve', 'v', 'globe'],
    nrv: ['Non-return valve', 'v', 'nrv'], ystr: ['Y-strainer', 'ystr'], ro: ['Restriction orifice', 'ro'],
    redtop: ['Eccentric reducer, flat side up', 'red', 'top'], redbot: ['Eccentric reducer, flat side down', 'red', 'bot'],
    redcon: ['Concentric reducer', 'red', 'con'], pg: ['Pressure gauge', 'i', 'PI'], rd: ['Rupture disc + safety valve', 'rd'],
    sight: ['Sight glass', 'sight'],
    imp: ['Closed impeller', 'imp'], wring: ['Wear ring', 'ring'], mseal: ['Mechanical seal', 'seal'], packing: ['Gland packing', 'pack'],
    brg: ['Ball bearings', 'brg'], fcoup: ['Flexible coupling', 'coup', 'flex'], rcoup: ['Rigid coupling', 'coup', 'rigid'],
    diaph: ['Diaphragm', 'diaph'], lobe: ['Lobe rotor', 'lobe'],
    cond: ['Vent condenser', 'cond'], n2: ['Nitrogen with regulator', 'gas', 'N₂'], air: ['Compressed air', 'gas', 'AIR'],
    fcv: ['Flow meter + control valve', 'fcv'], xv: ['Trip valve (closes on high temperature)', 'xv'],
    dip: ['Dip pipe below liquid level', 'dip', 'long'], nozzle: ['Short nozzle (liquid falls in)', 'dip', 'short'],
    twl: ['Thermowell into the liquid', 'tw', 'long'], tws: ['Short thermowell', 'tw', 'short'], trap: ['Steam trap', 'trap'],
    gbox: ['Motor with gearbox', 'drive', 'gbox'], direct: ['Motor direct, 1440 rpm', 'drive', 'direct'],
    dseal: ['Double mechanical seal with barrier fluid', 'seal2'], pbt: ['Pitched-blade turbine', 'pbt'], anchor: ['Anchor impeller', 'anchor'],
    baffle: ['Baffle', 'baffle'], fbv: ['Flush-bottom valve', 'fbv'], light: ['Sight glass with light glass', 'sight'],
    n2p: ['Nitrogen purge', 'gas', 'N₂'], o2a: ['Oxygen analyser with trip', 'i', 'AT'], earth: ['Earthing and bonding', 'earth'],
    vs: ['Vibration switch (trips motor)', 'i', 'VS'], lid: ['Lid interlock', 'i', 'ZS'], loop: ['Loop seal', 'loop'],
    drop: ['Open drop to drain', 'drop'], scrub: ['Vent to scrubber', 'vent', 'scr'], room: ['Vent to the room', 'vent', 'room'],
    spray: ['Spray wash pipe', 'spray'], hose: ['Open hose', 'hose'],
    perf: ['Perforated basket', 'basket', 'perf'], solid: ['Solid bowl', 'basket', 'solid'], cloth: ['Filter cloth', 'cloth'],
    belt: ['Motor, V-belt and inverter', 'belt'], brake: ['Brake', 'brake'], pend: ['Pendulum suspension', 'susp', 'pend'],
    bolt: ['Bolted rigid to the floor', 'susp', 'bolt'],
    tcv: ['Temperature control valve', 'cv', 'TC'], ventv: ['Vent valve', 'vsm', 'up'], drainv: ['Drain valve', 'vsm', 'down'],
    trv: ['Thermal relief valve', 'rv'], tt: ['Temperature transmitter', 'i', 'TT'], dpi: ['Differential pressure gauge', 'i', 'DPI'],
    vg: ['Absolute pressure gauge', 'i', 'PIA'],
    tsheet: ['Tube sheet', 'tsheet'], segbaff: ['Segmental baffles', 'segb'], longbaff: ['Longitudinal baffle', 'longb'],
    imping: ['Impingement plate', 'imping'], passp: ['Pass partition plate', 'passp'], bellow: ['Expansion bellows', 'bellow'],
    rigidsh: ['Plain shell, no expansion joint', 'rigidsh'],
    vacsys: ['Condenser and receiver, then vacuum pump', 'vacsys'], vacdirect: ['Vacuum pump, connected directly', 'vacd'],
    dustf: ['Vapour dust filter', 'dustf'], hw: ['Hot water with temperature control', 'hw'], steamraw: ['Steam at 3.5 bar g', 'gas', 'STM'],
    torque: ['Agitator load monitor', 'i', 'JI'], sidev: ['Side discharge valve', 'sidev'],
    clothplate: ['Filter cloth on a support plate', 'clothp'], liftag: ['Agitator that can be raised and lowered', 'liftag'],
    sprayball: ['Spray balls for cleaning', 'sball'],
    maincond: ['Overhead condenser', 'cond'], reflux: ['Reflux splitter', 'reflux'], coldtrap: ['Brine-cooled vent condenser', 'cold'],
    vcv: ['Vacuum controller with nitrogen bleed', 'cv', 'PC'],
    spack: ['Structured packing', 'pack2'], trays: ['Sieve trays', 'trays'], distrib: ['Liquid distributor', 'distrib'],
    openpipe: ['Open pipe end', 'openpipe'], support: ['Packing support grid', 'grid'], solidp: ['Solid plate', 'solidp'],
    demister: ['Demister pad', 'demist']
  };

  /* ---------- part icons (centred on 0,0, about 40 px) ---------- */
  function icon(id) {
    var p = P[id], k = p[1], a = p[2], s = '';
    var bow = '<path d="M-17,-10 L-17,10 L17,-10 L17,10 Z" class="ic"/>';
    if (k === 'v') {
      s = bow;
      if (a === 'ball') s += '<circle r="6" class="icf"/>';
      if (a === 'gate') s += '<path d="M0,0 V-16 M-6,-16 H6" class="ic"/>';
      if (a === 'globe') s += '<circle r="5" class="icd"/><path d="M0,-5 V-16 M-6,-16 H6" class="ic"/>';
      if (a === 'nrv') s = '<path d="M-17,-10 L-17,10 L17,-10 L17,10 Z" class="ic"/><path d="M-17,-10 L-17,10 L0,0 Z" class="icd"/><path d="M-6,-16 L8,-16 M3,-20 L8,-16 L3,-12" class="ic"/>';
    } else if (k === 'i') {
      s = '<circle r="16" class="icf"/><path d="M-16,0 H16" class="ic" stroke-width="1"/><text y="-3" class="it">' + a + '</text>';
    } else if (k === 'ystr') s = '<path d="M-18,0 H18 M-6,0 L8,14" class="ic"/><rect x="4" y="10" width="8" height="8" class="icf" transform="rotate(45 8 14)"/>';
    else if (k === 'ro') s = '<path d="M-18,0 H-4 M4,0 H18 M-4,-14 V14 M4,-14 V14" class="ic"/><text y="26" class="it s">RO</text>';
    else if (k === 'red') s = a === 'con' ? '<path d="M-16,-14 L16,-7 L16,7 L-16,14 Z" class="icf"/>' :
      a === 'top' ? '<path d="M-16,-12 L16,-12 L16,2 L-16,16 Z" class="icf"/><path d="M-16,-12 H16" class="ich"/>' :
        '<path d="M-16,-16 L16,-2 L16,12 L-16,12 Z" class="icf"/><path d="M-16,12 H16" class="ich"/>';
    else if (k === 'rd') s = '<path d="M-14,10 Q0,-6 14,10" class="ic"/><path d="M-10,-4 L10,-4 L0,-18 Z" class="icf"/><path d="M0,-4 V4" class="ic"/>';
    else if (k === 'sight') s = '<circle r="14" class="icf"/><circle r="8" class="icg"/>';
    else if (k === 'imp') s = '<circle r="15" class="icf"/><path d="M0,0 Q8,-4 10,-12 M0,0 Q4,8 12,9 M0,0 Q-8,4 -10,12 M0,0 Q-4,-8 -12,-9" class="ic"/>';
    else if (k === 'ring') s = '<circle r="14" class="ic" stroke-width="5"/>';
    else if (k === 'seal') s = '<rect x="-14" y="-14" width="10" height="28" class="icf"/><rect x="4" y="-14" width="10" height="28" class="icd"/>';
    else if (k === 'seal2') s = '<rect x="-16" y="-14" width="7" height="28" class="icf"/><rect x="-6" y="-14" width="12" height="28" class="icg"/><rect x="9" y="-14" width="7" height="28" class="icf"/>';
    else if (k === 'pack') s = '<path d="M-14,-14 V14 M-7,-14 V14 M0,-14 V14 M7,-14 V14 M14,-14 V14" class="ic" stroke-width="4"/>';
    else if (k === 'brg') s = '<circle r="15" class="ic"/><circle r="7" class="ic"/><circle cx="0" cy="-11" r="3" class="icd"/><circle cx="11" cy="0" r="3" class="icd"/><circle cx="0" cy="11" r="3" class="icd"/><circle cx="-11" cy="0" r="3" class="icd"/>';
    else if (k === 'coup') s = a === 'flex' ? '<rect x="-16" y="-12" width="12" height="24" class="icf"/><rect x="4" y="-12" width="12" height="24" class="icf"/><path d="M-4,-8 Q0,-4 4,-8 M-4,0 Q0,4 4,0 M-4,8 Q0,4 4,8" class="ic"/>' :
      '<rect x="-16" y="-12" width="32" height="24" class="icf"/><path d="M0,-12 V12" class="ic"/>';
    else if (k === 'diaph') s = '<path d="M-14,-14 Q6,0 -14,14" class="ic" stroke-width="4"/><path d="M-4,-14 V14" class="ic"/>';
    else if (k === 'lobe') s = '<path d="M-14,0 C-14,-12 -4,-12 0,-6 C4,-12 14,-12 14,0 C14,12 4,12 0,6 C-4,12 -14,12 -14,0 Z" class="icf"/>';
    else if (k === 'cond') s = '<rect x="-17" y="-10" width="34" height="20" rx="9" class="icf"/><path d="M-11,-4 H11 M-11,4 H11" class="ic" stroke-width="1.5"/>';
    else if (k === 'gas') s = '<circle r="16" class="icf"/><text y="5" class="it">' + a + '</text>';
    else if (k === 'fcv') s = '<path d="M-17,4 L-17,18 L3,4 L3,18 Z" class="ic" transform="translate(7,-3)"/><circle cx="0" cy="-10" r="8" class="icf"/><text x="0" y="-7" class="it s">FC</text>';
    else if (k === 'xv') s = bow + '<rect x="-7" y="-22" width="14" height="10" class="icd"/><path d="M0,-12 V0" class="ic"/>';
    else if (k === 'dip') s = a === 'long' ? '<path d="M0,-18 V16 M-5,16 H5" class="ic" stroke-width="4"/>' : '<path d="M0,-18 V-4" class="ic" stroke-width="4"/><path d="M0,0 v3 M-3,8 v3 M3,10 v3" class="ic"/>';
    else if (k === 'tw') s = a === 'long' ? '<path d="M0,-18 V16" class="ic" stroke-width="5"/><circle cy="16" r="3" class="icd"/>' : '<path d="M0,-18 V-2" class="ic" stroke-width="5"/><circle cy="-2" r="3" class="icd"/>';
    else if (k === 'trap') s = '<circle r="14" class="icf"/><text y="5" class="it">T</text>';
    else if (k === 'drive') s = a === 'gbox' ? '<rect x="-16" y="-16" width="20" height="14" class="icf"/><rect x="-8" y="-2" width="20" height="16" class="icd"/>' : '<rect x="-16" y="-10" width="32" height="20" rx="4" class="icf"/><text y="5" class="it s">1440</text>';
    else if (k === 'pbt') s = '<path d="M0,-18 V4" class="ic"/><path d="M-16,8 L-2,0 M2,0 L16,8" class="ic" stroke-width="5"/>';
    else if (k === 'anchor') s = '<path d="M0,-18 V4 M-14,-12 V4 Q-14,14 0,14 Q14,14 14,4 V-12" class="ic" stroke-width="4"/>';
    else if (k === 'baffle') s = '<rect x="-4" y="-18" width="8" height="36" class="icf"/>';
    else if (k === 'fbv') s = '<path d="M-16,-8 H16" class="ic"/><path d="M-8,-8 L8,-8 L4,4 L-4,4 Z" class="icf"/><path d="M0,4 V16" class="ic"/>';
    else if (k === 'earth') s = '<path d="M0,-16 V2 M-14,2 H14 M-9,8 H9 M-4,14 H4" class="ic"/>';
    else if (k === 'loop') s = '<path d="M-14,-16 V6 Q-14,14 -6,14 Q2,14 2,6 V-6 Q2,-14 10,-14 H16" class="ic" stroke-width="4"/>';
    else if (k === 'drop') s = '<path d="M0,-16 V2" class="ic" stroke-width="4"/><path d="M-4,8 v4 M4,10 v4 M0,14 v3" class="ic"/>';
    else if (k === 'vent') s = a === 'scr' ? '<rect x="-10" y="-16" width="20" height="32" rx="4" class="icf"/><path d="M-6,-6 H6 M-6,0 H6 M-6,6 H6" class="ic" stroke-width="1.5"/>' : '<path d="M0,10 V-6 M-8,-6 Q0,-20 8,-6" class="ic"/><path d="M-12,-10 q-3,-6 0,-10 M12,-10 q3,-6 0,-10" class="ic" stroke-width="1.5"/>';
    else if (k === 'spray') s = '<path d="M-16,-8 H16" class="ic" stroke-width="4"/><path d="M-10,-4 l-3,10 M-3,-4 l-1,10 M4,-4 l1,10 M11,-4 l3,10" class="ic" stroke-width="1.5"/>';
    else if (k === 'hose') s = '<path d="M-16,-14 Q4,-14 4,0 V8" class="ic" stroke-width="5"/><path d="M4,12 v6" class="ic"/>';
    else if (k === 'basket') s = a === 'perf' ? '<path d="M-15,-14 V14 H15 V-14" class="ic" stroke-width="3"/><path d="M-15,-6 h3 M-15,2 h3 M12,-6 h3 M12,2 h3 M-6,14 v-3 M4,14 v-3" class="icx"/>' : '<path d="M-15,-14 V14 H15 V-14" class="ic" stroke-width="5"/>';
    else if (k === 'cloth') s = '<path d="M-14,-14 V12 H14 V-14" class="ic" stroke-dasharray="2 3" stroke-width="3"/>';
    else if (k === 'belt') s = '<circle cx="-9" r="7" class="icf"/><circle cx="10" r="5" class="icf"/><path d="M-9,-7 L10,-5 M-9,7 L10,5" class="ic"/>';
    else if (k === 'brake') s = '<circle r="13" class="ic"/><path d="M-18,-6 Q-14,-14 -6,-17 M18,6 Q14,14 6,17" class="ic" stroke-width="5"/>';
    else if (k === 'susp') s = a === 'pend' ? '<path d="M-12,-16 V6 M12,-16 V6" class="ic"/><circle cx="-12" cy="10" r="4" class="icd"/><circle cx="12" cy="10" r="4" class="icd"/><path d="M-18,16 H18" class="ic"/>' : '<rect x="-14" y="-10" width="28" height="14" class="icf"/><path d="M-10,4 V14 M10,4 V14 M-18,16 H18" class="ic"/>';
    else if (k === 'box') s = '<rect x="-16" y="-12" width="32" height="24" rx="4" class="icf"/>';
    else if (k === 'cv') s = '<path d="M-17,0 L-17,16 L17,0 L17,16 Z" class="ic" transform="translate(0,-2)"/><path d="M0,6 V-6" class="ic"/><circle cy="-13" r="8" class="icf"/><text y="-10" class="it s">' + a + '</text>';
    else if (k === 'vsm') s = '<path d="M-10,-6 L-10,6 L10,-6 L10,6 Z" class="ic"/>' + (a === 'up' ? '<path d="M0,-6 V-18 M-4,-14 L0,-18 L4,-14" class="ic"/>' : '<path d="M0,6 V18 M-4,14 L0,18 L4,14" class="ic"/>');
    else if (k === 'rv') s = '<path d="M-10,16 L10,16 L0,2 Z" class="icf"/><path d="M0,2 L0,-6 M-6,-6 L6,-6 M-6,-12 L6,-12 L0,-18" class="ic"/>';
    else if (k === 'tsheet') s = '<rect x="-5" y="-18" width="10" height="36" class="icf"/><circle cy="-10" r="2" class="icd"/><circle cy="0" r="2" class="icd"/><circle cy="10" r="2" class="icd"/>';
    else if (k === 'segb') s = '<path d="M-12,-16 V8 M0,-8 V16 M12,-16 V8" class="ic" stroke-width="4"/>';
    else if (k === 'longb') s = '<path d="M-17,0 H17" class="ic" stroke-width="5"/>';
    else if (k === 'imping') s = '<path d="M0,-18 V-6" class="ic"/><path d="M-12,-2 H12" class="ic" stroke-width="5"/><path d="M-6,6 l-4,6 M6,6 l4,6" class="ic" stroke-width="1.5"/>';
    else if (k === 'passp') s = '<rect x="-14" y="-14" width="28" height="28" class="ic"/><path d="M-14,0 H14" class="ic" stroke-width="4"/>';
    else if (k === 'bellow') s = '<path d="M-16,-10 L-10,10 L-4,-10 L2,10 L8,-10 L14,10" class="ic"/>';
    else if (k === 'rigidsh') s = '<rect x="-17" y="-8" width="34" height="16" class="icf"/>';
    else if (k === 'vacsys') s = '<rect x="-17" y="-14" width="16" height="10" rx="4" class="icf"/><rect x="-14" y="2" width="10" height="12" class="icf"/><circle cx="10" cy="4" r="8" class="icd"/>';
    else if (k === 'vacd') s = '<circle r="12" class="icd"/><path d="M-18,0 H-12" class="ic"/>';
    else if (k === 'dustf') s = '<rect x="-12" y="-16" width="24" height="32" rx="4" class="icf"/><path d="M-6,-10 V10 M0,-10 V10 M6,-10 V10" class="ic" stroke-dasharray="2 2" stroke-width="1.5"/>';
    else if (k === 'hw') s = '<circle r="16" class="icf"/><text y="-1" class="it s">HW</text><text y="9" class="it s">TIC</text>';
    else if (k === 'sidev') s = '<path d="M-16,-10 L-16,10 L4,0 Z" class="icf"/><rect x="4" y="-8" width="12" height="16" class="icd"/>';
    else if (k === 'clothp') s = '<path d="M-17,2 H17" class="ic" stroke-dasharray="2 3" stroke-width="3"/><rect x="-17" y="6" width="34" height="6" class="icf"/>';
    else if (k === 'liftag') s = '<path d="M0,-18 V6 M-15,8 L15,8" class="ic" stroke-width="4"/><path d="M8,-14 L12,-18 L16,-14 M8,-4 L12,0 L16,-4" class="ic" stroke-width="1.5"/>';
    else if (k === 'sball') s = '<path d="M0,-18 V-6" class="ic"/><circle r="7" class="icf"/><circle cx="-4" cy="10" r="1.5" class="icd"/><circle cx="4" cy="11" r="1.5" class="icd"/><circle cx="-10" cy="4" r="1.5" class="icd"/><circle cx="10" cy="4" r="1.5" class="icd"/>';
    else if (k === 'reflux') s = '<path d="M0,-18 V-4 M0,-4 L-12,12 M0,-4 L12,12" class="ic"/><circle cy="-4" r="4" class="icd"/>';
    else if (k === 'cold') s = '<rect x="-17" y="-10" width="34" height="20" rx="9" class="icg"/><path d="M-6,-4 L6,4 M6,-4 L-6,4 M0,-6 V6" class="ic" stroke-width="1.5"/>';
    else if (k === 'pack2') s = '<rect x="-15" y="-15" width="30" height="30" class="icf"/><path d="M-15,-5 L-5,-15 M-15,5 L5,-15 M-15,15 L15,-15 M-5,15 L15,-5 M5,15 L15,5" class="ic" stroke-width="1.5"/>';
    else if (k === 'trays') s = '<path d="M-16,-10 H10 M-10,0 H16 M-16,10 H10" class="ic" stroke-width="3"/>';
    else if (k === 'distrib') s = '<path d="M-16,-6 H16" class="ic" stroke-width="4"/><path d="M-10,-2 v6 M-3,-2 v6 M4,-2 v6 M11,-2 v6" class="ic" stroke-width="2"/>';
    else if (k === 'openpipe') s = '<path d="M-16,-10 H4 V6" class="ic" stroke-width="4"/><path d="M4,12 v6" class="ic"/>';
    else if (k === 'grid') s = '<path d="M-16,0 H16 M-12,-6 V6 M-4,-6 V6 M4,-6 V6 M12,-6 V6" class="ic" stroke-width="2"/>';
    else if (k === 'solidp') s = '<rect x="-17" y="-4" width="34" height="8" class="icd"/>';
    else if (k === 'demist') s = '<rect x="-16" y="-8" width="32" height="16" class="icf"/><path d="M-12,4 L-8,-4 L-4,4 L0,-4 L4,4 L8,-4 L12,4" class="ic" stroke-width="1.5"/>';
    return '<g class="icon">' + s + '</g>';
  }

  /* ---------- drawing helpers ---------- */
  function L(x1, y1, x2, y2, c) { return '<path d="M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2 + '" class="' + (c || 'pipe') + '"/>'; }
  function PL(pts, c) { return '<path d="M' + pts.join(' L') + '" class="' + (c || 'pipe') + '"/>'; }
  function T(x, y, t, c) { return '<text x="' + x + '" y="' + y + '" class="' + (c || 'lab') + '">' + t + '</text>'; }

  /* ---------- the levels: two stages each ---------- */
  var LEVELS = [
    { id: 'pump', name: 'Pump circuit', stages: [
      { id: 'pump-hook', kind: 'Hook-up', title: 'Pump circuit: transfer solvent from the tank to the reactor',
        brief: 'Fit the valves and fittings round a centrifugal pump that sends toluene from a storage tank to a reactor. There is a recirculation line back to the tank.',
        draw: function () {
          return '<rect x="40" y="90" width="120" height="220" rx="16" class="eq"/><rect x="42" y="150" width="116" height="158" rx="12" class="liq"/>' + T(100, 80, 'Tank', 'lab c') +
            PL(['100,310', '100,400', '486,400'], 'pipe flow') +
            '<circle cx="520" cy="400" r="34" class="eq"/><path d="M520,366 L520,330" class="pipe flow"/><path d="M500,412 L520,378 L540,412 Z" class="eq2"/>' +
            '<rect x="560" y="383" width="90" height="34" rx="5" class="eq"/>' + T(605, 405, 'Motor', 'lab c') + T(520, 458, 'Pump', 'lab c') +
            PL(['520,330', '520,160', '800,160'], 'pipe flow') + PL(['520,320', '575,320'], 'pipe thin') +
            PL(['520,305', '230,305', '230,60', '120,60', '120,230'], 'pipe flow2') + T(236, 330, 'recirculation to tank', 'lab s') +
            '<rect x="800" y="110" width="80" height="140" rx="14" class="eq"/>' + T(840, 100, 'Reactor', 'lab c') +
            T(300, 440, 'suction', 'lab s') + T(548, 150, 'discharge', 'lab s');
        },
        reset: 3, phases: ['Prime and start', 'Pump to the reactor', 'Reactor valve closes', 'Pump stops'],
        gauges: [['Flow', 'm³/h', ['12', '18', '2.5', '0']], ['Discharge', 'bar g', ['4.4', '4.2', '5.1', '0.6']], ['NPSH margin', 'm', ['+2.4', '+1.8', '+2.6', '–']], ['Casing', '°C', ['30', '32', '38', '32']]],
        slots: [
          { id: 's_iso', x: 170, y: 400, loc: 'Tank outlet, first fitting on the suction', need: 'Let maintenance isolate the pump from a full tank.', ok: ['ball', 'gate'], ph: 0,
            good: 'Full-bore isolation: almost no pressure drop, so the pump keeps its NPSH.',
            bad: { globe: ['A globe valve on the suction throws away pressure the pump needs. NPSH available falls and the pump cavitates. Use a full-bore ball or gate valve.', 1, { 2: '–0.6', 0: '11', 1: '2.9' }],
              nrv: ['On a flooded suction a check valve only adds loss, and it still can\'t be shut for maintenance.', 1, { 2: '+0.9' }] },
            other: ['Nothing here can isolate the line. To open the pump, someone has to drain the whole tank first.', 3, {}] },
          { id: 's_str', x: 290, y: 400, loc: 'Suction line, before the pump', need: 'Catch gasket pieces, weld slag and lumps before they reach the impeller.', ok: ['ystr'], ph: 1,
            good: 'The strainer catches debris. Watch its pressure drop: a choked strainer starves the pump too.',
            bad: { ro: ['A restriction on the suction starves the pump. Pressure at the eye falls below vapour pressure and it cavitates.', 1, { 2: '–1.2', 0: '9', 1: '2.4' }] },
            other: ['Nothing stops debris. On the first run after construction, weld slag and gasket pieces score the impeller and wear rings and chip the seal faces.', 1, {}] },
          { id: 's_red', x: 420, y: 400, loc: 'Pump inlet: the line is one size bigger than the nozzle', need: 'Join the two sizes without leaving a high point.', ok: ['redtop'], ph: 1,
            good: 'Flat side on top, so no vapour or air pocket can collect at the pump inlet.',
            bad: { redcon: ['A concentric reducer leaves a high point where vapour and air collect. The pocket is drawn into the eye: noise, cavitation, loss of flow.', 1, { 2: '–0.4', 0: '13', 1: '3.1' }],
              redbot: ['Flat side down leaves the pocket on top. On a suction line the flat side goes up.', 1, { 2: '–0.4', 0: '13', 1: '3.1' }] },
            other: ['Line and nozzle are different sizes, so a reducer is needed here.', 0, {}] },
          { id: 'd_pg', x: 590, y: 320, loc: 'Tapping just after the pump', need: 'Show what head the pump is making.', ok: ['pg'], ph: 1,
            good: 'Discharge pressure tells you where the pump is on its curve.',
            other: ['With no pressure reading nobody can tell a worn pump or a shut valve from a healthy one.', 1, {}] },
          { id: 'd_nrv', x: 520, y: 250, rot: -90, loc: 'Discharge, after the pressure tapping', need: 'Stop liquid running back through the pump when it stops.', ok: ['nrv'], ph: 3,
            good: 'When the pump stops, the check valve closes and the line stays full.',
            other: ['Nothing stops reverse flow. When the pump stops, liquid runs back from the reactor line and spins the pump backwards.', 3, { 0: '–3' }] },
          { id: 'd_ctl', x: 640, y: 160, loc: 'Discharge line, for setting the flow', need: 'Throttle the flow to the duty point.', ok: ['globe'], ph: 1,
            good: 'A globe valve throttles smoothly and its seat is made for it.',
            bad: { gate: ['Gate valves aren\'t made for throttling. Half open, the wedge vibrates and the seat wears out.', 1, {}],
              ball: ['A standard ball valve throttles badly: most of the change happens near closed and the seats get cut.', 1, {}] },
            other: ['No way to set the flow. The pump runs far out on its curve: high current and little NPSH margin.', 1, { 0: '26', 1: '2.6', 2: '+0.3' }] },
          { id: 'd_iso', x: 520, y: 195, rot: -90, loc: 'Discharge, after the non-return valve', need: 'Isolate the pump discharge for maintenance.', ok: ['ball', 'gate'], ph: 3,
            good: 'The pump can be isolated on both sides for maintenance.',
            bad: { globe: ['It closes, but a globe valve adds pressure drop all the time for a job that only needs open or shut.', 1, {}] },
            other: ['The pump can\'t be isolated on the discharge side: to open it, the whole line to the reactor has to be drained.', 3, {}] },
          { id: 'r_ro', x: 380, y: 305, loc: 'Recirculation line back to the tank', need: 'Keep a minimum flow through the pump if the reactor valve closes.', ok: ['ro'], ph: 2,
            good: 'Sized for the pump\'s minimum continuous flow, it keeps the pump cool when the discharge closes.',
            bad: { ball: ['A hand valve can be left shut, or wide open wasting flow. An orifice sized for the minimum flow can\'t be got wrong.', 2, {}],
              globe: ['A hand valve can be left shut, or wide open wasting flow. An orifice sized for the minimum flow can\'t be got wrong.', 2, {}] },
            other: ['The reactor valve closes and the pump runs dead-headed. All its power goes into the few litres trapped in the casing. Within minutes the liquid is hot enough to vaporise at the seal faces, the seal runs dry and fails, and the wear rings and bearings suffer.', 2, { 0: '0', 1: '5.6', 3: '96' }] }
        ],
        parts: ['ball', 'gate', 'globe', 'nrv', 'ystr', 'redtop', 'redbot', 'redcon', 'pg', 'ro', 'rd', 'sight'] },
      { id: 'pump-in', kind: 'Inside', title: 'Inside the pump: an end-suction centrifugal pump',
        brief: 'Fit the parts into the pump. It handles a flammable solvent.',
        draw: function () {
          return '<rect x="236" y="40" width="64" height="90" class="eq"/>' + T(268, 30, 'discharge', 'lab c') + '<path d="M120,230 L40,230 M120,290 L40,290" class="pipe"/>' + T(70, 220, 'suction', 'lab s') +
            '<path d="M120,160 C120,110 300,100 330,170 L340,350 C320,400 140,400 120,340 Z" class="eq"/>' + T(150, 140, 'volute casing', 'lab s') +
            
            '<rect x="240" y="248" width="470" height="24" class="shaft"/>' +
            '<rect x="340" y="215" width="80" height="90" class="eq2"/>' + T(380, 330, 'seal chamber', 'lab c s') +
            '<rect x="440" y="200" width="170" height="120" rx="10" class="eq"/>' + T(525, 345, 'bearing housing', 'lab c s') +
            '<rect x="720" y="200" width="150" height="120" rx="12" class="eq"/>' + T(795, 265, 'Motor', 'lab c');
        },
        phases: ['Turn by hand', 'Start', 'Run for an hour'],
        gauges: [['Head', 'm', ['–', '42', '42']], ['Leakage', 'drops/min', ['0', '0', '0']], ['Vibration', 'mm/s', ['–', '1.8', '1.9']], ['Bearings', '°C', ['30', '42', '55']]],
        slots: [
          { id: 'p_imp', x: 240, y: 250, loc: 'Inside the volute casing', need: 'Throw the liquid outwards to build pressure.', ok: ['imp'], ph: 1,
            good: 'The impeller spins the liquid; the volute turns that speed into pressure.',
            bad: { lobe: ['A lobe rotor belongs in a positive displacement pump, not a volute casing.', 1, { 0: '6' }], diaph: ['A diaphragm belongs in a diaphragm pump. In a volute casing nothing moves the liquid.', 1, { 0: '0' }] },
            other: ['No impeller, no head.', 1, { 0: '0' }] },
          { id: 'p_ring', x: 150, y: 260, loc: 'Gap between the impeller eye and the casing', need: 'Keep the leak from discharge back to suction small, and be the part that wears.', ok: ['wring'], ph: 2,
            good: 'The wear ring keeps the internal leak small and is cheap to replace when the gap grows.',
            other: ['Without a wear ring the gap is wide: liquid circulates from discharge back to suction and head drops. When it wears, you replace the impeller or casing instead of a ring.', 1, { 0: '35' }] },
          { id: 'p_seal', x: 380, y: 230, loc: 'Where the shaft leaves the casing', need: 'Stop solvent leaking along the shaft.', ok: ['mseal'], ph: 2,
            good: 'Two flat faces, one turning and one fixed, held together by a spring: almost no leakage.',
            bad: { packing: ['Gland packing has to weep to stay cool. On a flammable solvent that is vapour in the pump house. Use a mechanical seal.', 2, { 1: '20' }] },
            other: ['Nothing seals the shaft. Solvent pours out along it as soon as the pump starts.', 1, { 1: '>500' }] },
          { id: 'p_brg', x: 525, y: 225, loc: 'Inside the bearing housing', need: 'Carry the shaft and the hydraulic thrust.', ok: ['brg'], ph: 2,
            good: 'The bearings hold the shaft true so the impeller and seal faces stay centred.',
            other: ['The shaft has nothing to run in. It whips, the seal faces open and the impeller rubs the casing.', 1, { 2: '14', 3: '90' }] },
          { id: 'p_cpl', x: 665, y: 260, loc: 'Between pump shaft and motor shaft', need: 'Pass the torque, and take up small misalignment.', ok: ['fcoup'], ph: 2,
            good: 'A flexible coupling takes up the small misalignment that every installation has.',
            bad: { rcoup: ['A rigid coupling turns every tenth of a millimetre of misalignment into load on the bearings and the seal.', 2, { 2: '7.5', 3: '78' }] },
            other: ['The motor isn\'t connected to the pump.', 1, { 0: '0' }] }
        ],
        parts: ['imp', 'wring', 'mseal', 'packing', 'brg', 'fcoup', 'rcoup', 'diaph', 'lobe'] }
    ] },
    { id: 'reactor', name: 'Jacketed reactor', stages: [
      { id: 'reactor-hook', kind: 'Hook-up', title: 'Reactor: dosing an exothermic reaction in toluene',
        brief: 'A reagent is dosed into a jacketed reactor with toluene. The reaction gives off heat. The jacket is heated with steam, then switched to cooling water for the dosing. Fit what keeps it safe and working.',
        draw: function () {
          return '<path d="M320,200 Q320,160 360,160 L500,160 Q540,160 540,200 L540,390 Q540,430 430,430 Q320,430 320,390 Z" class="eq"/>' +
            '<path d="M306,230 L306,392 Q306,446 430,446 Q554,446 554,392 L554,230" class="jacket"/>' +
            '<path d="M322,280 L538,280 L538,390 Q538,428 430,428 Q322,428 322,390 Z" class="liq"/>' + T(430, 470, 'Reactor (jacket outside)', 'lab c') +
            PL(['480,160', '480,80', '616,80'], 'pipe flow2') + '<rect x="690" y="120" width="60" height="70" rx="10" class="eq"/>' + PL(['664,80', '720,80', '720,120'], 'pipe flow2') + T(720, 210, 'receiver', 'lab c s') +
            PL(['750,140', '800,140'], 'pipe') + T(806, 144, 'vent', 'lab s') +
            PL(['390,160', '390,110', '160,110'], 'pipe') + T(110, 104, 'gas supply', 'lab s') +
            PL(['430,160', '430,40', '800,40'], 'pipe') + T(810, 44, 'to catch tank', 'lab s') +
            '<rect x="60" y="190" width="80" height="90" rx="10" class="eq"/><rect x="62" y="220" width="76" height="58" rx="8" class="liq"/>' + T(100, 180, 'dosing tank', 'lab c s') + '<circle cx="100" cy="320" r="12" class="eq2"/>' + T(100, 350, 'dosing pump', 'lab c s') +
            PL(['100,280', '100,320', '250,320', '250,140', '360,140', '360,160'], 'pipe flow2') +
            PL(['272,240', '306,240'], 'pipe') + '<path d="M272,234 L272,246" class="pipe"/>' + T(292, 264, 'steam / CW', 'lab c s') +
            PL(['520,440', '520,480', '700,480'], 'pipe') + T(706, 484, 'condensate / CW return', 'lab s') +
            PL(['470,160', '470,200'], 'pipe thin');
        },
        phases: ['Inert with nitrogen', 'Heat up to 60 °C', 'Dose reagent over 2 h', 'Cooling water fails'],
        gauges: [['O₂ in headspace', '%', ['2', '2', '2', '2']], ['Batch', '°C', ['25', '60', '62', '64']], ['Pressure', 'bar g', ['0.1', '0.2', '0.2', '0.3']], ['Solvent lost', 'kg/h', ['0', '0.1', '0.1', '0.2']]],
        slots: [
          { id: 'r_vent', x: 640, y: 80, loc: 'Vent line from the top of the reactor', need: 'Turn solvent vapour back into liquid so only gas leaves.', ok: ['cond'], ph: 1,
            good: 'Vapour condenses and runs to the receiver; only nitrogen leaves through the vent.',
            other: ['Solvent vapour goes straight out of the vent: solvent lost, and a flammable cloud where the vent discharges.', 1, { 3: '3' }] },
          { id: 'r_n2', x: 220, y: 110, loc: 'Gas supply to the headspace', need: 'Keep oxygen out of the vapour space.', ok: ['n2'], ph: 0,
            good: 'A small nitrogen pad keeps the headspace below the oxygen limit, and the regulator stops it overpressuring the reactor.',
            bad: { air: ['Air brings 21 % oxygen into a headspace full of toluene vapour: a flammable mixture right where static or a hot surface can light it.', 0, { 0: '21' }] },
            other: ['Nothing keeps air out. As the batch cools it breathes air in through the vent.', 0, { 0: '21' }] },
          { id: 'r_rel', x: 430, y: 95, loc: 'Nozzle on top, piped to a catch tank', need: 'Last protection if pressure runs away.', ok: ['rd'], ph: 3,
            good: 'The disc keeps process vapour off the valve, and the valve reseats once pressure drops. A gauge between them shows a leaking disc.',
            bad: { ball: ['An ordinary valve isn\'t protection, and if it is ever shut there is nothing to relieve the reactor.', 3, {}], pg: ['A gauge shows the pressure rising; it does nothing about it.', 3, {}] },
            other: ['No relief. Here the trip stopped the feed in time. If the trip or the cooling had failed with reagent built up, nothing would stop the pressure climbing until a gasket or the vessel gave way.', 3, {}] },
          { id: 'r_fc', x: 170, y: 320, loc: 'Dosing line, near the dosing tank', need: 'Dose at a set rate.', ok: ['fcv'], ph: 2,
            good: 'Dosing at a rate the cooling can remove, and the meter shows how much has gone in.',
            other: ['A hand valve gives an unknown rate. Dose too fast and reagent builds up faster than it reacts; the heat comes later, all at once.', 2, { 1: '78' }] },
          { id: 'r_xv', x: 250, y: 200, rot: -90, loc: 'Dosing line, before the reactor', need: 'Stop the feed automatically when something goes wrong.', ok: ['xv'], ph: 3,
            good: 'High temperature or agitator stop closes it, so feed stops while there is still cooling margin.',
            other: ['When cooling fails, dosing carries on until someone notices. Feed should stop on high temperature or agitator stop.', 3, { 1: '95', 2: '0.6' }] },
          { id: 'r_dip', x: 360, y: 215, loc: 'Where the dosing line enters the reactor', need: 'Bring the reagent into the batch without splashing.', ok: ['dip'], ph: 2,
            good: 'Liquid enters below the surface: no splashing, less static and better mixing. A small hole near the top stops back-siphoning.',
            bad: { nozzle: ['Liquid falling through the vapour space splashes and charges up: a static spark source in a flammable headspace.', 2, {}] },
            other: ['Liquid falling through the vapour space splashes and charges up: a static spark source in a flammable headspace.', 2, {}] },
          { id: 'r_tt', x: 470, y: 300, loc: 'Temperature measurement through a top nozzle', need: 'Measure the batch, not the vapour.', ok: ['twl'], ph: 2,
            good: 'The thermowell reaches into the liquid, so control and the trip see the real batch temperature.',
            bad: { tws: ['A short well reads the vapour. The batch can be well above the reading before the trip sees it.', 2, {}] },
            other: ['No batch temperature: nothing to control the jacket and nothing to trip the dosing.', 2, {}] },
          { id: 'r_trap', x: 610, y: 480, loc: 'Jacket outlet at the bottom', need: 'Let condensate out, keep steam in.', ok: ['trap'], ph: 1,
            good: 'The trap lets condensate out and holds steam in the jacket until it has given up its heat.',
            bad: { ball: ['An open valve lets steam blow straight through the jacket: slow heating and a lot of steam wasted.', 1, { 1: '41' }] },
            other: ['Condensate can\'t leave. It floods the jacket and heating almost stops.', 1, { 1: '34' }] }
        ],
        parts: ['cond', 'n2', 'air', 'rd', 'ball', 'pg', 'fcv', 'xv', 'dip', 'nozzle', 'twl', 'tws', 'trap'] },
      { id: 'reactor-in', kind: 'Inside', title: 'Inside the reactor: agitation and outlet',
        brief: 'Fit out the inside of the same reactor: a thin liquid batch under nitrogen.',
        draw: function () {
          return '<path d="M300,170 Q300,130 340,130 L560,130 Q600,130 600,170 L600,400 Q600,450 450,450 Q300,450 300,400 Z" class="eq"/>' +
            '<path d="M302,230 L598,230 L598,400 Q598,448 450,448 Q302,448 302,400 Z" class="liq"/>' +
            '<rect x="500" y="118" width="60" height="14" rx="3" class="eq2"/>' + T(600, 128, 'manhole', 'lab c s') + '<rect x="440" y="20" width="20" height="40" class="eq2"/><rect x="438" y="110" width="24" height="22" class="eq2"/><rect x="446" y="132" width="8" height="250" class="shaft"/>' +
            T(620, 300, 'thin liquid', 'lab s') + T(620, 318, 'under nitrogen', 'lab s') + PL(['450,450', '450,500'], 'pipe');
        },
        phases: ['Charge and start the agitator', 'Run the reaction', 'Discharge'],
        gauges: [['Shaft speed', 'rpm', ['90', '90', '90']], ['Mixing time', 's', ['20', '20', '–']], ['Seal leak', '', ['none', 'none', 'none']], ['Off-spec first drum', 'kg', ['–', '–', '0']]],
        slots: [
          { id: 'i_drive', x: 450, y: 70, loc: 'On top of the agitator shaft', need: 'Turn the impeller at the right speed with enough torque.', ok: ['gbox'], ph: 0,
            good: 'The gearbox brings the 1440 rpm motor speed down to the 60 to 150 rpm typical for a pitched-blade turbine in a plant reactor, with the torque to match.',
            bad: { direct: ['At 1440 rpm the impeller throws the batch round the walls, pulls a deep vortex and overloads the motor.', 0, { 0: '1440' }] },
            other: ['Nothing drives the agitator.', 0, { 0: '0' }] },
          { id: 'i_seal', x: 400, y: 115, loc: 'Where the shaft enters the reactor', need: 'Keep solvent vapour and nitrogen in.', ok: ['dseal'], ph: 1,
            good: 'Barrier fluid at a higher pressure than the reactor: if a face wears, barrier leaks in, not solvent out.',
            bad: { packing: ['Packing always weeps. Under a nitrogen pad that is solvent vapour into the room.', 1, { 2: 'vapour' }], mseal: ['A single seal on a top-entry agitator runs in vapour with nothing to lubricate it, and when the faces wear, solvent vapour leaks straight out. Use a double seal with barrier fluid.', 1, { 2: 'vapour' }] },
            other: ['Nothing seals the shaft: solvent vapour leaks out round it.', 1, { 2: 'vapour' }] },
          { id: 'i_imp', x: 450, y: 378, loc: 'Bottom of the shaft', need: 'Move the thin liquid from bottom to top for mixing and heat transfer.', ok: ['pbt'], ph: 1,
            good: 'Pitched blades push liquid down and up the walls: good top-to-bottom mixing and heat transfer for thin liquids.',
            bad: { anchor: ['An anchor sweeps the wall slowly. It is for thick, viscous batches; in a thin liquid it just swirls, with little top-to-bottom mixing.', 1, { 1: '120' }] },
            other: ['No impeller: a dosed reagent sits where it lands.', 1, { 1: '>600' }] },
          { id: 'i_baf', x: 570, y: 320, loc: 'Against the vessel wall', need: 'Turn swirl into top-to-bottom flow.', ok: ['baffle'], ph: 1,
            good: 'The baffle breaks the swirl, so the impeller moves liquid up and down instead of round.',
            other: ['With no baffle the batch swirls as one mass: a vortex draws in gas and mixing is poor.', 1, { 1: '90' }] },
          { id: 'i_bov', x: 450, y: 470, loc: 'Bottom outlet', need: 'Empty the vessel with no dead pocket.', ok: ['fbv'], ph: 2,
            good: 'The valve disc sits flush with the vessel bottom, so there is no pocket of unmixed liquid.',
            bad: { ball: ['A ball valve on a nozzle leaves a pocket below the vessel that never mixes. Samples and the first drum come out off-spec.', 2, { 3: '15' }] },
            other: ['There is no way to empty the reactor.', 2, {}] },
          { id: 'i_glass', x: 530, y: 125, loc: 'In the manhole cover', need: 'Let the operator see inside without opening up.', ok: ['light'], ph: 1,
            good: 'Operators can see foaming, the level and the vortex without opening the manhole.',
            other: ['Operators open the manhole to look: solvent vapour out, air in.', 1, {}] }
        ],
        parts: ['gbox', 'direct', 'dseal', 'mseal', 'packing', 'pbt', 'anchor', 'baffle', 'fbv', 'ball', 'light'] }
    ] },
    { id: 'centrifuge', name: 'Basket centrifuge', stages: [
      { id: 'cfg-hook', kind: 'Hook-up', title: 'Centrifuge: separating crystals from methanol',
        brief: 'A vertical basket centrifuge spins crystals out of methanol slurry, then washes the cake. Fit what keeps it safe.',
        draw: function () {
          return '<path d="M360,230 L600,230 L610,420 L350,420 Z" class="eq"/><rect x="380" y="206" width="200" height="24" rx="6" class="eq2"/>' + T(480, 222, 'lid', 'lab c s') +
            '<path d="M390,250 L390,400 L570,400 L570,250" class="eq3"/>' + T(480, 445, 'Centrifuge', 'lab c') +
            PL(['380,260', '160,260'], 'pipe flow2') + T(100, 254, 'gas in', 'lab s') +
            PL(['520,236', '520,130', '700,130'], 'pipe') + T(710, 124, 'wash', 'lab s') +
            PL(['420,206', '420,120', '200,120'], 'pipe') + T(120, 114, 'vent', 'lab s') +
            PL(['560,420', '560,480', '760,480'], 'pipe flow2') + '<rect x="760" y="440" width="90" height="70" rx="10" class="eq"/>' + T(805, 432, 'filtrate tank', 'lab c s') +
            PL(['600,240', '660,240'], 'pipe thin') + PL(['606,380', '660,380'], 'pipe thin') + PL(['380,420', '380,460'], 'pipe thin');
        },
        reset: 3, phases: ['Purge with nitrogen', 'Load slurry', 'Spin and wash', 'Spin dry and unload'],
        gauges: [['O₂ in casing', '%', ['3', '3', '3', '3']], ['Basket', 'rpm', ['0', '400', '700', '0']], ['Vibration', 'mm/s', ['0', '2', '3', '0']], ['Vapour to area', '', ['none', 'none', 'none', 'none']]],
        slots: [
          { id: 'c_n2', x: 240, y: 260, loc: 'Gas into the casing', need: 'Sweep the air out before solvent goes in, and keep it out.', ok: ['n2p'], ph: 0,
            good: 'Nitrogen sweeps the air out before the slurry goes in and keeps it out while the basket spins.',
            bad: { air: ['Air into a casing full of methanol vapour, with a fast basket and charged cake: this is how centrifuge fires start.', 0, { 0: '21' }] },
            other: ['Nothing purges the casing: it stays full of air.', 0, { 0: '21' }] },
          { id: 'c_o2', x: 690, y: 240, loc: 'Instrument on the casing', need: 'Prove the purge worked before loading.', ok: ['o2a'], ph: 1,
            good: 'Loading and spinning stay blocked until oxygen is below the set limit.',
            bad: { pg: ['A pressure gauge can\'t tell air from nitrogen. You are guessing that the purge worked.', 1, {}] },
            other: ['No oxygen check. You are guessing that the purge worked.', 1, {}] },
          { id: 'c_earth', x: 380, y: 470, loc: 'Machine frame to the earth grid', need: 'Give charge from the spinning wet cake a path to ground.', ok: ['earth'], ph: 2,
            good: 'Basket, casing and feed lines are bonded and earthed, so charge drains away instead of sparking.',
            other: ['The spinning cake charges the basket. With no path to earth, a spark can jump inside the casing.', 2, {}] },
          { id: 'c_vs', x: 690, y: 380, loc: 'Instrument on the frame', need: 'Catch an out-of-balance basket.', ok: ['vs'], ph: 2,
            good: 'An uneven load trips the motor before the basket shakes the machine apart.',
            other: ['Cake builds up on one side; the basket wobbles harder as it speeds up and nothing stops it.', 2, { 2: '18' }] },
          { id: 'c_lid', x: 430, y: 180, loc: 'On the lid', need: 'Nobody opens the lid while the basket turns.', ok: ['lid'], ph: 3,
            good: 'The lid stays locked while the basket turns, and the basket can\'t start with the lid open.',
            other: ['The lid can be opened on a turning basket: an operator reaches in, or air rushes in.', 3, {}] },
          { id: 'c_loop', x: 650, y: 480, loc: 'Filtrate line to the tank', need: 'Let liquid out but not gas.', ok: ['loop'], ph: 2,
            good: 'Liquid in the loop blocks gas: nitrogen stays in the casing, and air and vapour from the tank stay out.',
            bad: { drop: ['Nitrogen escapes down the filtrate line and air comes back the same way: oxygen climbs during the spin until the analyser trips the machine.', 2, { 0: '11' }] },
            other: ['Nitrogen escapes down the filtrate line and air comes back the same way: oxygen climbs during the spin until the analyser trips the machine.', 2, { 0: '11' }] },
          { id: 'c_vent', x: 300, y: 120, loc: 'Casing vent', need: 'Send displaced gas and vapour somewhere safe.', ok: ['scrub'], ph: 1,
            good: 'Displaced nitrogen and methanol vapour go to a scrubber, not into the building.',
            bad: { room: ['Every load pushes methanol-laden nitrogen into the building.', 1, { 3: 'yes' }] },
            other: ['Every load pushes methanol-laden nitrogen out wherever it can.', 1, { 3: 'yes' }] },
          { id: 'c_wash', x: 520, y: 260, loc: 'Wash line into the basket', need: 'Spread wash solvent evenly over the cake.', ok: ['spray'], ph: 2,
            good: 'The spray pipe spreads wash evenly over the whole cake while the basket turns at wash speed.',
            bad: { hose: ['An open hose pours wash onto one spot: uneven cake, poor washing and an out-of-balance basket.', 2, { 2: '9' }] },
            other: ['No wash: mother liquor and its impurities stay in the cake.', 2, {}] }
        ],
        parts: ['n2p', 'air', 'o2a', 'pg', 'earth', 'vs', 'lid', 'loop', 'drop', 'scrub', 'room', 'spray', 'hose'] },
      { id: 'cfg-in', kind: 'Inside', title: 'Inside the centrifuge',
        brief: 'Fit out a three-column vertical basket centrifuge.',
        draw: function () {
          return '<path d="M300,150 L640,150 L650,400 L290,400 Z" class="eq"/>' + '<path d="M370,180 L370,360 L570,360 L570,180" class="eq3"/>' +
            '<rect x="460" y="360" width="20" height="80" class="shaft"/>' + '<path d="M480,415 L720,415" class="pipe thin"/>' +
            '<rect x="250" y="440" width="440" height="20" rx="4" class="eq2"/>' + '<path d="M270,460 V500 M470,460 V500 M670,460 V500" class="pipe"/>' + T(470, 515, 'frame on three columns', 'lab c s') +
            '<rect x="720" y="380" width="110" height="70" rx="10" class="eq"/>' + T(775, 470, 'drive', 'lab c s') + T(470, 140, 'casing', 'lab c s') + T(470, 200, 'basket', 'lab c s');
        },
        reset: 2, phases: ['Load at low speed', 'Full spin', 'Stop and unload'],
        gauges: [['Basket', 'rpm', ['400', '1000', '0']], ['Filtrate', '', ['clear', 'clear', '–']], ['Vibration', 'mm/s', ['2', '3', '0']], ['Stop time', 's', ['–', '–', '90']]],
        slots: [
          { id: 'b_bas', x: 570, y: 270, loc: 'Inside the casing, on the spindle', need: 'Hold the cake and let the liquid out.', ok: ['perf'], ph: 1,
            good: 'Holes in the basket wall let filtrate out through the cloth while the cake stays inside.',
            bad: { solid: ['A solid bowl only settles solids; the liquid has nowhere to go but over the top. That is a different machine.', 1, { 1: 'none' }] },
            other: ['Nothing holds the cake.', 1, {}] },
          { id: 'b_cloth', x: 370, y: 270, loc: 'Lining the basket wall', need: 'Hold back the fine crystals.', ok: ['cloth'], ph: 1,
            good: 'The cloth holds the fine crystals; the basket only supports it.',
            other: ['Crystals pass through the basket holes into the mother liquor: yield goes down the drain.', 1, { 1: 'cloudy' }] },
          { id: 'b_drive', x: 775, y: 340, loc: 'Next to the frame', need: 'Run the basket at load, wash, spin and unload speeds.', ok: ['belt'], ph: 0,
            good: 'Motor and V-belt with an inverter give the speed steps: load, wash, full spin and unload.',
            bad: { direct: ['A fixed-speed motor on the spindle spins the basket above its rated speed and can\'t give slow loading or unloading speeds. Slurry goes in unevenly and the basket runs out of balance.', 0, { 0: '1440' }] },
            other: ['Nothing turns the basket.', 0, { 0: '0' }] },
          { id: 'b_brake', x: 470, y: 395, loc: 'On the spindle, below the basket', need: 'Stop the basket in a controlled time.', ok: ['brake'], ph: 2,
            good: 'The brake stops the basket in a set time before unloading.',
            other: ['The basket takes minutes to coast down, and people get impatient and open early.', 2, { 3: '600' }] },
          { id: 'b_susp', x: 270, y: 450, loc: 'Under the frame, on the three columns', need: 'Let the basket find its own centre.', ok: ['pend'], ph: 1,
            good: 'Pendulum mounts on three columns let the basket find its own centre, so an uneven load doesn\'t shake the floor.',
            bad: { bolt: ['Bolted rigid to the floor, every imbalance goes into the bearings and the building.', 1, { 2: '11' }] },
            other: ['The frame stands loose: the first uneven load walks it across the floor.', 1, { 2: '20' }] }
        ],
        parts: ['perf', 'solid', 'cloth', 'belt', 'direct', 'brake', 'pend', 'bolt', 'brg'] }
    ] },
    { id: 'hx', name: 'Heat exchanger', stages: [
      { id: 'hx-hook', kind: 'Hook-up', title: 'Heat exchanger: cooling hot toluene with cooling water',
        brief: 'Toluene at 110 °C runs through the shell and must leave at 45 °C ±2 °C, which the next step needs. Cooling water from the tower runs through the tubes in two passes. Fit what goes round it.',
        draw: function () {
          return '<rect x="260" y="200" width="400" height="100" rx="40" class="eq"/><rect x="215" y="195" width="50" height="110" rx="8" class="eq2"/>' + T(460, 255, 'shell (toluene)', 'lab c s') + T(205, 330, 'channel', 'lab c s') +
            PL(['40,420', '240,420', '240,305'], 'pipe flow') + T(40, 466, 'cooling water supply', 'lab s') +
            PL(['240,195', '240,80', '40,80'], 'pipe flow') + T(40, 116, 'cooling water return', 'lab s') +
            PL(['240,140', '300,140'], 'pipe thin') + PL(['300,140', '330,140'], 'pipe thin') + T(340, 144, 'to drain', 'lab s') +
            PL(['240,360', '170,360', '170,284'], 'pipe thin') + PL(['240,170', '170,170', '170,236'], 'pipe thin') +
            PL(['860,100', '600,100', '600,200'], 'pipe flow2') + T(700, 90, 'toluene in, 110 °C', 'lab s') +
            PL(['300,300', '300,460', '860,460'], 'pipe flow2') + T(700, 450, 'to storage, 45 °C', 'lab s') +
            PL(['450,200', '450,170'], 'pipe thin') + PL(['450,300', '450,330'], 'pipe thin');
        },
        reset: 3, phases: ['Fill and vent', 'Start the flows', 'Run for three months', 'Isolate for cleaning'],
        gauges: [['Toluene out', '°C', ['–', '45', '45', '–']], ['Water out', '°C', ['–', '38', '38', '–']], ['Water ΔP', 'bar', ['–', '0.6', '0.7', '–']], ['Duty', 'kcal/h', ['–', '1.0 lakh', '1.0 lakh', '0']]],
        slots: [
          { id: 'h_iso', x: 100, y: 420, loc: 'Cooling water supply, first valve', need: 'Isolate the water side for cleaning.', ok: ['ball', 'gate'], ph: 3,
            good: 'With this valve and the one on the return, the water side can be isolated from the header for cleaning.',
            bad: { globe: ['It closes, but a globe valve adds pressure drop on the water all the time for a job that only needs open or shut.', 3, {}] },
            other: ['The water side can\'t be isolated from the header. Cleaning the tubes means stopping water to everything else on that header.', 3, {}] },
          { id: 'h_str', x: 170, y: 420, loc: 'Cooling water supply, before the exchanger', need: 'Stop tower debris reaching the tube inlets.', ok: ['ystr'], ph: 2,
            good: 'Scale, algae and bits of fill from the cooling tower stop at the strainer instead of the tube inlets.',
            other: ['Debris from the cooling tower lodges in the tube inlets. Tubes block one by one, water velocity drops and the toluene leaves hotter.', 2, { 0: '58', 1: '44', 2: '1.3' }] },
          { id: 'h_tcv', x: 150, y: 80, loc: 'Cooling water return', need: 'Hold the toluene outlet temperature as load and water temperature change.', ok: ['tcv'], ph: 2,
            good: 'The valve on the return throttles the water to hold the toluene outlet temperature, and keeps the tubes full of water.',
            bad: { globe: ['A hand valve set once doesn\'t follow changes in load or water temperature. The outlet temperature drifts with the weather.', 2, { 0: '52' }],
              ball: ['A valve left wide open follows nothing: in winter the toluene leaves well below the 45 °C the next step needs, and the tower pumps more water than the duty needs.', 2, { 0: '33' }] },
            other: ['Nothing sets the water flow. The outlet temperature follows the season and the load.', 2, { 0: '52' }] },
          { id: 'h_trv', x: 300, y: 140, loc: 'Branch off the water side', need: 'Protect the water side if it is blocked in while hot toluene still flows.', ok: ['trv'], ph: 3,
            good: 'If both water valves are shut while the shell is hot, the small relief valve lets the trapped water expand safely.',
            bad: { rd: ['A rupture disc and safety valve is an expensive answer to a few millilitres of expansion, and the disc has to be replaced every time it bursts. A small thermal relief valve is the normal choice.', 3, {}] },
            other: ['Both water valves are shut for cleaning while hot toluene still flows. The trapped water heats and expands; with nowhere to go, it can split the channel gasket or a tube.', 3, {}] },
          { id: 'h_dpi', x: 170, y: 260, loc: 'Across the water inlet and outlet', need: 'Give early warning of fouling.', ok: ['dpi'], ph: 2,
            good: 'A rising pressure drop at the same water flow shows tubes fouling or blocking before the cooler runs out of capacity.',
            bad: { pg: ['One pressure gauge can\'t show the drop across the exchanger. You need the difference between inlet and outlet.', 2, {}] },
            other: ['Fouling builds unseen until the toluene outlet is too hot.', 2, {}] },
          { id: 'h_vent', x: 450, y: 160, loc: 'Top of the shell', need: 'Let trapped gas out of the shell.', ok: ['ventv'], ph: 0,
            good: 'Gas at the top of the shell is vented to a closed system when it is filled, so all the tubes are wetted.',
            other: ['Gas trapped at the top of the shell blankets the upper tubes: less area works and the toluene leaves hotter than design.', 0, { 0: '51' }] },
          { id: 'h_drain', x: 450, y: 340, loc: 'Bottom of the shell', need: 'Empty the shell before it is opened.', ok: ['drainv'], ph: 3,
            good: 'The shell is drained to a closed system before any shell flange is broken or the shell is hydrotested.',
            other: ['The shell can\'t be drained. Toluene comes out the first time a shell flange or nozzle is broken.', 3, {}] },
          { id: 'h_tt', x: 560, y: 460, loc: 'Toluene outlet line', need: 'Measure what the control valve has to hold.', ok: ['tt'], ph: 1,
            good: 'The transmitter on the outlet closes the loop with the control valve.',
            bad: { pg: ['A pressure gauge tells the control valve nothing about temperature.', 1, {}] },
            other: ['The control valve has nothing to control on.', 1, { 0: '52' }] }
        ],
        parts: ['ball', 'gate', 'globe', 'ystr', 'tcv', 'trv', 'rd', 'dpi', 'pg', 'ventv', 'drainv', 'tt', 'nrv'] },
      { id: 'hx-in', kind: 'Inside', title: 'Inside the exchanger: fixed tube sheet, two tube passes',
        brief: 'Fit out the inside of the same exchanger. The shell runs about 35 °C hotter than the tubes, and the tube-joint stress check says a plain shell can\'t take that.',
        draw: function () {
          var tubes = ''; for (var y = 205; y <= 315; y += 22) tubes += '<path d="M190,' + y + ' H700" class="tube"/>';
          return '<rect x="100" y="170" width="90" height="180" rx="10" class="eq2"/><rect x="190" y="170" width="510" height="180" class="eq"/>' + tubes +
            '<rect x="700" y="170" width="70" height="180" rx="10" class="eq2"/>' + T(145, 380, 'channel', 'lab c s') + T(735, 380, 'rear head', 'lab c s') +
            PL(['130,350', '130,420'], 'pipe') + PL(['130,170', '130,100'], 'pipe') + T(130, 90, 'water out', 'lab c s') + T(130, 440, 'water in', 'lab c s') +
            '<rect x="600" y="130" width="40" height="40" class="eq2"/>' + T(620, 120, 'toluene in', 'lab c s') + '<rect x="240" y="350" width="40" height="40" class="eq2"/>' + T(260, 410, 'toluene out', 'lab c s');
        },
        phases: ['Pressure test', 'Start up', 'Run for a year'],
        gauges: [['Toluene out', '°C', ['–', '45', '45']], ['Tube leaks', '', ['none', 'none', 'none']], ['Tube vibration', '', ['–', 'low', 'low']], ['Water velocity', 'm/s', ['–', '1.6', '1.6']]],
        slots: [
          { id: 'x_ts', x: 190, y: 185, loc: 'Where the tubes end, between channel and shell', need: 'Hold the tube ends and separate water from toluene.', ok: ['tsheet'], ph: 0,
            good: 'The tubes are expanded or welded into the tube sheets at each end, which keep the water and toluene apart.',
            other: ['Nothing holds the tube ends or separates the two fluids.', 0, { 1: 'yes' }] },
          { id: 'x_pp', x: 145, y: 260, loc: 'Inside the channel', need: 'Send the water through half the tubes and back through the other half.', ok: ['passp'], ph: 1,
            good: 'The partition makes two passes, so water velocity is high enough to keep the tubes clean.',
            other: ['Without the partition, water short-cuts from the inlet to the outlet nozzle through the channel, and most tubes get little flow.', 1, { 0: '62', 3: '0.4' }] },
          { id: 'x_sb', x: 450, y: 260, loc: 'Across the shell, along the tube bundle', need: 'Make the toluene cross the tubes, and support the tubes.', ok: ['segbaff'], ph: 1,
            good: 'Segmental baffles make the toluene flow across the tubes and hold the tubes so they don\'t vibrate.',
            bad: { baffle: ['One plate supports the tubes at one point only. The toluene crosses the bundle once, then runs straight along the rest of the shell.', 1, { 0: '58', 2: 'high' }],
              longbaff: ['A longitudinal baffle splits the shell into two passes. It doesn\'t make the liquid cross the tubes or support them along their length.', 2, { 0: '55', 2: 'high' }] },
            other: ['Toluene runs straight along the shell at low velocity. Heat transfer is poor, and unsupported tubes vibrate and wear at the tube sheet.', 1, { 0: '60', 2: 'high' }] },
          { id: 'x_imp', x: 620, y: 195, loc: 'Under the shell inlet nozzle', need: 'The inlet nozzle is small and the toluene enters fast. Stop the jet hitting the first tubes.', ok: ['imping'], ph: 2,
            good: 'The plate takes the force of the inlet jet, so the top row of tubes doesn\'t erode. TEMA asks for one when ρv² at the nozzle is above about 2,230 kg/m·s² on a clean liquid, and always on vapour or two-phase inlets.',
            other: ['The inlet stream hits the top row of tubes directly. Over months they thin and the first leak puts water into the toluene.', 2, { 1: 'yes' }] },
          { id: 'x_exp', x: 450, y: 170, loc: 'On the shell, mid-length', need: 'Let the shell and the tubes grow by different amounts.', ok: ['bellow'], ph: 2,
            good: 'The bellows let the hot shell grow more than the cooler tubes without straining the tube joints.',
            bad: { rigidsh: ['The hot shell grows more than the cooler tubes. With both fixed to the tube sheets, the tube-to-tube-sheet joints are pulled and start to leak.', 2, { 1: 'yes' }] },
            other: ['The hot shell grows more than the cooler tubes. With both fixed to the tube sheets, the tube-to-tube-sheet joints are pulled and start to leak.', 2, { 1: 'yes' }] }
        ],
        parts: ['tsheet', 'passp', 'segbaff', 'longbaff', 'imping', 'bellow', 'rigidsh', 'baffle', 'solidp'] }
    ] },
    { id: 'anfd', name: 'Filter-dryer', stages: [
      { id: 'anfd-hook', kind: 'Hook-up', title: 'Filter-dryer: filter, wash and dry a product wet with methanol',
        brief: 'An agitated Nutsche filter-dryer takes crystal slurry in methanol, filters it under nitrogen pressure, washes the cake and dries it under vacuum with a heated jacket. Fit what goes round it.',
        draw: function () {
          return '<path d="M300,160 L600,160 L600,350 Q600,380 570,380 L330,380 Q300,380 300,350 Z" class="eq"/><path d="M302,345 L598,345" class="eq3"/>' +
            '<path d="M290,200 L290,360 M610,200 L610,360" class="jacket"/>' + '<rect x="455" y="100" width="50" height="60" class="eq2"/><rect x="476" y="160" width="8" height="170" class="shaft"/>' +
            T(360, 410, 'filter-dryer', 'lab c') + T(450, 370, 'filter cloth', 'lab c s') +
            PL(['340,160', '340,100', '150,100'], 'pipe') + T(60, 96, 'gas supply', 'lab s') +
            PL(['380,160', '380,40', '120,40'], 'pipe') + T(40, 36, 'to catch tank', 'lab s') +
            PL(['560,160', '560,100', '860,100'], 'pipe flow2') + T(840, 90, 'vacuum', 'lab s') +
            PL(['160,250', '290,250'], 'pipe') + T(150, 236, 'jacket', 'lab s') +
            PL(['450,380', '450,450', '760,450'], 'pipe flow2') + '<rect x="760" y="420" width="90" height="70" rx="10" class="eq"/>' + T(805, 412, 'filtrate receiver', 'lab c s') +
            PL(['600,320', '650,320'], 'pipe');
        },
        reset: 2, phases: ['Charge slurry', 'Filter under nitrogen', 'Wash and dry under vacuum', 'Discharge'],
        gauges: [['Pressure', 'bar g', ['0.1', '1.5', '–0.9', '0.1']], ['Filtrate', '', ['–', 'clear', 'clear', '–']], ['Cake', '°C', ['25', '25', '50', '40']], ['Loss on drying', '%', ['–', '30', '0.3', '0.3']]],
        slots: [
          { id: 'f_n2', x: 230, y: 100, loc: 'Gas supply to the top', need: 'Push the filtrate through the cake without bringing in oxygen.', ok: ['n2'], ph: 1,
            good: 'Nitrogen at 1.5 bar g pushes the methanol through the cake and keeps the headspace inert.',
            bad: { air: ['Compressed air in a vessel full of methanol vapour makes a flammable mixture, with a turning agitator and charged cake inside.', 1, {}] },
            other: ['Nothing pushes the filtrate through. Filtration by gravity alone through a fine cake can take days.', 1, { 0: '0.1' }] },
          { id: 'f_rd', x: 380, y: 85, loc: 'Nozzle on top, to a catch tank', need: 'Protect the vessel if the nitrogen regulator fails.', ok: ['rd'], ph: 1,
            good: 'If the regulator fails open, the relief opens before the vessel goes above its design pressure.',
            bad: { ball: ['An ordinary valve isn\'t protection, and if it is ever shut there is nothing to relieve the vessel.', 1, {}] },
            other: ['If the nitrogen regulator fails open, the full header pressure reaches a vessel rated for much less.', 1, {}] },
          { id: 'f_dust', x: 640, y: 100, loc: 'Vapour line, first item', need: 'Keep dry powder out of the vacuum system.', ok: ['dustf'], ph: 2,
            good: 'As the cake dries, fine powder lifted by the vapour is caught and blown back into the dryer.',
            other: ['Fine dry powder goes with the vapour into the condenser and pump: product lost and the condenser fouled.', 2, {}] },
          { id: 'f_vac', x: 760, y: 100, loc: 'Vapour line, towards vacuum', need: 'Pull vacuum and recover the methanol.', ok: ['vacsys'], ph: 2,
            good: 'Methanol vapour condenses and collects before the vacuum pump, so it is recovered and the pump stays dry.',
            bad: { vacdirect: ['All the methanol vapour goes straight into the vacuum pump: the pump is flooded, vacuum is poor and the solvent goes out of the exhaust.', 2, { 0: '–0.5', 3: '4' }] },
            other: ['No vacuum: the cake dries only as fast as hot nitrogen can carry methanol away, which takes many hours longer.', 2, { 0: '0.1', 3: '6' }] },
          { id: 'f_hw', x: 225, y: 250, loc: 'Jacket heating supply', need: 'Heat gently, at a set temperature, so the product doesn\'t degrade.', ok: ['hw'], ph: 2,
            good: 'Hot water at a controlled temperature dries the cake without overheating the product next to the wall.',
            bad: { steamraw: ['Steam at 3.5 bar g puts the jacket at about 148 °C. Product against the wall overheats, discolours or melts long before the middle of the cake is dry.', 2, { 2: '140' }] },
            other: ['The jacket isn\'t heated: drying by vacuum alone is slow, and the cake cools as the methanol evaporates.', 2, { 2: '10', 3: '8' }] },
          { id: 'f_torque', x: 480, y: 70, loc: 'On the agitator drive', need: 'Warn when the cake gets too hard for the agitator.', ok: ['torque'], ph: 2,
            good: 'As the cake dries and hardens, rising load warns the operator to lift the agitator before it stalls.',
            other: ['The cake hardens as it dries. Nothing warns of rising load until the agitator stalls or a blade bends.', 2, {}] },
          { id: 'f_sg', x: 600, y: 450, loc: 'Filtrate line to the receiver', need: 'Show when the filtrate turns cloudy.', ok: ['sight'], ph: 1,
            good: 'Cloudy filtrate in the sight glass shows a torn cloth at once.',
            other: ['Nobody sees cloudy filtrate until product turns up in the mother liquor.', 1, {}] },
          { id: 'f_side', x: 680, y: 320, loc: 'Side of the vessel, just above the cloth', need: 'Let the agitator push the dry product out.', ok: ['sidev'], ph: 3,
            good: 'The agitator turns and pushes the dry powder out through the side valve into a closed container.',
            bad: { ball: ['A plain ball valve on a side nozzle leaves a pocket of product, and powder jams the ball.', 3, {}] },
            other: ['The only way out is to open the vessel and dig the product out by hand.', 3, {}] }
        ],
        parts: ['n2', 'air', 'rd', 'ball', 'dustf', 'vacsys', 'vacdirect', 'hw', 'steamraw', 'torque', 'sight', 'sidev', 'pg'] },
      { id: 'anfd-in', kind: 'Inside', title: 'Inside the filter-dryer',
        brief: 'Fit out the inside of the same filter-dryer.',
        draw: function () {
          return '<path d="M280,150 L620,150 L620,380 Q620,410 590,410 L310,410 Q280,410 280,380 Z" class="eq"/>' +
            '<path d="M282,240 L618,240 L618,360 L282,360 Z" class="liq"/>' + '<rect x="440" y="30" width="40" height="60" class="eq2"/><rect x="455" y="90" width="10" height="230" class="shaft"/>' +
            T(450, 440, 'cake on the cloth', 'lab c');
        },
        phases: ['Filter', 'Smooth and wash the cake', 'Dry and discharge'],
        gauges: [['Filtrate', '', ['clear', 'clear', '–']], ['Cake', '', ['even', 'even', 'dry']], ['Seal leak', '', ['none', 'none', 'none']], ['Left behind', 'kg', ['–', '–', '2']]],
        slots: [
          { id: 'g_cloth', x: 450, y: 375, loc: 'Across the bottom of the vessel', need: 'Hold the crystals while the filtrate passes.', ok: ['clothplate'], ph: 0,
            good: 'The cloth holds the crystals and the plate underneath carries the weight of the cake and the pressure.',
            bad: { perf: ['A basket has no place in a filter-dryer; there is nothing to hold the crystals across the bottom.', 0, { 0: 'cloudy' }], cloth: ['A loose cloth with no support plate tears under the weight of the cake and the nitrogen pressure.', 0, { 0: 'cloudy' }] },
            other: ['Crystals go straight out with the filtrate.', 0, { 0: 'cloudy' }] },
          { id: 'g_ag', x: 450, y: 320, loc: 'Bottom of the agitator shaft', need: 'Smooth cracks, re-slurry for washing, turn the cake while drying and push it out.', ok: ['liftag'], ph: 1,
            good: 'The blade can be lowered to smooth cracks, re-slurry the cake for washing, turn it while drying and push it out, then raised clear.',
            bad: { pbt: ['A fixed impeller can\'t be lowered into the cake or raised clear. Cracks stay open and wash runs straight through them.', 1, { 1: 'cracked' }] },
            other: ['With nothing in the cake, cracks open as it filters and the wash runs straight through them to the cloth.', 1, { 1: 'cracked' }] },
          { id: 'g_seal', x: 450, y: 110, loc: 'Where the shaft enters', need: 'Hold pressure and vacuum around a shaft that also moves up and down.', ok: ['dseal'], ph: 1,
            good: 'A double seal with barrier fluid holds both nitrogen pressure and vacuum; the seal lifts with the shaft and drive.',
            bad: { mseal: ['A single seal on a vessel that goes from 1.5 bar g to vacuum lets methanol vapour out one way and air in the other.', 1, { 2: 'yes' }], packing: ['Packing leaks under pressure and lets air in under vacuum.', 1, { 2: 'yes' }] },
            other: ['Nothing seals the shaft.', 1, { 2: 'yes' }] },
          { id: 'g_ball', x: 340, y: 190, loc: 'In the top dish', need: 'Clean the walls and dome between products.', ok: ['sprayball'], ph: 2,
            good: 'Spray balls wet every surface of the dome and walls, so the vessel can be cleaned without opening it.',
            bad: { hose: ['Cleaning with a hose means opening the vessel, and the dome and agitator underside are never properly reached.', 2, {}] },
            other: ['The vessel has to be opened to clean it, and the dome is never properly reached.', 2, {}] },
          { id: 'g_light', x: 560, y: 175, loc: 'In the top dish', need: 'Let the operator see the cake surface.', ok: ['light'], ph: 1,
            good: 'Operators can see cracks, the cake level and the wash covering the cake without opening up.',
            other: ['Nobody can see whether the cake has cracked or the wash has covered it.', 1, {}] }
        ],
        parts: ['clothplate', 'cloth', 'perf', 'liftag', 'pbt', 'dseal', 'mseal', 'packing', 'sprayball', 'hose', 'light', 'baffle'] }
    ] },
    { id: 'dist', name: 'Vacuum distillation', stages: [
      { id: 'dist-hook', kind: 'Hook-up', title: 'Vacuum distillation: recovering toluene at 50 mbar',
        brief: 'Toluene is recovered from a mother liquor in a still with a packed column, at 50 mbar so the residue is not overheated. Fit what goes round it.',
        draw: function () {
          return '<path d="M80,330 Q80,300 110,300 L230,300 Q260,300 260,330 L260,430 Q260,470 170,470 Q80,470 80,430 Z" class="eq"/><path d="M82,380 L258,380 L258,430 Q258,468 170,468 Q82,468 82,430 Z" class="liq"/>' +
            '<path d="M70,340 L70,440 M270,340 L270,440" class="jacket"/>' + T(105, 500, 'still', 'lab c') +
            '<rect x="150" y="100" width="40" height="200" class="eq"/><path d="M152,160 L188,190 M152,190 L188,160 M152,210 L188,240 M152,240 L188,210 M152,260 L188,290 M152,290 L188,260" class="eq3"/>' + T(210, 290, 'packed column', 'lab s') +
            PL(['170,100', '170,60', '420,60'], 'pipe flow2') + PL(['500,60', '540,60', '540,150'], 'pipe flow2') +
            PL(['520,195', '300,195', '300,140', '190,140'], 'pipe flow2') + T(400, 186, 'reflux', 'lab s') + PL(['540,200', '540,320'], 'pipe flow2') +
            '<rect x="500" y="320" width="80" height="90" rx="10" class="eq"/>' + T(540, 430, 'receiver', 'lab c s') +
            PL(['560,320', '560,280', '660,280'], 'pipe') + PL(['740,280', '820,280'], 'pipe') + '<circle cx="840" cy="280" r="20" class="eq2"/>' + T(840, 320, 'vacuum pump', 'lab c s') +
            PL(['150,110', '110,110'], 'pipe thin') + PL(['190,120', '230,120'], 'pipe thin') +
            PL(['80,360', '40,360', '40,300'], 'pipe') + PL(['270,440', '290,440', '290,490', '320,490'], 'pipe') + PL(['270,340', '300,340'], 'pipe') + T(306, 344, 'steam', 'lab s');
        },
        reset: 3, phases: ['Pull vacuum', 'Heat to boil', 'Collect distillate', 'Break vacuum and cool'],
        gauges: [['Pressure', 'mbar abs', ['50', '50', '50', '1013']], ['Column top', '°C', ['–', '31', '31', '–']], ['Distillate purity', '%', ['–', '–', '99.5', '–']], ['Solvent to pump', 'kg/h', ['0', '0.2', '0.2', '0']]],
        slots: [
          { id: 'd_cond', x: 460, y: 60, loc: 'Vapour line from the column top', need: 'Turn the toluene vapour back into liquid.', ok: ['maincond'], ph: 1,
            good: 'Chilled water at about 10 °C condenses the vapour; tower water at 32 °C is warmer than toluene boils at 50 mbar. The liquid runs to the reflux splitter.',
            bad: { coldtrap: ['A small vent condenser can\'t take the full boil-up. Most of the vapour goes through to the vacuum pump.', 1, { 0: '120', 3: '40' }] },
            other: ['The vapour has nowhere to condense and goes straight to the vacuum pump: no recovery and no vacuum.', 1, { 0: '300', 3: '60' }] },
          { id: 'd_ref', x: 540, y: 175, loc: 'Below the condenser', need: 'Send part of the condensate back down the column.', ok: ['reflux'], ph: 2,
            good: 'Part of the liquid goes back down the column. Without that reflux the packing does no separation.',
            other: ['Everything that condenses goes to the receiver. With no liquid coming back down, the column does no separation and heavier material comes over with the toluene.', 2, { 2: '96' }] },
          { id: 'd_cold', x: 700, y: 280, loc: 'Vacuum line from the receiver', need: 'Catch the last toluene vapour before the pump.', ok: ['coldtrap'], ph: 1,
            good: 'A brine-cooled vent condenser at about −10 °C catches the toluene vapour that the main condenser let through.',
            bad: { maincond: ['A second condenser on the same chilled water catches little more. The vent condenser needs brine, well below the main condenser temperature.', 1, { 3: '1.5' }] },
            other: ['Toluene vapour reaches the vacuum pump and goes out of its exhaust.', 1, { 3: '2' }] },
          { id: 'd_vcv', x: 780, y: 280, loc: 'Vacuum line, just before the pump', need: 'Hold the pressure at 50 mbar.', ok: ['vcv'], ph: 1,
            good: 'The controller bleeds a little nitrogen into the pump suction to hold 50 mbar, so the boiling point stays put.',
            bad: { ball: ['A hand valve can\'t hold 50 mbar. Pressure drifts, the boiling point moves with it, and the column floods or runs dry.', 1, { 0: '20 to 90' }] },
            other: ['The pressure goes wherever the pump takes it. The boiling point moves with it and the column floods or runs dry.', 1, { 0: '20 to 90' }] },
          { id: 'd_vg', x: 90, y: 110, loc: 'Top of the column, pressure tapping', need: 'Read the pressure the distillation runs at.', ok: ['vg'], ph: 0,
            good: 'An absolute gauge reads 50 mbar directly, whatever the barometer does (±20 mbar).',
            bad: { pg: ['An ordinary pressure gauge reads against the atmosphere, and at 50 mbar it sits on its zero stop. You need an absolute reading.', 0, {}] },
            other: ['Nobody knows the pressure the column is running at.', 0, {}] },
          { id: 'd_tt', x: 250, y: 120, loc: 'Top of the column, vapour line', need: 'Show when the next component starts coming over.', ok: ['tt'], ph: 2,
            good: 'When the top temperature starts to rise, the toluene is finished and the receiver is changed.',
            other: ['Nobody sees the top temperature rise, and the next component comes over into the toluene receiver.', 2, { 2: '97' }] },
          { id: 'd_n2', x: 40, y: 270, loc: 'Gas into the still', need: 'Bring the still back to atmospheric pressure safely.', ok: ['n2'], ph: 3,
            good: 'Breaking vacuum with nitrogen keeps oxygen out of the hot toluene vapour.',
            bad: { air: ['Breaking vacuum with air lets oxygen into hot toluene vapour: a flammable mixture inside the still.', 3, {}] },
            other: ['There is no way to break the vacuum except opening a nozzle to air.', 3, {}] },
          { id: 'd_trap', x: 340, y: 490, loc: 'Jacket outlet at the bottom', need: 'Let condensate out, keep steam in.', ok: ['trap'], ph: 1,
            good: 'The trap lets condensate out and holds steam in the jacket until it has given up its heat.',
            bad: { ball: ['An open valve lets steam blow straight through the jacket: slow boil-up and a lot of steam wasted.', 1, {}] },
            other: ['Condensate floods the jacket and boil-up almost stops.', 1, { 1: '–' }] }
        ],
        parts: ['maincond', 'coldtrap', 'reflux', 'vcv', 'ball', 'vg', 'pg', 'tt', 'n2', 'air', 'trap', 'nrv', 'ystr'] },
      { id: 'dist-in', kind: 'Inside', title: 'Inside the column',
        brief: 'Fit out the inside of the packed column that runs at 50 mbar.',
        draw: function () {
          return '<rect x="390" y="40" width="120" height="440" rx="20" class="eq"/>' + T(450, 30, 'vapour to condenser', 'lab c s') +
            PL(['510,130', '620,130'], 'pipe') + T(630, 134, 'reflux in', 'lab s') + PL(['390,450', '280,450'], 'pipe') + T(270, 440, 'vapour from still', 'lab s') +
            PL(['450,480', '450,510'], 'pipe') + T(462, 514, 'liquid back to still', 'lab s');
        },
        phases: ['Start reflux', 'Run at 50 mbar', 'Push the rate'],
        gauges: [['Column ΔP', 'mbar', ['–', '3', '4']], ['Still', '°C', ['–', '45', '46']], ['Purity', '%', ['–', '99.5', '99.4']], ['Carry-over', '', ['none', 'none', 'none']]],
        slots: [
          { id: 'k_dem', x: 450, y: 80, loc: 'Top of the column, under the outlet', need: 'Stop liquid droplets leaving with the vapour.', ok: ['demister'], ph: 2,
            good: 'The pad catches droplets thrown up from the distributor, so only vapour goes to the condenser.',
            other: ['At higher rates droplets go over with the vapour, carrying heavy material into the distillate.', 2, { 2: '98.8', 3: 'yes' }] },
          { id: 'k_dis', x: 450, y: 150, loc: 'Above the packing, where reflux comes in', need: 'Spread the reflux evenly across the packing.', ok: ['distrib'], ph: 1,
            good: 'The distributor wets the whole packing evenly, so vapour and liquid meet everywhere.',
            bad: { spray: ['A wash pipe isn\'t a distributor. Its jets wet a few patches and throw droplets up into the demister.', 1, { 2: '97' }],
              openpipe: ['Reflux from an open pipe runs down one side of the packing. Most of the bed stays dry and the separation is poor.', 1, { 2: '97' }] },
            other: ['Reflux falls in one spot and runs down one side. Most of the packing does nothing.', 1, { 2: '97' }] },
          { id: 'k_pack', x: 450, y: 280, loc: 'Middle of the column', need: 'Give a large contact area with very little pressure drop.', ok: ['spack'], ph: 1,
            good: 'Structured packing gives many stages for very little pressure drop, so the still stays near 50 mbar and cool.',
            bad: { trays: ['Each tray adds several mbar of pressure drop. At 50 mbar on top, the still runs at a much higher pressure and the residue boils hotter.', 1, { 0: '25', 1: '54' }] },
            other: ['An empty column does almost no separation.', 1, { 2: '94' }] },
          { id: 'k_sup', x: 450, y: 410, loc: 'Under the packing', need: 'Carry the packing and let vapour up through it.', ok: ['support'], ph: 0,
            good: 'The open grid carries the packing and leaves most of the area free for vapour and liquid.',
            bad: { solidp: ['A solid plate blocks the vapour completely. Nothing can rise into the packing.', 0, { 0: 'blocked' }] },
            other: ['The packing has nothing to rest on and drops into the bottom of the column.', 0, {}] }
        ],
        parts: ['demister', 'distrib', 'openpipe', 'spack', 'trays', 'support', 'solidp', 'spray', 'ystr'] }
    ] }
  ];

  var MAXS = LEVELS.reduce(function (a, l) { return a + l.stages.length * 3; }, 0);
  /* ---------- state ---------- */
  var KEY = 'ba.v1';
  function loadStore() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveStore(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage blocked */ } }
  var store = loadStore();
  var lv = 0, st = 0, placed = {}, sel = null, runs = 0, busy = false, picked = null;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function stage() { return LEVELS[lv].stages[st]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var trayOrder = {};

  /* ---------- render ---------- */
  function stars(n) { return '<span class="ba-stars" aria-label="' + n + ' of 3 stars">' + [1, 2, 3].map(function (i) { return '<i class="' + (i <= n ? 'on' : '') + '">★</i>'; }).join('') + '</span>'; }

  function render() {
    var S = stage();
    if (!trayOrder[S.id]) trayOrder[S.id] = shuffle(S.parts);
    var tabs = LEVELS.map(function (L2, i) {
      var tot = L2.stages.reduce(function (a, s) { return a + ((store[s.id] || 0)); }, 0);
      return '<button type="button" class="ba-lv' + (i === lv ? ' on' : '') + '" data-lv="' + i + '" aria-pressed="' + (i === lv) + '">' + esc(L2.name) + '<small>' + tot + ' of ' + (L2.stages.length * 3) + ' ★</small></button>';
    }).join('');
    var stTabs = LEVELS[lv].stages.map(function (s, i) {
      return '<button type="button" class="ba-st' + (i === st ? ' on' : '') + '" data-st="' + i + '" aria-pressed="' + (i === st) + '">' + (i + 1) + '. ' + s.kind + (store[s.id] ? ' ' + stars(store[s.id]) : '') + '</button>';
    }).join('');
    var slots = S.slots.map(function (sl, i) {
      var p = placed[sl.id];
      return '<g class="ba-slot' + (p ? ' full' : '') + (sel === sl.id ? ' sel' : '') + '" data-s="' + sl.id + '" transform="translate(' + sl.x + ',' + sl.y + ')" tabindex="0" role="button" aria-label="Slot ' + (i + 1) + ': ' + esc(sl.loc) + (p ? ', fitted: ' + esc(P[p][0]) : ', empty') + '">' +
        '<circle r="30" class="hit"/><circle r="24" class="ring"/>' + (p ? (sl.rot ? '<g transform="rotate(' + sl.rot + ')">' + icon(p) + '</g>' : icon(p)) : '') + '<g class="num" transform="translate(18,-20)"><circle r="10"/><text y="4">' + (i + 1) + '</text></g></g>';
    }).join('');
    var chips = S.slots.map(function (sl, i) {
      var p = placed[sl.id];
      return '<button type="button" class="ba-chip' + (sel === sl.id ? ' sel' : '') + (p ? ' full' : '') + '" data-s="' + sl.id + '"><b>' + (i + 1) + '</b>' + (p ? esc(P[p][0]) : 'empty') + '</button>';
    }).join('');
    var sl = S.slots.filter(function (x) { return x.id === sel; })[0];
    var info = sl ? '<p class="ba-loc"><b>' + (S.slots.indexOf(sl) + 1) + '. ' + esc(sl.loc) + '</b>What it has to do: ' + esc(sl.need) + '</p>' :
      '<p class="ba-loc">Pick a numbered slot on the drawing, then the part that belongs there. Or pick a part first.</p>';
    var tray = trayOrder[S.id].map(function (id) {
      return '<button type="button" class="ba-part' + (picked === id ? ' sel' : '') + '" data-p="' + id + '"><svg viewBox="-24 -24 48 48" aria-hidden="true">' + icon(id) + '</svg><span>' + esc(P[id][0]) + '</span></button>';
    }).join('');
    var filled = S.slots.filter(function (x) { return placed[x.id]; }).length;
    root.innerHTML =
      '<div class="ba-top"><div class="ba-lvs" role="group" aria-label="Equipment">' + tabs + '</div><div class="ba-sts" role="group" aria-label="Stage">' + stTabs + '</div></div>' +
      '<div class="ba-head"><h2>' + esc(S.title) + '</h2><p>' + esc(S.brief) + '</p></div>' +
      '<div class="ba-main"><div class="ba-board"><svg class="ba-svg" viewBox="0 0 900 520" role="group" aria-label="Drawing with numbered slots">' + S.draw() + slots + '</svg>' +
      '<div class="ba-chips" role="group" aria-label="Slots">' + chips + '</div></div>' +
      '<div class="ba-side">' + info + '<div class="ba-tray" role="group" aria-label="Parts">' + tray + '</div>' +
      '<div class="ba-actions"><button type="button" class="ba-run" id="baRun"' + (filled ? '' : ' disabled') + '>Run it</button>' +
      '<button type="button" class="ba-clear" id="baClear"' + (sel && placed[sel] ? '' : ' hidden') + '>Remove part from slot ' + (sl ? S.slots.indexOf(sl) + 1 : '') + '</button>' +
      '<span class="ba-count">' + filled + ' of ' + S.slots.length + ' slots filled</span></div></div></div>' +
      '<div class="ba-out" id="baOut" aria-live="polite"></div>';
  }

  function place(slotId, partId) {
    placed[slotId] = partId; picked = null;
    var S = stage(), i = S.slots.map(function (x) { return x.id; }).indexOf(slotId);
    var next = S.slots.slice(i + 1).concat(S.slots.slice(0, i)).filter(function (x) { return !placed[x.id]; })[0];
    sel = next ? next.id : slotId;
    render();
  }

  /* ---------- run ---------- */
  function judge(sl) {
    var p = placed[sl.id];
    if (p && sl.ok.indexOf(p) > -1) return { ok: true, msg: sl.good };
    var b = (p && sl.bad && sl.bad[p]) || sl.other;
    return { ok: false, msg: b[0], ph: b[1], g: b[2], empty: !p };
  }

  function run() {
    if (busy) return;
    var S = stage(); busy = true; runs++;
    var res = S.slots.map(function (sl) { return { sl: sl, r: judge(sl) }; });
    var out = document.getElementById('baOut'), svg = root.querySelector('.ba-svg');
    root.querySelectorAll('.ba-part,.ba-chip,.ba-slot,.ba-run,.ba-lv,.ba-st').forEach(function (b) { b.setAttribute('aria-disabled', 'true'); });
    root.classList.add('running'); svg.classList.add('running');
    var gHtml = function (ph, vals, badIdx) {
      return '<div class="ba-gauges">' + S.gauges.map(function (g, i) {
        return '<div class="ba-g' + (badIdx[i] ? ' bad' : '') + '"><span>' + esc(g[0]) + '</span><b>' + esc(vals[i]) + '</b><i>' + esc(g[1]) + '</i></div>';
      }).join('') + '</div>';
    };
    var steps = S.phases.map(function (n, i) { return '<li data-i="' + i + '">' + esc(n) + '</li>'; }).join('');
    out.innerHTML = '<div class="ba-live"><ol class="ba-phases">' + steps + '</ol><div id="baG"></div><div id="baEv" class="ba-ev"></div></div>';
    var i = 0, overrides = {};
    function stepPhase() {
      if (i >= S.phases.length) return finish();
      var li = out.querySelector('.ba-phases li[data-i="' + i + '"]'); li.classList.add('now');
      if (S.reset === i) overrides = {};
      var ev = [];
      res.forEach(function (x) {
        if (!x.r.ok && x.r.ph === i) {
          Object.keys(x.r.g || {}).forEach(function (k) { overrides[k] = x.r.g[k]; });
          ev.push(x);
          var g = svg.querySelector('.ba-slot[data-s="' + x.sl.id + '"]'); if (g) g.classList.add('fault');
        }
      });
      var vals = S.gauges.map(function (g, k) { return overrides[k] !== undefined ? overrides[k] : g[2][i]; });
      var badIdx = S.gauges.map(function (g, k) { return overrides[k] !== undefined; });
      document.getElementById('baG').innerHTML = gHtml(i, vals, badIdx);
      if (ev.length) {
        li.classList.add('bad');
        document.getElementById('baEv').insertAdjacentHTML('beforeend', ev.map(function (x) {
          return '<p><b>' + esc(S.phases[i]) + ':</b> ' + esc(x.r.msg) + '</p>';
        }).join(''));
      } else li.classList.add('good');
      i++; setTimeout(stepPhase, reduce ? 150 : 1300);
    }
    function finish() {
      var nOk = res.filter(function (x) { return x.r.ok; }).length, all = nOk === res.length;
      var s = all ? (runs === 1 ? 3 : runs === 2 ? 2 : 1) : 0;
      if (s && s > (store[S.id] || 0)) { store[S.id] = s; saveStore(store); }
      var list = res.map(function (x, k) {
        return '<li class="' + (x.r.ok ? 'ok' : 'no') + '"><b>' + (k + 1) + '. ' + esc(x.sl.loc) + '</b><span>' +
          (placed[x.sl.id] ? esc(P[placed[x.sl.id]][0]) : 'empty') + (x.r.ok ? '' : ' (needs changing)') + '</span><p>' + esc(x.r.msg) + '</p></li>';
      }).join('');
      var nextBtn = '', total = 0;
      LEVELS.forEach(function (L2) { L2.stages.forEach(function (s2) { total += store[s2.id] || 0; }); });
      if (all) {
        var nl = st + 1 < LEVELS[lv].stages.length ? [lv, st + 1] : lv + 1 < LEVELS.length ? [lv + 1, 0] : null;
        nextBtn = nl ? '<button type="button" class="ba-run" data-go="' + nl[0] + ',' + nl[1] + '">Next: ' + esc(LEVELS[nl[0]].name + ', ' + LEVELS[nl[0]].stages[nl[1]].kind.toLowerCase()) + '</button>' : '';
        if (window.PCEGames) try { window.PCEGames.save('assemble', total, total + ' of ' + MAXS + ' stars'); } catch (e) { /* ignore */ }
      }
      out.insertAdjacentHTML('beforeend', '<div class="ba-res ' + (all ? 'win' : 'lose') + '"><h3>' + (all ? 'It runs. ' + stars(s) : nOk + ' of ' + res.length + ' right. Fix the red slots and run again.') + '</h3>' +
        (all ? '<p>' + (runs === 1 ? 'Right first time.' : 'Fixed in ' + runs + ' runs. Right first time earns 3 stars.') + ' Total so far: ' + total + ' of ' + MAXS + ' stars.</p>' : '') +
        '<ul class="ba-list">' + list + '</ul><div class="ba-actions">' + (all ? nextBtn + '<button type="button" class="ba-clear" data-again="1">Play this stage again</button>' : '<button type="button" class="ba-run" data-fix="1">Fix and run again</button>') + '</div>' +
        (all && total === MAXS ? '<p class="ba-done">Every stage with three stars.</p>' : '') + '</div>');
      root.classList.remove('running'); svg.classList.remove('running'); busy = false;
      root.querySelectorAll('[aria-disabled]').forEach(function (b) { b.removeAttribute('aria-disabled'); });
      res.forEach(function (x) { if (!x.r.ok) { var g = svg.querySelector('.ba-slot[data-s="' + x.sl.id + '"]'); if (g) g.classList.add('fault'); } });
      var r = out.querySelector('.ba-res'); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
    }
    stepPhase();
  }
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }

  function go(l, s) { lv = l; st = s; placed = {}; sel = null; picked = null; runs = 0; render(); var t = root.querySelector('.ba-head'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' }); }

  /* ---------- events ---------- */
  root.addEventListener('click', function (e) {
    if (busy) return;
    var t = e.target.closest('[data-lv],[data-st],[data-s],[data-p],#baRun,#baClear,[data-go],[data-fix],[data-again]');
    if (!t) return;
    if (t.hasAttribute('data-lv')) return go(+t.getAttribute('data-lv'), 0);
    if (t.hasAttribute('data-st')) return go(lv, +t.getAttribute('data-st'));
    if (t.hasAttribute('data-go')) { var a = t.getAttribute('data-go').split(','); return go(+a[0], +a[1]); }
    if (t.hasAttribute('data-again')) return go(lv, st);
    if (t.hasAttribute('data-fix')) { var S = stage(); var bad = S.slots.filter(function (x) { return !judge(x).ok; })[0]; sel = bad ? bad.id : null; render(); return; }
    if (t.id === 'baRun') return run();
    if (t.id === 'baClear') { delete placed[sel]; render(); return; }
    if (t.hasAttribute('data-s')) { var id = t.getAttribute('data-s'); if (picked) return place(id, picked); sel = id; render(); var tr = root.querySelector('.ba-side'); if (window.innerWidth < 900 && tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' }); return; }
    if (t.hasAttribute('data-p')) { var pid = t.getAttribute('data-p'); if (sel) return place(sel, pid); picked = picked === pid ? null : pid; render(); }
  });
  root.addEventListener('keydown', function (e) {
    var g = e.target.closest && e.target.closest('.ba-slot');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });

  window.BuildAndRun = { levels: LEVELS, parts: P, judge: judge }; // used by the page's own tests
  render();
})();
