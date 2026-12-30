// Data models: exercises, foods and the 12-week plan. No app state in here.
// metric: kg = weight x reps, bw = reps (weight optional), carry = weight x metres, cardio = time/distance
const EX = {}, GROUPS = ['Borst', 'Rug', 'Schouders', 'Benen', 'Core', 'Conditie', 'Mobiliteit'];
`bench|Bench press|Borst|kg|2.5|Schouderbladen naar achteren, voeten vast op de grond. Laat de stang rustig zakken naar je onderborst en druk krachtig uit.|dbbench,incline
incline|Incline dumbbell press|Borst|kg|2|Bank op ongeveer 30 graden. Ellebogen licht naar binnen, niet stuiteren onderin.|bench,dbbench
dbbench|Dumbbell bench press|Borst|kg|2|Houd je polsen recht boven je ellebogen en zak tot een lichte rek in je borst.|bench,pushup
pushup|Push-ups|Borst|bw|2.5|Lichaam in één lijn, billen aangespannen. Te zwaar? Handen op een bank.|dbbench
row|Seated cable row|Rug|kg|2.5|Trek naar je navel zonder achterover te hangen. Knijp je schouderbladen even samen.|csrow,pulldown
csrow|Chest-supported row|Rug|kg|2|Borst blijft tegen de bank. Trek je ellebogen naar je heupen.|row
pulldown|Lat pulldown|Rug|kg|2.5|Trek de stang naar je bovenborst, met je borst omhoog en zonder te zwaaien.|pullup
pullup|Pull-ups|Rug|bw|2.5|Start uit een actieve hang. Gebruik hulp als je de herhalingen niet netjes haalt. Extra gewicht vul je in bij kg.|pulldown
ohp|Dumbbell shoulder press|Schouders|kg|2|Ribben laag houden en recht omhoog drukken. Niet hol trekken in je onderrug.|landmine
landmine|Landmine press|Schouders|kg|2.5|Leun iets naar voren en druk schuin omhoog. Vriendelijk voor je schouders.|ohp
lateral|Dumbbell lateral raises|Schouders|kg|1|Til tot schouderhoogte met licht gebogen armen. Laat langzaam zakken.|facepull
facepull|Face pulls|Schouders|kg|2.5|Trek het touw naar je gezicht, ellebogen hoog en handen naar buiten.|lateral
squat|Squat|Benen|kg|2.5|Adem in, span je buik aan en zak gecontroleerd. Knieën volgen je tenen.|legpress,goblet
legpress|Leg press|Benen|kg|5|Zak zo diep als kan zonder dat je onderrug loskomt. Strek je knieën niet op slot.|squat,goblet
goblet|Goblet squat|Benen|kg|2|Houd de dumbbell tegen je borst. Goed om je squat-techniek op te bouwen.|squat,legpress
rdl|Romanian deadlift|Benen|kg|2.5|Heupen naar achteren, rechte rug, stang dicht langs je benen. Stop zodra je houding verandert.|legcurl
deadlift|Deadlift|Benen|kg|2.5|Stang boven het midden van je voet, rug recht en spanning opbouwen voor je tilt.|rdl
bulgarian|Bulgarian split squat|Benen|kg|2|Achterste voet op de bank. Zak recht naar beneden en duw via je hele voorvoet en hiel.|lunge
lunge|Walking lunges|Benen|kg|2|Neem rustige, lange passen en laat je achterste knie net boven de grond stoppen.|bulgarian
legcurl|Seated leg curl|Benen|kg|2.5|Trek rustig in en laat in drie tellen terugkomen.|rdl
calf|Standing calf raises|Benen|kg|5|Volle rek onderin, bovenin een tel vasthouden.|
pallof|Pallof press|Core|kg|2.5|Druk de kabel recht vooruit en laat je romp niet meedraaien.|deadbug
deadbug|Dead bug|Core|bw|1|Onderrug tegen de grond gedrukt houden. Beweeg langzaam.|plank
plank|Plank|Core|time|1|Ellebogen onder je schouders, billen en buik aangespannen. Vul seconden in.|deadbug
carry|Farmer's carry|Core|carry|2|Loop rechtop met korte passen en schouders laag. Vul het gewicht per hand en de meters in.|
sledpush|Sled push|Conditie|carry|5|Armen gestrekt, lichaam schuin, korte krachtige passen. Vul gewicht en meters in.|sledpull
sledpull|Sled pull|Conditie|carry|5|Zak iets door je knieën en trek vanuit je heupen en rug.|sledpush
wallball|Wall balls|Conditie|kg|1|Zak diep, kom explosief omhoog en vang de bal zacht op.|goblet
run|Hardlopen|Conditie|cardio|km|Praattempo: je kunt nog hele zinnen zeggen. Stop bij pijn aan schenen, knieën of achillespees.|bike,rower
swim|Zwemmen|Conditie|cardio|m|Begin en eindig met 5 minuten rustig. Adem uit onder water.|rower
rower|Roeien|Conditie|cardio|m|Eerst je benen, dan je rug, dan je armen. Terug in omgekeerde volgorde.|bike
bike|Fietsen|Conditie|cardio|km|Goede conditietraining met weinig belasting op je gewrichten.|rower
hyrox|HYROX-blok|Conditie|cardio||Verdeel je energie: ronde 1 moet te makkelijk voelen. Vul je totale tijd in.|rower
kick|Kickboksen|Conditie|cardio||Techniek en voetenwerk eerst. Herstel bewust tussen de rondes.|
mob|Mobiliteitsroutine|Mobiliteit|cardio||Twee rustige rondes. Rek tot spanning, nooit tot pijn.|
walk|Wandelen|Conditie|cardio|km|Rustig herstel. Goed voor je dagelijkse beweging.|`.split('\n').forEach(l => {
  const [id, name, group, metric, step, cue, alt] = l.split('|');
  EX[id] = { id, name, group, metric, step: +step || 2.5, unit: metric === 'cardio' ? step : '', cue, alt: alt ? alt.split(',') : [] };
});

const TYPES = {
  upA: { name: 'Upper Body A', focus: 'Borst, rug, schouders en leg press', icon: 'dumbbell', min: 80, pillar: 'kracht' },
  swim: { name: 'Zwemmen', focus: 'Rustige duurconditie', icon: 'waves', min: 30, pillar: 'conditie' },
  kick: { name: 'Kickboksen', focus: 'Techniek en intensiteit', icon: 'hand-fist', min: 60, pillar: 'conditie' },
  mob: { name: 'Mobiliteit', focus: 'Heupen, enkels, schouders en rug', icon: 'person-standing', min: 20, pillar: 'mobiliteit' },
  low: { name: 'Lower Body', focus: 'Benen, core en draagkracht', icon: 'dumbbell', min: 70, pillar: 'kracht' },
  upB: { name: 'Upper Body B + conditie', focus: 'Hardlopen, bovenlichaam en HYROX', icon: 'zap', min: 80, pillar: 'kracht' },
  run: { name: 'Hardlopen', focus: 'Rustig praattempo', icon: 'footprints', min: 25, pillar: 'conditie' },
  free: { name: 'Losse training', focus: 'Kies zelf je oefeningen', icon: 'dumbbell', min: 45, pillar: 'kracht' },
  rest: { name: 'Rust', focus: 'Herstel. Wandelen mag altijd.', icon: 'moon', min: 0, pillar: '' }
};
const WEEK = ['upA', 'swim', 'kick', 'mob', 'low', 'upB', 'rest'];
const R1 = '6 × 1 min joggen, 1,5 min wandelen', R2 = '6 × 2 min joggen, 1,5 min wandelen', R3 = '5 × 3 min joggen, 1 min wandelen', R4 = '3 × 6 min joggen, 1 min wandelen';
const H6 = '3 rondes: 250 m roeien, sled push 25 m, 40 m carry', H11 = '4 rondes: 500 m joggen + 1 onderdeel (sled push 25 m, sled pull 25 m, 40 m carry of 15 wall balls)';
// One row per week: phase, main lift [sets, reps, RPE], run, swim, hyrox, hyrox RPE
const PLAN = [
  ['Opstart', [3, 8, 7], R1, '25 min', '3 × 500 m roeien, 90 sec rust', 6],
  ['Opstart', [4, 8, 7], R1, '25 min', '3 × 500 m roeien, 90 sec rust', 6],
  ['Basis', [4, 6, 8], R2, '30 min', '4 × 500 m roeien, 90 sec rust', 7],
  ['Basis', [4, 6, 8], R2, '30 min', '4 × 500 m roeien, 75 sec rust', 7],
  ['Herstel', [2, 6, 4], R1, '20 min heel rustig', '5 min rustig roeien', 4],
  ['Kracht', [4, 5, 8], R3, '30 min', H6, 7],
  ['Kracht', [5, 5, 8], R3, '35 min', H6, 7],
  ['Kracht', [4, 4, 8.5], R4, '35 min', '3 rondes: 250 m roeien, sled push 25 m, sled pull 25 m, 10 wall balls', 8],
  ['Kracht', [4, 4, 8.5], R4, '40 min', '3 rondes: 250 m roeien, sled push 25 m, sled pull 25 m, 12 wall balls, 10 lichte lunges', 8],
  ['Herstel', [2, 5, 4], R2, '20 min heel rustig', '5 min rustig roeien', 4],
  ['HYROX', [3, 5, 8], '20 min aaneengesloten joggen', '35 min', H11, 7],
  ['HYROX + test', [3, 3, 9], '25 min aaneengesloten joggen', '30 min', H11 + '. Noteer je tijd', 8]
];
// [exercise, base sets (0 = main lift, -2 = main lift with 2 extra reps), reps weeks 1-5, reps weeks 6-12, rest]
const BLOCKS = {
  upA: [['bench', 0, , , 150], ['row', -2, , , 120], ['ohp', 3, '8–10', '6–8', 90], ['legpress', 3, '10', '8', 120], ['facepull', 2, '15', '15', 60], ['pallof', 2, '10 p.k.', '12 p.k.', 45]],
  low: [['squat', 0, , , 180], ['rdl', -2, , , 150], ['bulgarian', 3, '8 p.b.', '8 p.b.', 90], ['legcurl', 3, '10–12', '8–10', 75], ['calf', 3, '12–15', '10–12', 60], ['deadbug', 2, '10 p.k.', '12 p.k.', 45], ['carry', 3, '40 m', '40 m', 90]],
  upB: [['pullup', 4, '6–8', '5–8', 120], ['incline', 3, '8–10', '6–8', 120], ['csrow', 3, '8–10', '8–10', 90], ['lateral', 2, '12–15', '12–15', 60]]
};
const MOB = "2 rondes: World's Greatest Stretch 5 p.k. · 90/90 rotaties 10 p.k. · diepe squat 45 sec · hip flexor 45 sec p.k. · enkels 15 p.k. · borstwervels 10 p.k. · schouders 10";

/** Planned items for a session type in a given plan week (1-12). */
function planItems(type, week) {
  const w = Math.min(12, Math.max(1, week || 1)), [phase, [n, x, p], run, swim, hy, hp] = PLAN[w - 1], easy = phase === 'Herstel';
  const card = (ex, txt, rpe) => ({ x: ex, txt, rpe, min: null, dist: null, p: null, d: 0 });
  const lift = ([ex, base, a, b, rest]) => {
    const main = base <= 0, count = main ? n : [1, 5, 10, 11, 12].includes(w) ? Math.max(2, base - 1) : base;
    return { x: ex, reps: main ? String(x - base) : w < 6 ? a : b, rest, rpe: main ? p : easy ? 5 : w < 3 ? 7 : 8, sets: Array.from({ length: count }, () => ({ k: null, r: null, p: null, d: 0 })) };
  };
  if (type === 'upA') return [...BLOCKS.upA.map(lift), card('run', run, 5)];
  if (type === 'low') return BLOCKS.low.map(lift);
  if (type === 'upB') return [...(w < 11 ? [card('run', run, 5)] : []), ...BLOCKS.upB.map(lift), card('hyrox', hy, hp)];
  if (type === 'swim') return [card('swim', swim + ', incl. 5 min in- en uitzwemmen', easy ? 4 : 5)];
  if (type === 'kick') return [card('kick', easy ? 'Alleen techniek, rustig' : w < 3 ? 'Techniek, niet maximaal' : 'Normaal, 1 à 2 rondes voluit', easy ? 5 : w < 3 ? 7 : 8)];
  if (type === 'mob') return [card('mob', MOB, 3)];
  if (type === 'run') return [card('run', run, 5)];
  return [];
}

const MEALS = ['Ontbijt', 'Lunch', 'Tussendoor', 'Avondeten', "'s Avonds"];
// Per 100 g: name | kcal | protein | carbs | fat | usual portion. Rounded averages (estimates).
const FOODS = `Aardappel, gekookt|80|2|17|0.1|250
Amandelen|600|21|9|51|25
Appel|54|0.3|12|0.2|150
Avocado|160|2|2|15|70
Banaan|89|1.1|20|0.3|120
Blauwe bessen|57|0.7|12|0.3|100
Brood, volkoren|240|11|40|2.5|70
Bruine bonen, gekookt|115|8|16|0.6|150
Couscous, gekookt|125|4|24|0.5|250
Ei|143|12.6|0.8|9.7|55
Griekse yoghurt 2%|73|9.5|3.8|2|200
Groentemix, gekookt|30|2|4|0.3|250
Havermout|370|13|59|7|80
Honing|320|0.3|80|0|15
Hummus|270|7|12|21|30
Hüttenkäse|95|12|2|4|150
Kaas 30+|290|31|0|18|25
Kikkererwten, gekookt|140|8|19|2.5|150
Kipfilet, gegaard|160|30|0|3.6|125
Komkommer|13|0.7|1.5|0.1|100
Kwark, mager|55|9|4|0.1|250
Linzen, gekookt|115|9|17|0.4|150
Melk, halfvol|46|3.5|4.7|1.5|250
Olijfolie|900|0|0|100|10
Pasta, gekookt|155|5.5|30|0.9|300
Pindakaas|620|24|13|51|20
Rijst, gekookt|130|2.7|28|0.3|250
Rundergehakt, mager (rauw)|140|21|0|6|150
Sinaasappel|47|0.9|10|0.1|130
Sojadrink, ongezoet|33|3.3|0.4|1.8|250
Tofu|125|13|1.5|7.5|125
Tomaat|20|0.8|3|0.3|100
Tonijn op water, uitgelekt|110|25|0|0.8|110
Walnoten|680|15|7|65|25
Wheypoeder|390|78|7|6|30
Witvis, gegaard|100|22|0|1|150
Wrap, volkoren|290|8.5|45|7|60
Zalm, gegaard|205|22|0|13|125
Zoete aardappel, gekookt|80|1.5|18|0.1|250`.split('\n').map(l => { const [n, k, p, c, f, g] = l.split('|'); return { n, k: +k, p: +p, c: +c, f: +f, g: +g }; });
const MENU = [[0, 'Havermout', 100], [0, 'Melk, halfvol', 300], [0, 'Banaan', 120], [0, 'Wheypoeder', 30], [1, 'Brood, volkoren', 175], [1, 'Kipfilet, gegaard', 110], [1, 'Avocado', 70], [1, 'Komkommer', 100], [2, 'Kwark, mager', 250], [2, 'Blauwe bessen', 100], [2, 'Walnoten', 25], [3, 'Rijst, gekookt', 350], [3, 'Rundergehakt, mager (rauw)', 150], [3, 'Groentemix, gekookt', 250], [3, 'Olijfolie', 15], [4, 'Griekse yoghurt 2%', 200], [4, 'Appel', 150]];
const PROFILE = { name: '', start: '2027-01-04', age: 30, height: 178, weight: 75, sex: 'g', act: 1.5, deficit: 300, protein: 1.6, fat: 0.8, kcal: null, week: WEEK, sound: true };
