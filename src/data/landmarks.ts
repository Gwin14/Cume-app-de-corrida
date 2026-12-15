import type { Extra, Landmark } from '@/domain/types';
import { t } from '@/i18n';

const PI = Math.PI;

/* ---------- shape helpers (procedural detail for the 3D dioramas) ---------- */

/** Linear interpolation over a [y, r] profile. */
function profileR(profile: [number, number][], y: number) {
  for (let k = 0; k < profile.length - 1; k++) {
    const [ya, ra] = profile[k];
    const [yb, rb] = profile[k + 1];
    if (y >= ya && y <= yb) return yb - ya < 1e-6 ? rb : ra + ((rb - ra) * (y - ya)) / (yb - ya);
  }
  return profile[profile.length - 1][1];
}

/** Masonry courses: a straight taper broken into n steps with a small ledge each. */
function courses(r0: number, top: number, rTop: number, n: number, ledge: number): [number, number][] {
  const out: [number, number][] = [];
  const rAt = (y: number) => r0 + ((rTop - r0) * y) / top;
  for (let i = 0; i < n; i++) {
    const ya = (i / n) * top;
    const yb = ((i + 1) / n) * top;
    out.push([ya, rAt(ya)], [yb, rAt(yb) + ledge]);
  }
  out.push([top, rTop]);
  return out;
}

/** Cologne: nave, aisles, transept, apse and flying-buttress pinnacles behind the west towers. */
function cologneBody(): Extra[] {
  const e: Extra[] = [
    // centre bay of the west front + its gable
    { type: 'box', y: 0, h: 0.3, w: 0.12, d: 0.12, x: 0, shared: true },
    { type: 'roof', y: 0.3, h: 0.08, w: 0.12, d: 0.12, shared: true },
    // nave and aisles
    { type: 'box', y: 0, h: 0.3, w: 0.2, d: 0.62, x: 0, z: -0.4, shared: true },
    { type: 'roof', y: 0.3, h: 0.1, w: 0.2, d: 0.62, z: -0.4, shared: true },
    { type: 'box', y: 0, h: 0.17, w: 0.4, d: 0.5, x: 0, z: -0.36, shared: true },
    // transept
    { type: 'box', y: 0, h: 0.3, w: 0.56, d: 0.14, x: 0, z: -0.52, shared: true },
    { type: 'roof', y: 0.3, h: 0.1, w: 0.14, d: 0.56, z: -0.52, rotY: PI / 2, shared: true },
    // choir apse
    { type: 'cyl', y: 0, h: 0.3, r: 0.1, z: -0.72, seg: 8, shared: true },
    { type: 'cone', y: 0.3, h: 0.1, r: 0.104, z: -0.72, seg: 8, shared: true },
    // crossing ridge turret
    { type: 'cone', y: 0.38, h: 0.15, r: 0.018, z: -0.52, seg: 6, shared: true },
  ];
  // pinnacles of the flying buttresses, both sides of nave and choir
  for (let z = -0.14; z >= -0.7; z -= 0.07) {
    if (Math.abs(z + 0.52) < 0.06) continue;
    for (const x of [-0.205, 0.205]) e.push({ type: 'cone', y: 0.17, h: 0.13, r: 0.009, x, z, seg: 4, shared: true });
  }
  for (const x of [-0.28, 0.28]) for (const z of [-0.45, -0.59]) e.push({ type: 'cone', y: 0.3, h: 0.08, r: 0.01, x, z, seg: 4, shared: true });
  return e;
}

/** Mont-Saint-Michel: ramparts, a village climbing the rock in a spiral, and the abbey on top. */
const MSM_ROCK: [number, number][] = [[0, 0.3], [0.12, 0.27], [0.25, 0.2], [0.38, 0.13], [0.47, 0.085]];
function montSaintMichelDetail(): Extra[] {
  const e: Extra[] = [
    // ramparts and their round towers
    { type: 'ring', y: 0, h: 0.06, r: 0.315, n: 26, w: 0.04, of: 'box' },
    { type: 'ring', y: 0, h: 0.085, r: 0.318, n: 7, w: 0.026, of: 'cyl', seg: 8, rotY: 0.2 },
    { type: 'ring', y: 0.085, h: 0.04, r: 0.318, n: 7, w: 0.029, of: 'cone', seg: 8, rotY: 0.2 },
    // abbey: the Merveille on the north face, lodgings, then the church on the summit
    { type: 'box', y: 0.26, h: 0.24, w: 0.17, d: 0.06, x: 0.02, z: -0.09 },
    { type: 'roof', y: 0.5, h: 0.035, w: 0.06, d: 0.17, x: 0.02, z: -0.09, rotY: PI / 2 },
    { type: 'box', y: 0.34, h: 0.14, w: 0.07, d: 0.1, x: 0.1, z: 0.03 },
    { type: 'roof', y: 0.48, h: 0.035, w: 0.07, d: 0.1, x: 0.1, z: 0.03 },
    { type: 'box', y: 0.44, h: 0.1, w: 0.22, d: 0.065, x: -0.02 },
    { type: 'roof', y: 0.54, h: 0.045, w: 0.065, d: 0.22, x: -0.02, rotY: PI / 2 },
    { type: 'box', y: 0.44, h: 0.1, w: 0.06, d: 0.14 },
    { type: 'roof', y: 0.54, h: 0.04, w: 0.06, d: 0.14 },
    // spire with crockets, and the gilded archangel
    { type: 'cone', y: 0.7, h: 0.27, r: 0.019, seg: 8 },
    { type: 'ring', y: 0.7, h: 0.05, r: 0.022, n: 4, w: 0.005, of: 'cone', seg: 4, rotY: PI / 4 },
    { type: 'cyl', y: 0.965, h: 0.012, r: 0.004, seg: 6, color: '#C9A24A' },
    { type: 'cone', y: 0.975, h: 0.025, r: 0.006, seg: 6, color: '#C9A24A' },
  ];
  // houses spiralling up the south flank (Grande Rue)
  for (let i = 0; i < 20; i++) {
    const th = 0.15 + i * 0.16;
    const y = 0.03 + i * 0.0155;
    const r = profileR(MSM_ROCK, y + 0.02) * 0.93;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const h = 0.03 + (i % 3) * 0.008;
    e.push({ type: 'box', y, h, w: 0.04, d: 0.04, x, z, rotY: PI / 2 - th });
    e.push({ type: 'roof', y: y + h, h: 0.02, w: 0.042, d: 0.042, x, z, rotY: -th });
  }
  return e;
}

/** Giza: the three Queens' pyramids and the mortuary temple on the east side. */
function gizaSatellites(): Extra[] {
  const e: Extra[] = [{ type: 'box', y: 0, h: 0.05, w: 0.14, d: 0.3, x: 0.86 }];
  for (const z of [-0.34, 0, 0.34]) e.push({ type: 'cone', y: 0, h: 0.15, r: 0.13, x: 1.12, z, seg: 4, rotY: PI / 4 });
  return e;
}

/** Teotihuacan: the great west staircase climbing every terrace, and the temple platform on top. */
const SOL_PROFILE: [number, number][] = [
  [0, 1.25], [0.24, 1.02], [0.24, 0.92], [0.46, 0.74], [0.46, 0.66], [0.66, 0.5], [0.66, 0.44], [0.86, 0.3], [0.86, 0.26], [1, 0.2],
];
function solStairs(): Extra[] {
  const e: Extra[] = [];
  const n = 44;
  for (let k = 0; k < n; k++) {
    const y = k / n;
    // half-width of a square loft with circumradius r, rotated 45°
    const hw = profileR(SOL_PROFILE, y + 0.5 / n) * Math.SQRT1_2;
    e.push({ type: 'box', y, h: 1 / n, w: 0.2, d: 0.08, z: hw + 0.01 });
  }
  // balustrades
  e.push({ type: 'box', y: 1, h: 0.05, w: 0.2, d: 0.2 });
  e.push({ type: 'roof', y: 1.05, h: 0.035, w: 0.22, d: 0.2 });
  // the Adosada platform in front
  e.push({ type: 'box', y: 0, h: 0.12, w: 0.9, d: 0.22, z: 1.02 });
  return e;
}

/** Pisa: six open loggias of columns and the belfry arcade. */
function pisaArcades(): Extra[] {
  const e: Extra[] = [{ type: 'ring', y: 0, h: 0.1, r: 0.164, n: 15, w: 0.009, seg: 6 }];
  for (let i = 0; i < 6; i++) e.push({ type: 'ring', y: 0.112 + i * 0.12, h: 0.108, r: 0.168, n: 26, w: 0.0055, seg: 5 });
  e.push({ type: 'ring', y: 0.86, h: 0.135, r: 0.12, n: 16, w: 0.006, seg: 5 });
  return e;
}

/**
 * Real landmarks. Heights in meters; crossings in meters of distance.
 * Values marked with "≈" in copy are approximate by nature (trails vary).
 */
export const LANDMARKS: Landmark[] = [
  /* ============================ MONTANHAS ============================ */
  {
    id: 'everest',
    name: 'Monte Everest',
    kind: 'mountain',
    place: 'Nepal · China',
    region: 'asia',
    countries: ['NP', 'CN'],
    total: 8849,
    blurb: 'O ponto mais alto da Terra. A jornada da sua vida, um quilômetro de cada vez.',
    facts: [
      'Edmund Hillary e Tenzing Norgay chegaram ao cume em 29 de maio de 1953.',
      'Em 2020, China e Nepal anunciaram juntos a nova altitude oficial: 8.848,86 m.',
      'No Nepal ele é Sagarmatha; no Tibete, Chomolungma — “mãe do mundo”.',
      'No cume há cerca de um terço do oxigênio disponível ao nível do mar.',
    ],
    checkpoints: [
      { at: 1400, name: 'Katmandu', fact: 'A capital do Nepal é o ponto de partida de quase todas as expedições.' },
      { at: 2860, name: 'Lukla', fact: 'O aeroporto de Lukla tem uma pista de apenas 527 m, inclinada morro acima.' },
      { at: 3440, name: 'Namche Bazaar', fact: 'A “capital sherpa” é onde os escaladores passam dias se aclimatando.' },
      { at: 3867, name: 'Tengboche', fact: 'O mosteiro de Tengboche tem vista direta para o Everest e o Ama Dablam.' },
      { at: 4410, name: 'Dingboche', fact: 'Acima daqui, árvores dão lugar a pedras, musgo e vento.' },
      { at: 5164, name: 'Gorak Shep', fact: 'Antiga cama de um lago congelado, é a última vila antes do acampamento base.' },
      { at: 5364, name: 'Acampamento Base', fact: 'Na temporada, centenas de barracas coloridas se espalham pela geleira do Khumbu.' },
      { at: 5700, name: 'Cascata de Gelo do Khumbu', fact: 'Blocos de gelo do tamanho de prédios se movem até um metro por dia.' },
      { at: 6065, name: 'Acampamento 1', fact: 'Fica no início do Circo Ocidental, um vale de gelo cercado de paredões.' },
      { at: 6400, name: 'Acampamento 2', fact: 'O “acampamento base avançado”, onde muitos esperam a janela de tempo bom.' },
      { at: 7162, name: 'Acampamento 3', fact: 'Barracas ancoradas na face do Lhotse, uma rampa de gelo azul de 1.125 m.' },
      { at: 7906, name: 'Colo Sul', fact: 'Acima de 8.000 m começa a “zona da morte”: o corpo não se aclimata mais.' },
      { at: 8400, name: 'A Varanda', fact: 'Uma pequena plataforma onde escaladores trocam o cilindro de oxigênio.' },
      { at: 8749, name: 'Cume Sul', fact: 'Daqui já se vê o topo — e a crista final de neve.' },
      { at: 8790, name: 'Escalão Hillary', fact: 'O famoso degrau rochoso perto do topo, com 12 m de altura.' },
      { at: 8849, name: 'Cume do Everest', fact: 'Você está no ponto mais alto do planeta. O mundo inteiro está abaixo de você.' },
    ],
    shape: { kind: 'mountain', style: 'pyramid', seed: 7, snow: 0.48, rough: 0.34, palette: 'alpine' },
  },
  {
    id: 'kilimanjaro',
    name: 'Kilimanjaro',
    kind: 'mountain',
    place: 'Tanzânia',
    region: 'africa',
    countries: ['TZ'],
    total: 5895,
    blurb: 'A maior montanha isolada do mundo, com neve no topo bem perto da linha do Equador.',
    facts: [
      'É formado por três cones vulcânicos: Kibo, Mawenzi e Shira.',
      'O ponto mais alto, Uhuru Peak, significa “liberdade” em suaíli.',
      'É o teto da África e um dos Sete Cumes.',
      'Na subida você atravessa cinco zonas climáticas, da floresta ao deserto ártico.',
    ],
    checkpoints: [
      { at: 1800, name: 'Portão Machame', fact: 'A trilha começa em plena floresta tropical, úmida e cheia de macacos-colobo.' },
      { at: 3000, name: 'Acampamento Machame', fact: 'Primeira noite: a floresta termina e começam as urzes gigantes.' },
      { at: 3840, name: 'Platô Shira', fact: 'Uma antiga caldeira vulcânica com vista para o Kibo.' },
      { at: 4200, name: 'Paredão Barranco', fact: 'A “Breakfast Wall” é uma escalada de mãos e pés logo cedo.' },
      { at: 4673, name: 'Acampamento Barafu', fact: '“Barafu” quer dizer gelo. O ataque ao cume sai daqui à meia-noite.' },
      { at: 5756, name: 'Stella Point', fact: 'Na borda da cratera, o sol nasce sobre as geleiras.' },
      { at: 5895, name: 'Uhuru Peak', fact: 'Você está no teto da África!' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 21, snow: 0.86, rough: 0.12, palette: 'savanna' },
  },
  {
    id: 'aconcagua',
    name: 'Aconcágua',
    kind: 'mountain',
    place: 'Argentina',
    region: 'americas',
    countries: ['AR'],
    total: 6961,
    blurb: 'O gigante dos Andes e a montanha mais alta fora da Ásia.',
    facts: [
      'É o ponto mais alto dos hemisférios sul e ocidental.',
      'Os ventos “Viento Blanco” podem passar de 100 km/h perto do cume.',
      'A primeira ascensão registrada foi em 1897, por Matthias Zurbriggen.',
    ],
    checkpoints: [
      { at: 2950, name: 'Horcones', fact: 'A entrada do parque provincial e o início da rota normal.' },
      { at: 3390, name: 'Confluencia', fact: 'Primeiro acampamento, onde os rios Horcones se encontram.' },
      { at: 4370, name: 'Plaza de Mulas', fact: 'Um dos maiores acampamentos base do mundo, com até heliponto.' },
      { at: 4910, name: 'Plaza Canadá', fact: 'Primeira noite de altitude real, sobre pedras soltas.' },
      { at: 5560, name: 'Nido de Cóndores', fact: 'Batizado pelos condores que planam em volta do platô.' },
      { at: 5930, name: 'Refúgio Berlín', fact: 'Pequenas cabanas de madeira abrigam a última noite.' },
      { at: 6380, name: 'Independencia', fact: 'O refúgio mais alto da montanha, hoje em ruínas.' },
      { at: 6700, name: 'La Canaleta', fact: 'Um corredor de pedras soltas: dois passos para cima, um para trás.' },
      { at: 6961, name: 'Cume do Aconcágua', fact: 'Você está no topo das Américas.' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 33, snow: 0.62, rough: 0.32, palette: 'desert' },
  },
  {
    id: 'fuji',
    name: 'Monte Fuji',
    kind: 'mountain',
    place: 'Japão',
    region: 'asia',
    countries: ['JP'],
    total: 3776,
    blurb: 'O vulcão perfeito, símbolo do Japão. Suba para ver o “goraiko”, o nascer do sol do topo.',
    facts: [
      'É um estratovulcão ativo — a última erupção foi em 1707.',
      'Virou Patrimônio Cultural da Humanidade pela UNESCO em 2013.',
      'A temporada oficial de escalada vai de julho ao início de setembro.',
    ],
    checkpoints: [
      { at: 850, name: 'Santuário Sengen', fact: 'Peregrinos antigos começavam aqui, na base, a pé.' },
      { at: 2305, name: '5ª Estação', fact: 'Onde a maioria começa hoje: o fim da estrada asfaltada.' },
      { at: 2390, name: '6ª Estação', fact: 'A vegetação some e o chão vira cinza vulcânica vermelha.' },
      { at: 2700, name: '7ª Estação', fact: 'Cabanas de montanha servem curry quente para os escaladores.' },
      { at: 3100, name: '8ª Estação', fact: 'Muitos dormem aqui algumas horas antes do ataque noturno.' },
      { at: 3600, name: '9ª Estação', fact: 'O ar já tem 35% menos oxigênio. Passos curtos!' },
      { at: 3776, name: 'Cume Kengamine', fact: 'O ponto mais alto do Japão, na borda da cratera.' },
    ],
    shape: { kind: 'mountain', style: 'volcano', seed: 3, snow: 0.6, rough: 0.06, palette: 'volcanic' },
  },
  {
    id: 'matterhorn',
    name: 'Matterhorn',
    kind: 'mountain',
    place: 'Suíça · Itália',
    region: 'europa',
    countries: ['CH', 'IT'],
    total: 4478,
    blurb: 'A pirâmide mais fotografada dos Alpes, com quatro faces quase perfeitas.',
    facts: [
      'A primeira ascensão foi em 14 de julho de 1865, liderada por Edward Whymper.',
      'Na Itália ele se chama Monte Cervino.',
      'Suas quatro faces apontam quase exatamente para os pontos cardeais.',
    ],
    checkpoints: [
      { at: 1608, name: 'Zermatt', fact: 'Uma vila sem carros a combustão, aos pés da montanha.' },
      { at: 2583, name: 'Schwarzsee', fact: 'O “lago negro” reflete o Matterhorn em dias calmos.' },
      { at: 3260, name: 'Cabana Hörnli', fact: 'Base clássica da aresta Hörnli, a rota mais popular.' },
      { at: 4003, name: 'Refúgio Solvay', fact: 'Um abrigo de emergência pendurado na aresta.' },
      { at: 4478, name: 'Cume do Matterhorn', fact: 'Um pé na Suíça, outro na Itália.' },
    ],
    shape: { kind: 'mountain', style: 'horn', seed: 12, snow: 0.5, rough: 0.22, palette: 'alpine' },
  },
  {
    id: 'montblanc',
    name: 'Mont Blanc',
    kind: 'mountain',
    place: 'França · Itália',
    region: 'europa',
    countries: ['FR', 'IT'],
    total: 4806,
    blurb: 'O teto da Europa Ocidental e o berço do montanhismo moderno.',
    facts: [
      'Jacques Balmat e Michel Paccard chegaram ao topo em 1786 — o nascimento do alpinismo.',
      'A altitude do cume varia alguns metros a cada medição por causa da calota de gelo.',
      'O túnel do Mont Blanc, sob a montanha, tem 11,6 km.',
    ],
    checkpoints: [
      { at: 1035, name: 'Chamonix', fact: 'Sede dos primeiros Jogos Olímpicos de Inverno, em 1924.' },
      { at: 2372, name: 'Nid d’Aigle', fact: 'O “ninho de águia”, ponto final do bondinho do Mont Blanc.' },
      { at: 3167, name: 'Refúgio Tête Rousse', fact: 'Antes do temido Grand Couloir, famoso pelas pedras que caem.' },
      { at: 3835, name: 'Refúgio do Goûter', fact: 'Um refúgio futurista em formato de cápsula, na beira do abismo.' },
      { at: 4304, name: 'Dôme du Goûter', fact: 'Uma imensa cúpula de neve antes da aresta final.' },
      { at: 4806, name: 'Cume do Mont Blanc', fact: 'Você está no topo dos Alpes.' },
    ],
    shape: { kind: 'mountain', style: 'dome', seed: 44, snow: 0.34, rough: 0.18, palette: 'alpine' },
  },
  {
    id: 'bandeira',
    name: 'Pico da Bandeira',
    kind: 'mountain',
    place: 'Minas Gerais · Espírito Santo',
    region: 'brasil',
    countries: ['BR'],
    total: 2892,
    blurb: 'O terceiro ponto mais alto do Brasil e um dos nasceres do sol mais bonitos do país.',
    facts: [
      'Fica no Parque Nacional do Caparaó, na divisa entre MG e ES.',
      'Já foi considerado o ponto mais alto do Brasil até a década de 1960.',
      'Em noites de inverno, a temperatura no topo pode ficar abaixo de zero.',
    ],
    checkpoints: [
      { at: 1970, name: 'Tronqueira', fact: 'O estacionamento e acampamento de onde a trilha parte.' },
      { at: 2370, name: 'Terreirão', fact: 'Um campo aberto onde muitos acampam para subir de madrugada.' },
      { at: 2892, name: 'Cume do Pico da Bandeira', fact: 'O sol nasce acima de um mar de nuvens.' },
    ],
    shape: { kind: 'mountain', style: 'hills', seed: 5, snow: 2, rough: 0.3, palette: 'tropical' },
  },
  {
    id: 'roraima',
    name: 'Monte Roraima',
    kind: 'mountain',
    place: 'Brasil · Venezuela · Guiana',
    region: 'brasil',
    countries: ['BR', 'VE', 'GY'],
    total: 2810,
    blurb: 'Uma mesa de pedra de 2 bilhões de anos acima das nuvens, onde três países se encontram.',
    facts: [
      'Os tepuis estão entre as formações rochosas mais antigas da Terra.',
      'Inspirou “O Mundo Perdido”, de Arthur Conan Doyle.',
      'No topo existe o Ponto Triplo, divisa de Brasil, Venezuela e Guiana.',
    ],
    checkpoints: [
      { at: 1050, name: 'Gran Sabana', fact: 'Campos abertos a perder de vista, cortados por rios de águas escuras.' },
      { at: 1870, name: 'Acampamento Base', fact: 'Aos pés do paredão, com cachoeiras despencando do topo.' },
      { at: 2300, name: 'La Rampa', fact: 'Uma rampa natural de pedra é o único caminho a pé até o topo.' },
      { at: 2700, name: 'Platô do topo', fact: 'Um labirinto de rochas negras, cristais e plantas carnívoras.' },
      { at: 2810, name: 'Maverick Rock', fact: 'O ponto culminante do Roraima.' },
    ],
    shape: { kind: 'mountain', style: 'table', seed: 9, snow: 2, rough: 0.18, palette: 'tropical' },
  },
  {
    id: 'paodeacucar',
    name: 'Pão de Açúcar',
    kind: 'mountain',
    place: 'Rio de Janeiro',
    region: 'brasil',
    countries: ['BR'],
    total: 396,
    blurb: 'O cartão-postal do Rio. Ótima primeira conquista para começar a jornada.',
    facts: [
      'O bondinho foi inaugurado em 1912 — um dos primeiros do mundo.',
      'É um monólito de granito e gnaisse com mais de 600 milhões de anos.',
      'É um dos maiores pontos de escalada urbana do planeta, com mais de 270 vias.',
    ],
    checkpoints: [
      { at: 60, name: 'Pista Cláudio Coutinho', fact: 'Uma trilha à beira-mar, cheia de micos e tartarugas na água.' },
      { at: 220, name: 'Morro da Urca', fact: 'A primeira parada do bondinho, com vista para Botafogo.' },
      { at: 396, name: 'Cume do Pão de Açúcar', fact: 'A Baía de Guanabara inteira aos seus pés.' },
    ],
    shape: { kind: 'mountain', style: 'loaf', seed: 2, snow: 2, rough: 0.08, palette: 'tropical', water: true },
  },
  /* ------------------- MONTANHAS REGIONAIS (destacadas pela região) ------------------- */
  {
    id: 'whitney',
    name: 'Mount Whitney',
    kind: 'mountain',
    place: 'Califórnia, EUA',
    region: 'americas',
    countries: ['US'],
    total: 4421,
    blurb: 'O ponto mais alto dos EUA contíguos, no fim de uma das trilhas mais disputadas da Sierra Nevada.',
    facts: [
      'Com 4.421 m, é o pico mais alto dos Estados Unidos fora do Alasca.',
      'Fica a menos de 140 km do Badwater, o ponto mais baixo da América do Norte.',
      'A trilha principal tem 35 km ida e volta e 99 curvas em zigue-zague antes da crista.',
    ],
    checkpoints: [
      { at: 1140, name: 'Lone Pine', fact: 'A cidadezinha do deserto onde a estrada para o portal começa.' },
      { at: 2550, name: 'Whitney Portal', fact: 'O início da trilha, entre pinheiros e cachoeiras.' },
      { at: 3150, name: 'Outpost Camp', fact: 'Um prado verde com riacho, primeiro respiro da subida.' },
      { at: 3660, name: 'Trail Camp', fact: 'O último lugar com água antes das 99 curvas.' },
      { at: 4110, name: 'Trail Crest', fact: 'Do outro lado da crista aparece o Parque Sequoia inteiro.' },
      { at: 4421, name: 'Cume do Whitney', fact: 'Uma cabana de pedra de 1909 ainda espera no topo.' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 51, snow: 0.78, rough: 0.36, palette: 'desert' },
  },
  {
    id: 'halfdome',
    name: 'Half Dome',
    kind: 'mountain',
    place: 'Yosemite, EUA',
    region: 'americas',
    countries: ['US'],
    total: 2694,
    blurb: 'A cúpula de granito cortada ao meio que virou símbolo de Yosemite. Os últimos 120 m são no cabo de aço.',
    facts: [
      'A face noroeste é um paredão quase vertical de cerca de 1.400 m acima do vale.',
      'Os cabos de aço do trecho final foram instalados pela primeira vez em 1919.',
      'Para subir pelos cabos no verão é preciso uma licença sorteada pelo parque.',
    ],
    checkpoints: [
      { at: 1230, name: 'Happy Isles', fact: 'O início da trilha, no fundo do vale de Yosemite.' },
      { at: 1530, name: 'Vernal Fall', fact: 'A “Trilha da Névoa” passa colada na cachoeira.' },
      { at: 1820, name: 'Nevada Fall', fact: 'Uma cachoeira de 181 m despencando ao seu lado.' },
      { at: 2440, name: 'Sub Dome', fact: 'Degraus de granito esculpidos na rocha até a base dos cabos.' },
      { at: 2694, name: 'Topo do Half Dome', fact: 'Um platô do tamanho de vários campos de futebol sobre o vale.' },
    ],
    shape: { kind: 'mountain', style: 'dome', seed: 61, snow: 2, rough: 0.14, palette: 'alpine' },
  },
  {
    id: 'bennevis',
    name: 'Ben Nevis',
    kind: 'mountain',
    place: 'Escócia, Reino Unido',
    region: 'europa',
    countries: ['GB'],
    total: 1345,
    blurb: 'O teto das Ilhas Britânicas, quase sempre com a cabeça nas nuvens.',
    facts: [
      'Com 1.345 m, é a montanha mais alta do Reino Unido.',
      'Entre 1883 e 1904 funcionou no topo um observatório meteorológico.',
      'O cume fica coberto de nuvens em boa parte do ano.',
    ],
    checkpoints: [
      { at: 20, name: 'Glen Nevis', fact: 'A trilha da montanha começa quase ao nível do mar.' },
      { at: 570, name: 'Lago do meio do caminho', fact: 'O Lochan Meall an t-Suidhe marca a metade da distância.' },
      { at: 900, name: 'Zigue-zagues', fact: 'Curvas em pedra solta levam ao platô do topo.' },
      { at: 1345, name: 'Cume do Ben Nevis', fact: 'Ruínas do observatório e, em dias limpos, as Hébridas no horizonte.' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 71, snow: 0.82, rough: 0.28, palette: 'savanna' },
  },
  {
    id: 'snowdon',
    name: 'Snowdon (Yr Wyddfa)',
    kind: 'mountain',
    place: 'País de Gales, Reino Unido',
    region: 'europa',
    countries: ['GB'],
    total: 1085,
    blurb: 'O pico mais alto do País de Gales, com um trenzinho de cremalheira até o topo.',
    facts: [
      'Com 1.085 m, é a montanha mais alta do País de Gales.',
      'O Snowdon Mountain Railway sobe até o cume desde 1896.',
      'Os escaladores da primeira ascensão do Everest, em 1953, treinaram nesta região.',
    ],
    checkpoints: [
      { at: 105, name: 'Llanberis', fact: 'A vila onde começam a trilha e o trem da montanha.' },
      { at: 470, name: 'Halfway House', fact: 'Um café de pedra no meio do caminho, aberto desde o século XIX.' },
      { at: 780, name: 'Clogwyn', fact: 'Vista vertiginosa para o vale de Llanberis.' },
      { at: 1085, name: 'Cume do Snowdon', fact: 'Num dia limpo dá para ver a Irlanda.' },
    ],
    shape: { kind: 'mountain', style: 'horn', seed: 73, snow: 2, rough: 0.26, palette: 'savanna' },
  },
  {
    id: 'teide',
    name: 'Teide',
    kind: 'mountain',
    place: 'Tenerife, Espanha',
    region: 'europa',
    countries: ['ES'],
    total: 3715,
    blurb: 'O vulcão que nasce do oceano e é o ponto mais alto da Espanha.',
    facts: [
      'Com 3.715 m, é o pico mais alto da Espanha e de todas as ilhas do Atlântico.',
      'Medido do fundo do mar, passa de 7.500 m.',
      'O Parque Nacional do Teide é Patrimônio Mundial da UNESCO desde 2007.',
    ],
    checkpoints: [
      { at: 2350, name: 'Montaña Blanca', fact: 'A trilha começa entre bombas vulcânicas do tamanho de carros.' },
      { at: 3270, name: 'Refúgio Altavista', fact: 'O abrigo onde se dorme para ver o nascer do sol lá em cima.' },
      { at: 3555, name: 'La Rambleta', fact: 'A estação superior do teleférico; acima daqui só com licença.' },
      { at: 3715, name: 'Cume do Teide', fact: 'Fumarolas cheirando a enxofre e a sombra do vulcão sobre o mar.' },
    ],
    shape: { kind: 'mountain', style: 'volcano', seed: 81, snow: 0.9, rough: 0.1, palette: 'volcanic', water: true },
  },
  {
    id: 'mulhacen',
    name: 'Mulhacén',
    kind: 'mountain',
    place: 'Serra Nevada, Espanha',
    region: 'europa',
    countries: ['ES'],
    total: 3479,
    blurb: 'O teto da Península Ibérica, com o Mediterrâneo e a África à vista.',
    facts: [
      'Com 3.479 m, é a montanha mais alta da Espanha continental.',
      'O nome vem de Muley Hacén, penúltimo rei nasrida de Granada.',
      'Em dias limpos, do topo dá para ver as montanhas do Rif, no Marrocos.',
    ],
    checkpoints: [
      { at: 1436, name: 'Capileira', fact: 'Vila branca das Alpujarras, ponto de partida clássico.' },
      { at: 2500, name: 'Refúgio Poqueira', fact: 'O abrigo de montanha no alto do vale do Poqueira.' },
      { at: 2720, name: 'Alto del Chorrillo', fact: 'Daqui a trilha segue pela crista até o cume.' },
      { at: 3479, name: 'Cume do Mulhacén', fact: 'Você está no ponto mais alto da Península Ibérica.' },
    ],
    shape: { kind: 'mountain', style: 'hills', seed: 83, snow: 0.84, rough: 0.24, palette: 'desert' },
  },
  {
    id: 'orizaba',
    name: 'Pico de Orizaba',
    kind: 'mountain',
    place: 'Puebla · Veracruz, México',
    region: 'americas',
    countries: ['MX'],
    total: 5636,
    blurb: 'O Citlaltépetl, “montanha da estrela”: o vulcão mais alto da América do Norte.',
    facts: [
      'Com 5.636 m, é a montanha mais alta do México e a terceira da América do Norte.',
      'Em náuatle se chama Citlaltépetl, “montanha da estrela”.',
      'É um estratovulcão adormecido; a última erupção foi no século XIX.',
    ],
    checkpoints: [
      { at: 2600, name: 'Tlachichuca', fact: 'A vila de onde os jipes sobem até o refúgio.' },
      { at: 4270, name: 'Refúgio Piedra Grande', fact: 'O acampamento base, na borda da floresta de pinheiros.' },
      { at: 4900, name: 'Labirinto', fact: 'Um corredor de rochas e gelo antes da geleira.' },
      { at: 5200, name: 'Geleira de Jamapa', fact: 'Crampons e piolet: a rampa branca até a cratera.' },
      { at: 5636, name: 'Borda da cratera', fact: 'O vulcão mais alto da América do Norte, aos seus pés.' },
    ],
    shape: { kind: 'mountain', style: 'volcano', seed: 87, snow: 0.66, rough: 0.12, palette: 'volcanic' },
  },
  {
    id: 'huaynapicchu',
    name: 'Huayna Picchu',
    kind: 'mountain',
    place: 'Cusco, Peru',
    region: 'americas',
    countries: ['PE'],
    total: 2693,
    blurb: 'O pico pontudo atrás de Machu Picchu, com degraus incas esculpidos no penhasco.',
    facts: [
      'O nome em quéchua significa “montanha jovem”.',
      'Fica cerca de 260 m acima da cidadela de Machu Picchu.',
      'No topo há terraços e construções incas, além do Templo da Lua na encosta.',
    ],
    checkpoints: [
      { at: 2040, name: 'Aguas Calientes', fact: 'A vila no fundo do vale do Urubamba.' },
      { at: 2430, name: 'Machu Picchu', fact: 'A cidadela inca, vista de dentro.' },
      { at: 2560, name: 'Escadaria inca', fact: 'Degraus estreitos e íngremes, com cabos para se segurar.' },
      { at: 2693, name: 'Cume do Huayna Picchu', fact: 'Machu Picchu inteira lá embaixo, como num cartão-postal.' },
    ],
    shape: { kind: 'mountain', style: 'horn', seed: 89, snow: 2, rough: 0.2, palette: 'tropical' },
  },
  {
    id: 'puydedome',
    name: 'Puy de Dôme',
    kind: 'mountain',
    place: 'Auvérnia, França',
    region: 'europa',
    countries: ['FR'],
    total: 1465,
    blurb: 'O mais famoso da Chaîne des Puys, uma fileira de vulcões adormecidos no coração da França.',
    facts: [
      'Em 1648, Blaise Pascal usou o Puy de Dôme para provar que a pressão do ar diminui com a altitude.',
      'No topo há ruínas de um templo romano dedicado a Mercúrio.',
      'A Chaîne des Puys é Patrimônio Mundial da UNESCO desde 2018.',
    ],
    checkpoints: [
      { at: 1078, name: 'Col de Ceyssat', fact: 'O começo do Chemin des Muletiers, o caminho dos tropeiros.' },
      { at: 1300, name: 'Chemin des Muletiers', fact: 'Uma subida direta e íngreme pela floresta.' },
      { at: 1440, name: 'Templo de Mercúrio', fact: 'Pedras romanas de quase 2.000 anos.' },
      { at: 1465, name: 'Cume do Puy de Dôme', fact: 'Uma fileira de 80 vulcões até o horizonte.' },
    ],
    shape: { kind: 'mountain', style: 'dome', seed: 91, snow: 2, rough: 0.1, palette: 'tropical' },
  },
  {
    id: 'zugspitze',
    name: 'Zugspitze',
    kind: 'mountain',
    place: 'Baviera, Alemanha',
    region: 'europa',
    countries: ['DE', 'AT'],
    total: 2962,
    blurb: 'O teto da Alemanha, com uma cruz dourada na divisa com a Áustria.',
    facts: [
      'Com 2.962 m, é a montanha mais alta da Alemanha.',
      'A primeira ascensão registrada foi em 1820.',
      'A cruz dourada do cume tem quase 5 m de altura.',
    ],
    checkpoints: [
      { at: 708, name: 'Garmisch-Partenkirchen', fact: 'A cidade dos Jogos Olímpicos de Inverno de 1936.' },
      { at: 800, name: 'Garganta Partnach', fact: 'Um desfiladeiro estreito escavado pelo rio.' },
      { at: 1370, name: 'Reintalangerhütte', fact: 'Uma cabana de montanha no vale do Reintal.' },
      { at: 2051, name: 'Knorrhütte', fact: 'O último abrigo antes do platô de pedra.' },
      { at: 2576, name: 'Zugspitzplatt', fact: 'Um platô de calcário com a última geleira da Alemanha.' },
      { at: 2962, name: 'Cruz do cume', fact: 'Você está no ponto mais alto da Alemanha.' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 93, snow: 0.72, rough: 0.34, palette: 'alpine' },
  },
  {
    id: 'grossglockner',
    name: 'Großglockner',
    kind: 'mountain',
    place: 'Tirol · Caríntia, Áustria',
    region: 'europa',
    countries: ['AT', 'DE'],
    total: 3798,
    blurb: 'A pirâmide de gelo mais alta da Áustria, acima da maior geleira do país.',
    facts: [
      'Com 3.798 m, é a montanha mais alta da Áustria.',
      'A primeira ascensão foi em 1800, numa expedição patrocinada por um bispo.',
      'A geleira Pasterze, aos seus pés, é a maior da Áustria.',
    ],
    checkpoints: [
      { at: 1920, name: 'Lucknerhaus', fact: 'O início da rota normal, no vale de Kals.' },
      { at: 2801, name: 'Stüdlhütte', fact: 'Uma cabana com telhado de metal arredondado, famosa entre alpinistas.' },
      { at: 3454, name: 'Erzherzog-Johann-Hütte', fact: 'O refúgio mais alto da Áustria.' },
      { at: 3770, name: 'Kleinglockner', fact: 'Uma crista estreita separa o “pequeno” do grande Glockner.' },
      { at: 3798, name: 'Cume do Großglockner', fact: 'Você está no teto da Áustria.' },
    ],
    shape: { kind: 'mountain', style: 'pyramid', seed: 95, snow: 0.42, rough: 0.3, palette: 'alpine' },
  },
  {
    id: 'etna',
    name: 'Etna',
    kind: 'mountain',
    place: 'Sicília, Itália',
    region: 'europa',
    countries: ['IT'],
    total: 3369,
    blurb: 'O vulcão ativo mais alto da Europa, que muda de altura a cada erupção.',
    facts: [
      'Medições do INGV em 2024 chegaram a cerca de 3.369 m — a altitude varia com as erupções.',
      'É um dos vulcões mais ativos do mundo, com erupções registradas há mais de 2.700 anos.',
      'Virou Patrimônio Mundial da UNESCO em 2013.',
    ],
    checkpoints: [
      { at: 1910, name: 'Rifugio Sapienza', fact: 'A base da subida, entre crateras antigas.' },
      { at: 2500, name: 'Montagnola', fact: 'A estação superior do teleférico.' },
      { at: 2920, name: 'Torre del Filosofo', fact: 'Diz a lenda que o filósofo Empédocles viveu aqui.' },
      { at: 3369, name: 'Crateras do cume', fact: 'Fumaça, enxofre e toda a Sicília abaixo de você.' },
    ],
    shape: { kind: 'mountain', style: 'volcano', seed: 97, snow: 0.82, rough: 0.16, palette: 'volcanic' },
  },
  {
    id: 'vesuvio',
    name: 'Vesúvio',
    kind: 'mountain',
    place: 'Nápoles, Itália',
    region: 'europa',
    countries: ['IT'],
    total: 1281,
    blurb: 'O vulcão que soterrou Pompeia, de frente para a Baía de Nápoles.',
    facts: [
      'A erupção de 79 d.C. soterrou Pompeia e Herculano.',
      'A última erupção foi em 1944, durante a Segunda Guerra.',
      'O Observatório Vesuviano, de 1841, é o mais antigo observatório vulcanológico do mundo.',
    ],
    checkpoints: [
      { at: 50, name: 'Herculano', fact: 'A cidade romana preservada pelas cinzas, ao pé do vulcão.' },
      { at: 608, name: 'Observatório Vesuviano', fact: 'Cientistas vigiam o vulcão daqui desde 1841.' },
      { at: 1000, name: 'Início da trilha da cratera', fact: 'Uma rampa de cinza e lapilli até a borda.' },
      { at: 1170, name: 'Borda da cratera', fact: 'Uma cratera de 450 m de diâmetro ainda soltando vapor.' },
      { at: 1281, name: 'Cume do Vesúvio', fact: 'A Baía de Nápoles e Capri no horizonte.' },
    ],
    shape: { kind: 'mountain', style: 'volcano', seed: 99, snow: 2, rough: 0.12, palette: 'volcanic', water: true },
  },
  {
    id: 'trecime',
    name: 'Tre Cime di Lavaredo',
    kind: 'mountain',
    place: 'Dolomitas, Itália',
    region: 'europa',
    countries: ['IT'],
    total: 2999,
    blurb: 'Três torres de rocha nas Dolomitas. Você sobe a maior delas, a Cima Grande.',
    facts: [
      'A Cima Grande tem 2.999 m; as vizinhas são a Cima Ovest e a Cima Piccola.',
      'A face norte é um dos paredões mais famosos da escalada alpina.',
      'Na Primeira Guerra Mundial, a linha de frente entre Itália e Áustria passava por aqui.',
    ],
    checkpoints: [
      { at: 1756, name: 'Misurina', fact: 'Um lago alpino que reflete as Dolomitas.' },
      { at: 2320, name: 'Rifugio Auronzo', fact: 'O refúgio aos pés da face sul.' },
      { at: 2454, name: 'Forcella Lavaredo', fact: 'Do colo aparecem, de repente, as três faces norte.' },
      { at: 2999, name: 'Cima Grande', fact: 'Você está no topo da maior das Tre Cime.' },
    ],
    shape: { kind: 'mountain', style: 'horn', seed: 101, snow: 0.9, rough: 0.4, palette: 'alpine' },
  },
  /* ============================ MONUMENTOS ============================ */
  {
    id: 'cristo',
    name: 'Cristo Redentor',
    kind: 'monument',
    place: 'Rio de Janeiro',
    region: 'brasil',
    countries: ['BR'],
    total: 748,
    blurb: 'Do pé do Corcovado até o topo da cabeça do Cristo: 748 metros de Rio de Janeiro.',
    facts: [
      'Foi inaugurado em 12 de outubro de 1931.',
      'Eleito uma das Sete Maravilhas do Mundo Moderno em 2007.',
      'É revestido por milhares de triângulos de pedra-sabão.',
      'Recebe vários raios por ano — o para-raios fica na cabeça e nos braços.',
    ],
    checkpoints: [
      { at: 40, name: 'Parque Lage', fact: 'A trilha mais famosa até o Cristo começa no jardim de um palacete.' },
      { at: 300, name: 'Mata Atlântica', fact: 'A trilha atravessa a Floresta da Tijuca, uma das maiores florestas urbanas do mundo.' },
      { at: 465, name: 'Paineiras', fact: 'Estação de vans e do trem do Corcovado, inaugurado em 1884.' },
      { at: 710, name: 'Mirante do Corcovado', fact: 'A base da estátua, com vista de 360° para o Rio.' },
      { at: 738, name: 'Braços abertos', fact: 'Os braços medem 28 m de ponta a ponta.' },
      { at: 748, name: 'Topo do Cristo', fact: 'Você está mais alto que o próprio Cristo Redentor.' },
    ],
    shape: { kind: 'mountain', style: 'horn', seed: 18, snow: 2, rough: 0.14, palette: 'tropical', statue: 'christ' },
  },
  {
    id: 'liberdade',
    name: 'Estátua da Liberdade',
    kind: 'monument',
    place: 'Nova York',
    region: 'americas',
    countries: ['US'],
    total: 93,
    blurb: 'Do chão até a tocha. Uma conquista rápida para ganhar ritmo.',
    facts: [
      'Foi um presente da França aos EUA, inaugurada em 1886.',
      'A estrutura interna foi projetada por Gustave Eiffel.',
      'O cobre ficou verde com o tempo: é a pátina que a protege.',
      'São 354 degraus até a coroa.',
    ],
    checkpoints: [
      { at: 47, name: 'Topo do pedestal', fact: 'O pedestal sozinho tem quase a altura de um prédio de 15 andares.' },
      { at: 81, name: 'Coroa', fact: 'A coroa tem 25 janelas e 7 raios — um para cada continente e oceano.' },
      { at: 93, name: 'Tocha', fact: 'A tocha é coberta de folhas de ouro 24 quilates.' },
    ],
    shape: { kind: 'statue', variant: 'liberty' },
  },
  {
    id: 'piramide',
    name: 'Grande Pirâmide de Gizé',
    kind: 'monument',
    place: 'Egito',
    region: 'africa',
    countries: ['EG'],
    total: 139,
    blurb: 'A última Maravilha do Mundo Antigo ainda de pé.',
    facts: [
      'Foi construída por volta de 2560 a.C. para o faraó Quéops.',
      'Foi a estrutura mais alta feita pelo homem por cerca de 3.800 anos.',
      'Originalmente tinha 146,6 m; perdeu o topo e o revestimento de calcário.',
      'Estima-se que tenha cerca de 2,3 milhões de blocos de pedra.',
    ],
    checkpoints: [
      { at: 17, name: 'Entrada original', fact: 'A entrada fica 17 m acima do chão, na face norte.' },
      { at: 43, name: 'Câmara do Rei', fact: 'Uma sala de granito vermelho no coração da pirâmide.' },
      { at: 70, name: 'Metade da subida', fact: 'Cada fileira de blocos tem, em média, quase um metro.' },
      { at: 139, name: 'Topo da Pirâmide', fact: 'O deserto e o Cairo inteiro no horizonte.' },
    ],
    shape: {
      kind: 'loft',
      color: '#D8B577',
      rough: 0.95,
      parts: [{ profile: courses(1.02, 0.985, 0.03, 26, 0.012), sides: 4, rot: PI / 4 }],
      extras: gizaSatellites(),
    },
  },
  {
    id: 'pisa',
    name: 'Torre de Pisa',
    kind: 'monument',
    place: 'Itália',
    region: 'europa',
    countries: ['IT'],
    total: 56,
    blurb: 'A torre mais famosa por não estar reta. Perfeita para a sua primeira conquista.',
    facts: [
      'A construção começou em 1173 e levou quase 200 anos.',
      'Começou a inclinar já durante a obra, por causa do solo macio.',
      'Obras entre 1990 e 2001 reduziram a inclinação para cerca de 4°.',
    ],
    checkpoints: [
      { at: 15, name: '1º andar', fact: 'São oito andares, com colunatas de mármore branco.' },
      { at: 30, name: 'Meio da torre', fact: 'A escada em espiral tem cerca de 250 degraus.' },
      { at: 48, name: 'Galeria superior', fact: 'Daqui se vê a Piazza dei Miracoli inteira.' },
      { at: 56, name: 'Campanário', fact: 'Sete sinos, um para cada nota musical.' },
    ],
    shape: {
      kind: 'loft',
      color: '#EEE7DA',
      rough: 0.7,
      tilt: 0.07,
      parts: [
        { profile: [[0, 0.16], [0.86, 0.16]], sides: 18 },
        { profile: [[0.86, 0.115], [1, 0.115]], sides: 18 },
      ],
      extras: [
        { type: 'cyl', y: 0.1, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.22, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.34, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.46, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.58, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.7, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.82, h: 0.012, r: 0.172, seg: 18 },
        { type: 'cyl', y: 0.995, h: 0.015, r: 0.12, seg: 18 },
        ...pisaArcades(),
      ],
    },
  },
  {
    id: 'bigben',
    name: 'Big Ben',
    kind: 'monument',
    place: 'Londres',
    region: 'europa',
    countries: ['GB'],
    total: 96,
    blurb: 'A Torre Elizabeth e seu sino de 13,7 toneladas.',
    facts: [
      '“Big Ben” é o apelido do sino; a torre se chama Elizabeth Tower desde 2012.',
      'Os mostradores do relógio têm 7 m de diâmetro.',
      'São 334 degraus até o campanário.',
    ],
    checkpoints: [
      { at: 30, name: 'Sala da Prisão', fact: 'A torre já teve uma cela para parlamentares indisciplinados.' },
      { at: 55, name: 'Mostradores do relógio', fact: 'Moedas antigas sobre o pêndulo ajustam o tempo do relógio.' },
      { at: 61, name: 'Campanário', fact: 'O Big Ben toca a nota mi desde 1859.' },
      { at: 96, name: 'Topo da agulha', fact: 'Londres e o Tâmisa aos seus pés.' },
    ],
    shape: {
      kind: 'loft',
      color: '#D9C49A',
      rough: 0.85,
      parts: [
        { profile: [[0, 0.075], [0.55, 0.072]], sides: 4, rot: PI / 4 },
        { profile: [[0.55, 0.088], [0.68, 0.088]], sides: 4, rot: PI / 4 },
        { profile: [[0.68, 0.07], [0.76, 0.066]], sides: 4, rot: PI / 4 },
        { profile: [[0.76, 0.06], [1, 0.002]], sides: 4, rot: PI / 4 },
      ],
      extras: [
        { type: 'clock', y: 0.615, r: 0.043, d: 0.0635 },
        // corner pinnacles around the belfry roof, and a gilded finial
        { type: 'cone', y: 0.76, h: 0.07, r: 0.007, x: 0.045, z: 0.045, seg: 4 },
        { type: 'cone', y: 0.76, h: 0.07, r: 0.007, x: -0.045, z: 0.045, seg: 4 },
        { type: 'cone', y: 0.76, h: 0.07, r: 0.007, x: 0.045, z: -0.045, seg: 4 },
        { type: 'cone', y: 0.76, h: 0.07, r: 0.007, x: -0.045, z: -0.045, seg: 4 },
        { type: 'cone', y: 0.95, h: 0.06, r: 0.004, seg: 6, color: '#C9A24A' },
      ],
    },
  },
  {
    id: 'sagradafamilia',
    name: 'Sagrada Família',
    kind: 'monument',
    place: 'Barcelona, Espanha',
    region: 'europa',
    countries: ['ES'],
    total: 172.5,
    blurb: 'A obra-prima de Gaudí, em construção desde 1882 — e desde 2026 a igreja mais alta do mundo.',
    facts: [
      'A construção começou em 1882; Gaudí dedicou mais de 40 anos à obra.',
      'Em fevereiro de 2026, a cruz da Torre de Jesus Cristo completou os 172,5 m.',
      'Gaudí quis que ela ficasse um pouco abaixo do morro de Montjuïc: a obra do homem não deveria superar a de Deus.',
    ],
    checkpoints: [
      { at: 20, name: 'Fachada do Nascimento', fact: 'A única fachada que Gaudí viu quase pronta.' },
      { at: 54, name: 'Teto da nave', fact: 'Colunas que se ramificam como árvores sustentam a nave.' },
      { at: 105, name: 'Torres dos Apóstolos', fact: 'Os pináculos são cobertos de mosaico veneziano colorido.' },
      { at: 138, name: 'Torre da Virgem Maria', fact: 'Coroada por uma estrela de 12 pontas que se acende à noite.' },
      { at: 172.5, name: 'Cruz da Torre de Jesus', fact: 'A cruz tem 17 m de altura. Você está no ponto mais alto da Sagrada Família.' },
    ],
    shape: {
      kind: 'loft',
      color: '#CDBB9E',
      rough: 0.9,
      parts: [
        { profile: [[0, 0.17], [0.26, 0.16]], sides: 4, rot: PI / 4, aspect: 1.5 },
        // central tower of Jesus Christ
        { profile: [[0.26, 0.05], [0.78, 0.04], [0.9, 0.016], [0.9, 0.006], [0.99, 0.004]], sides: 12 },
        // four evangelists
        { profile: [[0.26, 0.03], [0.68, 0.022], [0.78, 0.004]], sides: 10, offset: [[0.07, 0.07], [0.07, 0.07]] },
        { profile: [[0.26, 0.03], [0.68, 0.022], [0.78, 0.004]], sides: 10, offset: [[-0.07, 0.07], [-0.07, 0.07]] },
        { profile: [[0.26, 0.03], [0.68, 0.022], [0.78, 0.004]], sides: 10, offset: [[0.07, -0.07], [0.07, -0.07]] },
        { profile: [[0.26, 0.03], [0.68, 0.022], [0.78, 0.004]], sides: 10, offset: [[-0.07, -0.07], [-0.07, -0.07]] },
        // Virgin Mary, behind
        { profile: [[0.26, 0.032], [0.72, 0.024], [0.8, 0.004]], sides: 10, offset: [[0, -0.12], [0, -0.12]] },
        // Nativity façade belfries
        { profile: [[0.1, 0.018], [0.5, 0.012], [0.58, 0.002]], sides: 10, offset: [[0.1, 0.2], [0.1, 0.2]] },
        { profile: [[0.1, 0.018], [0.54, 0.012], [0.62, 0.002]], sides: 10, offset: [[0.035, 0.2], [0.035, 0.2]] },
        { profile: [[0.1, 0.018], [0.54, 0.012], [0.62, 0.002]], sides: 10, offset: [[-0.035, 0.2], [-0.035, 0.2]] },
        { profile: [[0.1, 0.018], [0.5, 0.012], [0.58, 0.002]], sides: 10, offset: [[-0.1, 0.2], [-0.1, 0.2]] },
      ],
      extras: [
        { type: 'box', y: 0.9, h: 0.1, w: 0.012, d: 0.012, color: '#EDEBE6' },
        { type: 'box', y: 0.955, h: 0.012, w: 0.07, d: 0.012, color: '#EDEBE6' },
        { type: 'cone', y: 0.8, h: 0.03, r: 0.012, z: -0.12, seg: 12, color: '#F3F0E2' },
      ],
    },
  },
  {
    id: 'colonia',
    name: 'Catedral de Colônia',
    kind: 'monument',
    place: 'Colônia, Alemanha',
    region: 'europa',
    countries: ['DE'],
    total: 157,
    blurb: 'Duas torres góticas que levaram 632 anos para ficar prontas.',
    facts: [
      'A construção começou em 1248 e só terminou em 1880.',
      'De 1880 a 1884 foi a construção mais alta do mundo.',
      'São 533 degraus até o mirante da torre sul.',
    ],
    checkpoints: [
      { at: 10, name: 'Portal principal', fact: 'A fachada oeste é a maior fachada de igreja do mundo.' },
      { at: 53, name: 'Sino de São Pedro', fact: 'O “Decke Pitter” pesa 24 toneladas.' },
      { at: 97, name: 'Mirante da torre sul', fact: 'O Reno e a cidade inteira lá de cima.' },
      { at: 157, name: 'Topo das torres', fact: 'Você está no alto de uma das catedrais mais altas do mundo.' },
    ],
    shape: {
      kind: 'loft',
      color: '#7D776C',
      rough: 0.92,
      twin: 0.1,
      parts: [
        { profile: [[0, 0.088], [0.36, 0.083]], sides: 4, rot: PI / 4 },
        { profile: [[0.36, 0.075], [0.6, 0.068]], sides: 4, rot: PI / 4 },
        { profile: [[0.6, 0.052], [0.68, 0.049]], sides: 8, rot: PI / 8 },
        { profile: [[0.68, 0.047], [0.96, 0.006], [1, 0.002]], sides: 8, rot: PI / 8 },
      ],
      extras: [
        // stage pinnacles at the tower corners, then crockets climbing the openwork spires
        { type: 'ring', y: 0.36, h: 0.08, r: 0.08, n: 4, w: 0.01, of: 'cone', seg: 4, rotY: PI / 4 },
        { type: 'ring', y: 0.6, h: 0.1, r: 0.062, n: 4, w: 0.009, of: 'cone', seg: 4, rotY: PI / 4 },
        { type: 'ring', y: 0.68, h: 0.04, r: 0.05, n: 8, w: 0.005, of: 'cone', seg: 4, rotY: PI / 8 },
        { type: 'ring', y: 0.76, h: 0.022, r: 0.037, n: 8, w: 0.004, of: 'cone', seg: 4, rotY: PI / 8 },
        { type: 'ring', y: 0.84, h: 0.02, r: 0.026, n: 8, w: 0.0035, of: 'cone', seg: 4, rotY: PI / 8 },
        { type: 'ring', y: 0.91, h: 0.018, r: 0.016, n: 8, w: 0.003, of: 'cone', seg: 4, rotY: PI / 8 },
        { type: 'cyl', y: 0.98, h: 0.03, r: 0.004, seg: 6 },
        ...cologneBody(),
      ],
    },
  },
  {
    id: 'montsaintmichel',
    name: 'Mont-Saint-Michel',
    kind: 'monument',
    place: 'Normandia, França',
    region: 'europa',
    countries: ['FR'],
    total: 170,
    blurb: 'Uma abadia medieval no topo de uma ilha de pedra, cercada pela maior maré da Europa.',
    facts: [
      'A primeira igreja foi erguida no ano de 708, em homenagem ao arcanjo Miguel.',
      'As marés da baía estão entre as maiores da Europa: até 15 m de diferença.',
      'A estátua dourada de São Miguel, no alto da flecha, fica a 170 m acima do mar.',
    ],
    checkpoints: [
      { at: 8, name: 'Porta do Rei', fact: 'A entrada fortificada da vila medieval.' },
      { at: 40, name: 'Grande Rue', fact: 'A rua principal sobe em espiral pela ilha.' },
      { at: 80, name: 'Igreja da abadia', fact: 'A igreja fica no ponto mais alto da rocha.' },
      { at: 170, name: 'São Miguel no topo da flecha', fact: 'O arcanjo dourado vigia a baía.' },
    ],
    shape: {
      kind: 'loft',
      color: '#9E978A',
      rough: 0.92,
      parts: [
        { profile: MSM_ROCK, lobes: 5, lobeAmp: 0.12 },
        // church crossing tower and octagonal lantern under the spire
        { profile: [[0.54, 0.032], [0.64, 0.03]], sides: 4, rot: PI / 4 },
        { profile: [[0.64, 0.024], [0.7, 0.022]], sides: 8, rot: PI / 8 },
      ],
      extras: montSaintMichelDetail(),
    },
  },
  {
    id: 'piramidesol',
    name: 'Pirâmide do Sol',
    kind: 'monument',
    place: 'Teotihuacan, México',
    region: 'americas',
    countries: ['MX'],
    total: 65,
    blurb: 'A maior construção de Teotihuacan, a “cidade onde nascem os deuses”.',
    facts: [
      'Foi erguida por volta de 200 d.C. e tem cerca de 225 m de base.',
      'É uma das maiores pirâmides do mundo em volume.',
      'Teotihuacan é Patrimônio Mundial da UNESCO desde 1987.',
    ],
    checkpoints: [
      { at: 0, name: 'Calçada dos Mortos', fact: 'A avenida principal da cidade, com mais de 2 km.' },
      { at: 20, name: 'Primeira plataforma', fact: 'São cerca de 248 degraus até o topo.' },
      { at: 45, name: 'Terraço superior', fact: 'A Pirâmide da Lua aparece no fim da avenida.' },
      { at: 65, name: 'Topo da Pirâmide do Sol', fact: 'Onde antes havia um templo, hoje há o vale inteiro à sua volta.' },
    ],
    shape: {
      kind: 'loft',
      color: '#A98E70',
      rough: 0.95,
      parts: [{ profile: SOL_PROFILE, sides: 4, rot: PI / 4 }],
      extras: solStairs(),
    },
  },
  /* ============================ ARRANHA-CÉUS E TORRES ============================ */
  {
    id: 'eiffel',
    name: 'Torre Eiffel',
    kind: 'building',
    place: 'Paris',
    region: 'europa',
    countries: ['FR'],
    total: 330,
    blurb: 'A Dama de Ferro. Três andares, 1.665 degraus e uma das vistas mais famosas do mundo.',
    facts: [
      'Foi construída entre 1887 e 1889 para a Exposição Universal de Paris.',
      'No verão, o calor dilata o ferro e a torre cresce até 15 cm.',
      'É repintada a cada 7 anos com cerca de 60 toneladas de tinta.',
      'Deveria ser desmontada em 1909 — foi salva por servir de antena de rádio.',
    ],
    checkpoints: [
      { at: 57, name: '1º andar', fact: 'O piso de vidro do 1º andar fica 57 m acima do chão.' },
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'Curiosidade: o esqueleto da Estátua da Liberdade também é obra de Eiffel.' },
      { at: 115, name: '2º andar', fact: 'O restaurante Le Jules Verne fica aqui, a 125 m.' },
      { at: 276, name: 'Topo (3º andar)', fact: 'O escritório de Gustave Eiffel ainda está no topo.' },
      { at: 330, name: 'Ponta da antena', fact: 'Você está mais alto que a Torre Eiffel inteira!' },
    ],
    shape: {
      kind: 'loft',
      color: '#7A6553',
      metal: 0.55,
      rough: 0.55,
      wire: true,
      parts: [
        { profile: [[0, 0.05], [0.173, 0.034]], sides: 4, rot: PI / 4, offset: [[0.2, 0.2], [0.11, 0.11]] },
        { profile: [[0, 0.05], [0.173, 0.034]], sides: 4, rot: PI / 4, offset: [[-0.2, 0.2], [-0.11, 0.11]] },
        { profile: [[0, 0.05], [0.173, 0.034]], sides: 4, rot: PI / 4, offset: [[0.2, -0.2], [0.11, -0.11]] },
        { profile: [[0, 0.05], [0.173, 0.034]], sides: 4, rot: PI / 4, offset: [[-0.2, -0.2], [-0.11, -0.11]] },
        { profile: [[0.173, 0.15], [0.35, 0.08], [0.55, 0.045], [0.84, 0.02], [0.95, 0.008], [1, 0.002]], sides: 4, rot: PI / 4 },
      ],
      extras: [
        { type: 'box', y: 0.165, h: 0.018, w: 0.3, d: 0.3 },
        { type: 'box', y: 0.345, h: 0.014, w: 0.15, d: 0.15 },
        { type: 'box', y: 0.835, h: 0.012, w: 0.05, d: 0.05 },
      ],
    },
  },
  {
    id: 'burj',
    name: 'Burj Khalifa',
    kind: 'building',
    place: 'Dubai',
    region: 'asia',
    countries: ['AE'],
    total: 828,
    blurb: 'O prédio mais alto do mundo. 163 andares acima do deserto.',
    facts: [
      'É o prédio mais alto do mundo desde 2010.',
      'A planta em formato de Y foi inspirada na flor Hymenocallis.',
      'No topo, a temperatura pode ser até 6 °C mais baixa que na rua.',
      'Em dias limpos, a agulha é visível a 95 km de distância.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'Você ainda está nos primeiros andares do Burj.' },
      { at: 330, name: 'Altura da Torre Eiffel', fact: 'A Torre Eiffel inteira caberia aqui com folga.' },
      { at: 442, name: 'Andar 122 — At.mosphere', fact: 'Um restaurante a 442 m do chão.' },
      { at: 452, name: 'Andar 124 — At the Top', fact: 'O deck de observação mais visitado do prédio.' },
      { at: 555, name: 'Andar 148 — At the Top Sky', fact: 'Um dos decks de observação mais altos do mundo.' },
      { at: 585, name: 'Andar 154', fact: 'Acima daqui, só andares técnicos e a agulha de aço.' },
      { at: 828, name: 'Topo da agulha', fact: 'Você está no topo do prédio mais alto do mundo.' },
    ],
    shape: {
      kind: 'loft',
      color: '#A9BCCB',
      metal: 0.6,
      rough: 0.3,
      parts: [
        {
          profile: [
            [0, 0.1], [0.22, 0.095], [0.22, 0.082], [0.38, 0.077], [0.38, 0.066], [0.5, 0.062],
            [0.5, 0.05], [0.6, 0.046], [0.6, 0.036], [0.68, 0.032], [0.68, 0.024], [0.72, 0.02],
          ],
          lobes: 3,
          lobeAmp: 0.62,
        },
      ],
      extras: [{ type: 'cone', y: 0.72, h: 0.28, r: 0.016, seg: 8 }],
    },
  },
  {
    id: 'skytree',
    name: 'Tokyo Skytree',
    kind: 'building',
    place: 'Tóquio',
    region: 'asia',
    countries: ['JP'],
    total: 634,
    blurb: 'A torre mais alta do mundo, inspirada nas antigas pagodes japonesas.',
    facts: [
      'Foi inaugurada em 2012 como torre de transmissão.',
      '634 em japonês pode ser lido como “Mu-sa-shi”, antigo nome da região de Tóquio.',
      'Um pilar central de concreto, solto da estrutura, amortece terremotos.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'A estrutura de aço é branca “Skytree White”, um azul-anil bem claro.' },
      { at: 350, name: 'Tembo Deck', fact: 'O primeiro observatório, a 350 m.' },
      { at: 450, name: 'Tembo Galleria', fact: 'Uma rampa de vidro em espiral até 451 m.' },
      { at: 634, name: 'Topo da antena', fact: 'Você está no topo da torre mais alta do mundo.' },
    ],
    shape: {
      kind: 'loft',
      color: '#DDE5EC',
      metal: 0.4,
      rough: 0.45,
      wire: true,
      parts: [
        { profile: [[0, 0.11], [0.25, 0.065], [0.5, 0.045], [0.75, 0.03], [0.9, 0.018], [1, 0.004]], lobes: 3, lobeAmp: 0.22 },
      ],
      extras: [
        { type: 'cyl', y: 0.53, h: 0.05, r: 0.06, seg: 24 },
        { type: 'cyl', y: 0.69, h: 0.03, r: 0.042, seg: 24 },
      ],
    },
  },
  {
    id: 'shanghai',
    name: 'Shanghai Tower',
    kind: 'building',
    place: 'Xangai',
    region: 'asia',
    countries: ['CN'],
    total: 632,
    blurb: 'Uma espiral de vidro que gira 120° do chão ao topo.',
    facts: [
      'É o prédio mais alto da China, concluído em 2015.',
      'A torção de 120° reduz em cerca de 24% a força do vento.',
      'Seus elevadores estão entre os mais rápidos do mundo, a mais de 70 km/h.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'A torre tem uma pele dupla de vidro, com jardins entre as camadas.' },
      { at: 330, name: 'Altura da Torre Eiffel', fact: 'Nove zonas verticais funcionam como bairros, cada uma com seu jardim.' },
      { at: 546, name: 'Andar 118 — Top of Shanghai', fact: 'O observatório mais alto da China.' },
      { at: 632, name: 'Coroa da torre', fact: 'Você está no topo da China.' },
    ],
    shape: {
      kind: 'loft',
      color: '#9FC2C4',
      metal: 0.6,
      rough: 0.28,
      parts: [{ profile: [[0, 0.1], [0.94, 0.056], [0.94, 0.05], [1, 0.042]], lobes: 3, lobeAmp: 0.14, twist: (2 * PI) / 3 }],
    },
  },
  {
    id: 'cntower',
    name: 'CN Tower',
    kind: 'building',
    place: 'Toronto',
    region: 'americas',
    countries: ['CA'],
    total: 553,
    blurb: 'Por 32 anos, a estrutura independente mais alta do mundo.',
    facts: [
      'Foi concluída em 1976 e tem 553,3 m.',
      'Tem 1.776 degraus — usados em corridas beneficentes todo ano.',
      'No EdgeWalk, visitantes caminham presos por cabos do lado de fora, a 356 m.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'Os elevadores de vidro sobem a 22 km/h.' },
      { at: 342, name: 'Piso de vidro', fact: 'Um piso transparente a 342 m do chão.' },
      { at: 356, name: 'EdgeWalk', fact: 'A caminhada externa mais alta do mundo.' },
      { at: 447, name: 'SkyPod', fact: 'Em dias limpos dá para ver as Cataratas do Niágara.' },
      { at: 553, name: 'Topo da antena', fact: 'Você conquistou a CN Tower.' },
    ],
    shape: {
      kind: 'loft',
      color: '#CFC9C0',
      rough: 0.8,
      parts: [
        { profile: [[0, 0.09], [0.08, 0.05], [0.4, 0.03], [0.62, 0.022]], lobes: 3, lobeAmp: 0.55 },
        { profile: [[0.62, 0.02], [0.84, 0.014]], sides: 12 },
      ],
      extras: [
        { type: 'cyl', y: 0.6, h: 0.05, r: 0.085, seg: 28 },
        { type: 'cyl', y: 0.808, h: 0.018, r: 0.032, seg: 20 },
        { type: 'cone', y: 0.84, h: 0.16, r: 0.009, seg: 8 },
      ],
    },
  },
  {
    id: 'onewtc',
    name: 'One World Trade Center',
    kind: 'building',
    place: 'Nova York',
    region: 'americas',
    countries: ['US'],
    total: 541,
    blurb: '1.776 pés de altura, em homenagem ao ano da independência americana.',
    facts: [
      'Foi inaugurado em 2014 e é o prédio mais alto do Ocidente.',
      'A planta é quadrada na base e no topo, girada 45° — formando oito triângulos.',
      'O observatório One World fica entre os andares 100 e 102.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'A base tem 61 m de lado, como as Torres Gêmeas.' },
      { at: 330, name: 'Altura da Torre Eiffel', fact: 'Os elevadores sobem 102 andares em menos de um minuto.' },
      { at: 386, name: 'One World Observatory', fact: 'Uma vista de 360° de Nova York.' },
      { at: 417, name: 'Telhado', fact: 'A altura do telhado iguala a da antiga Torre Sul.' },
      { at: 541, name: 'Topo da antena', fact: '1.776 pés. Você chegou lá.' },
    ],
    shape: {
      kind: 'loft',
      color: '#9DB0C0',
      metal: 0.65,
      rough: 0.25,
      parts: [
        { profile: [[0, 0.11], [0.05, 0.11]], sides: 4, rot: PI / 4 },
        { profile: [[0.05, 0.11], [0.77, 0.078]], sides: 4, rot: PI / 4, twist: PI / 4 },
      ],
      extras: [
        { type: 'cyl', y: 0.77, h: 0.012, r: 0.035, seg: 16 },
        { type: 'cone', y: 0.78, h: 0.22, r: 0.006, seg: 6 },
      ],
    },
  },
  {
    id: 'taipei101',
    name: 'Taipei 101',
    kind: 'building',
    place: 'Taipé',
    region: 'asia',
    countries: ['TW'],
    total: 508,
    blurb: 'Um bambu gigante de oito segmentos — o número da sorte na cultura chinesa.',
    facts: [
      'Foi o prédio mais alto do mundo de 2004 a 2010.',
      'Uma esfera de aço de 660 toneladas, entre os andares 87 e 92, amortece ventos e terremotos.',
      'Os 8 segmentos têm 8 andares cada.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'O pódio abriga um enorme shopping center.' },
      { at: 330, name: 'Altura da Torre Eiffel', fact: 'A queima de fogos de Ano-Novo sai das laterais do prédio.' },
      { at: 382, name: 'Observatório (andar 89)', fact: 'Daqui se vê o amortecedor gigante dourado.' },
      { at: 391, name: 'Deck externo (andar 91)', fact: 'O deck ao ar livre, aberto em dias calmos.' },
      { at: 508, name: 'Topo da agulha', fact: 'Você conquistou o Taipei 101.' },
    ],
    shape: {
      kind: 'loft',
      color: '#8FB3A8',
      metal: 0.55,
      rough: 0.3,
      parts: [
        {
          profile: [
            [0, 0.13], [0.2, 0.085],
            [0.2, 0.07], [0.275, 0.088], [0.275, 0.07], [0.35, 0.088], [0.35, 0.07], [0.425, 0.088],
            [0.425, 0.07], [0.5, 0.088], [0.5, 0.07], [0.575, 0.088], [0.575, 0.07], [0.65, 0.088],
            [0.65, 0.07], [0.725, 0.088], [0.725, 0.07], [0.8, 0.088],
            [0.8, 0.05], [0.84, 0.04],
          ],
          sides: 4,
          rot: PI / 4,
        },
      ],
      extras: [{ type: 'cone', y: 0.84, h: 0.16, r: 0.01, seg: 8 }],
    },
  },
  {
    id: 'petronas',
    name: 'Torres Petronas',
    kind: 'building',
    place: 'Kuala Lumpur',
    region: 'asia',
    countries: ['MY'],
    total: 452,
    blurb: 'As torres gêmeas mais altas do mundo, ligadas por uma ponte no céu.',
    facts: [
      'Foram as mais altas do mundo de 1998 a 2004.',
      'A planta é uma estrela de oito pontas, padrão clássico da arte islâmica.',
      'A ponte entre as torres fica nos andares 41 e 42 e não é presa de forma rígida.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'Cada torre tem 88 andares.' },
      { at: 170, name: 'Skybridge', fact: 'A ponte de dois andares desliza para acompanhar o balanço das torres.' },
      { at: 330, name: 'Altura da Torre Eiffel', fact: 'Fachada de aço inoxidável e vidro.' },
      { at: 370, name: 'Observatório (andar 86)', fact: 'A melhor vista de Kuala Lumpur.' },
      { at: 452, name: 'Topo das agulhas', fact: 'Você conquistou as Torres Petronas.' },
    ],
    shape: {
      kind: 'loft',
      color: '#C3CAD2',
      metal: 0.75,
      rough: 0.22,
      twin: 0.15,
      parts: [
        {
          profile: [
            [0, 0.068], [0.55, 0.068], [0.55, 0.058], [0.64, 0.056], [0.64, 0.048], [0.71, 0.046],
            [0.71, 0.038], [0.78, 0.034], [0.78, 0.024], [0.83, 0.02],
          ],
          lobes: 8,
          lobeAmp: 0.16,
        },
      ],
      extras: [
        { type: 'cone', y: 0.83, h: 0.17, r: 0.008, seg: 8 },
        { type: 'box', y: 0.37, h: 0.02, w: 0.2, d: 0.03 },
      ],
    },
  },
  {
    id: 'empire',
    name: 'Empire State Building',
    kind: 'building',
    place: 'Nova York',
    region: 'americas',
    countries: ['US'],
    total: 443,
    blurb: 'O ícone art déco de Nova York, construído em apenas 410 dias.',
    facts: [
      'Foi inaugurado em 1931, depois de só 410 dias de obra.',
      'A corrida anual Run-Up sobe 1.576 degraus até o 86º andar.',
      'Foi o prédio mais alto do mundo por quase 40 anos.',
    ],
    checkpoints: [
      { at: 93, name: 'Altura da Estátua da Liberdade', fact: 'As fachadas são de calcário de Indiana.' },
      { at: 320, name: 'Observatório do 86º andar', fact: 'O deck aberto mais famoso de Nova York.' },
      { at: 330, name: 'Altura da Torre Eiffel', fact: 'Você já passou da altura da Torre Eiffel.' },
      { at: 373, name: '102º andar', fact: 'O mastro foi pensado originalmente para ancorar dirigíveis.' },
      { at: 443, name: 'Topo da antena', fact: 'Você conquistou o Empire State.' },
    ],
    shape: {
      kind: 'loft',
      color: '#CFC3AE',
      rough: 0.75,
      parts: [
        { profile: [[0, 0.13], [0.05, 0.13]], sides: 4, rot: PI / 4, aspect: 1.4 },
        { profile: [[0.05, 0.1], [0.14, 0.1]], sides: 4, rot: PI / 4, aspect: 1.35 },
        { profile: [[0.14, 0.085], [0.6, 0.082]], sides: 4, rot: PI / 4, aspect: 1.3 },
        { profile: [[0.6, 0.07], [0.68, 0.066]], sides: 4, rot: PI / 4, aspect: 1.2 },
        { profile: [[0.68, 0.055], [0.72, 0.05]], sides: 4, rot: PI / 4, aspect: 1.1 },
        { profile: [[0.72, 0.03], [0.84, 0.018]], sides: 8 },
      ],
      extras: [{ type: 'cone', y: 0.84, h: 0.16, r: 0.006, seg: 6 }],
    },
  },
  /* ============================ TRAVESSIAS ============================ */
  {
    id: 'goldengate',
    name: 'Ponte Golden Gate',
    kind: 'crossing',
    place: 'São Francisco',
    region: 'americas',
    countries: ['US'],
    total: 2737,
    blurb: 'Atravesse a ponte mais fotografada do mundo de ponta a ponta.',
    facts: [
      'Foi inaugurada em 1937 e tem 2.737 m de comprimento.',
      'A cor oficial se chama “International Orange”.',
      'Suas torres têm 227 m acima da água.',
    ],
    checkpoints: [
      { at: 600, name: 'Torre Sul', fact: 'A neblina costuma esconder o topo das torres.' },
      { at: 1370, name: 'Meio do vão', fact: 'O vão central tem 1.280 m entre as torres.' },
      { at: 1880, name: 'Torre Norte', fact: 'Os cabos principais têm mais de 27 mil fios de aço cada.' },
      { at: 2737, name: 'Vista Point', fact: 'Você atravessou a Golden Gate!' },
    ],
    shape: { kind: 'bridge', variant: 'suspension' },
  },
  {
    id: 'rioniteroi',
    name: 'Ponte Rio–Niterói',
    kind: 'crossing',
    place: 'Rio de Janeiro',
    region: 'brasil',
    countries: ['BR'],
    total: 13290,
    blurb: '13,3 km sobre a Baía de Guanabara.',
    facts: [
      'Foi inaugurada em 1974 e tem 13,29 km de extensão.',
      'O vão central tem 300 m e 72 m de altura para a passagem de navios.',
      'Cerca de 150 mil veículos cruzam a ponte por dia.',
    ],
    checkpoints: [
      { at: 3000, name: 'Ilha do Mocanguê', fact: 'A ponte passa por cima de uma base naval.' },
      { at: 6650, name: 'Vão central', fact: 'O ponto mais alto da ponte, 72 m acima da água.' },
      { at: 10000, name: 'Reta final', fact: 'Niterói já aparece no horizonte.' },
      { at: 13290, name: 'Niterói', fact: 'Você atravessou a Baía de Guanabara!' },
    ],
    shape: { kind: 'bridge', variant: 'beam' },
  },
  {
    id: 'trilhainca',
    name: 'Trilha Inca',
    kind: 'crossing',
    place: 'Peru',
    region: 'americas',
    countries: ['PE'],
    total: 42000,
    blurb: 'Quatro dias de caminhada pelos Andes até chegar a Machu Picchu pela Porta do Sol.',
    facts: [
      'A trilha clássica tem cerca de 42 km.',
      'O ponto mais alto é o Passo da Mulher Morta, a 4.215 m.',
      'Machu Picchu foi construída por volta de 1450 e redescoberta para o mundo em 1911.',
    ],
    checkpoints: [
      { at: 0, name: 'Km 82 — Piscacucho', fact: 'O controle de entrada da trilha.' },
      { at: 12000, name: 'Wayllabamba', fact: 'A última vila habitada da trilha.' },
      { at: 16500, name: 'Passo da Mulher Morta', fact: 'O ponto mais alto, a 4.215 m.' },
      { at: 26000, name: 'Sayacmarca', fact: 'Ruínas incas penduradas num penhasco.' },
      { at: 37000, name: 'Wiñay Wayna', fact: '“Eternamente jovem”: terraços sobre o rio Urubamba.' },
      { at: 40500, name: 'Inti Punku — Porta do Sol', fact: 'O primeiro olhar sobre Machu Picchu.' },
      { at: 42000, name: 'Machu Picchu', fact: 'Você chegou à cidade perdida dos incas.' },
    ],
    shape: { kind: 'trail', seed: 4, end: 'ruins', palette: 'andes' },
  },
  {
    id: 'maratona',
    name: 'Maratona → Atenas',
    kind: 'crossing',
    place: 'Grécia',
    region: 'europa',
    countries: ['GR'],
    total: 42195,
    blurb: 'O percurso original da lenda: de Maratona até o Estádio Panatenaico.',
    facts: [
      'Diz a lenda que Fidípides correu até Atenas em 490 a.C. para anunciar a vitória.',
      'Os 42,195 km vieram da Olimpíada de Londres, em 1908.',
      'O Estádio Panatenaico é inteiro de mármore.',
    ],
    checkpoints: [
      { at: 0, name: 'Maratona', fact: 'A largada fica perto do túmulo dos atenienses.' },
      { at: 10000, name: 'Km 10', fact: 'A estrada começa a subir em direção a Atenas.' },
      { at: 21097, name: 'Meia maratona', fact: 'Metade do caminho!' },
      { at: 30000, name: 'Km 30 — “O Muro”', fact: 'É aqui que muitos maratonistas sentem o cansaço bater.' },
      { at: 40000, name: 'Km 40', fact: 'A descida final até o centro de Atenas.' },
      { at: 42195, name: 'Estádio Panatenaico', fact: 'Você completou a maratona original.' },
    ],
    shape: { kind: 'trail', seed: 11, end: 'stadium', palette: 'mediterranean' },
  },
  {
    id: 'santiago',
    name: 'Caminho de Santiago',
    kind: 'crossing',
    place: 'França · Espanha',
    region: 'europa',
    countries: ['ES', 'FR'],
    total: 780000,
    blurb: 'O Caminho Francês: ≈ 780 km de peregrinação até Santiago de Compostela.',
    facts: [
      'A concha de vieira é o símbolo dos peregrinos.',
      'Para receber a Compostela, é preciso caminhar pelo menos os últimos 100 km.',
      'Peregrinos percorrem o caminho desde a Idade Média.',
    ],
    checkpoints: [
      { at: 0, name: 'Saint-Jean-Pied-de-Port', fact: 'A largada clássica, na França.' },
      { at: 25000, name: 'Roncesvalles', fact: 'Depois de atravessar os Pireneus.' },
      { at: 68000, name: 'Pamplona', fact: 'A cidade da Festa de São Firmino.' },
      { at: 175000, name: 'Logroño', fact: 'Terra dos vinhos da Rioja.' },
      { at: 285000, name: 'Burgos', fact: 'Uma catedral gótica gigantesca.' },
      { at: 465000, name: 'León', fact: 'Os vitrais da catedral de León são famosos.' },
      { at: 665000, name: 'Sarria', fact: 'Os últimos 100 km: o caminho fica cheio de novos peregrinos.' },
      { at: 780000, name: 'Santiago de Compostela', fact: 'Bom caminho! Você chegou à Praça do Obradoiro.' },
    ],
    shape: { kind: 'trail', seed: 23, end: 'cathedral', palette: 'meseta' },
  },
  /* ============================ TEMPORADAS (exclusivos, ver data/seasons.ts) ============================ */
  {
    id: 'denali',
    name: 'Denali',
    kind: 'mountain',
    place: 'Alasca, EUA',
    region: 'americas',
    countries: ['US'],
    season: 'denali',
    total: 6190,
    blurb: 'O gigante gelado do Alasca, a montanha mais alta da América do Norte.',
    facts: [
      'Com 6.190 m, é o ponto mais alto da América do Norte.',
      'Da base ao topo, sobe cerca de 5.500 m — mais que o Everest visto do acampamento base.',
      'O nome Denali vem da língua koyukon e significa “o alto”.',
    ],
    checkpoints: [
      { at: 105, name: 'Talkeetna', fact: 'Os pequenos aviões que levam à geleira decolam daqui.' },
      { at: 2200, name: 'Kahiltna Base Camp', fact: 'Uma pista de pouso sobre a geleira.' },
      { at: 4330, name: 'Acampamento 14.000 pés', fact: 'Uma cidade de barracas no meio do gelo.' },
      { at: 5240, name: 'High Camp', fact: 'O último acampamento, exposto ao vento.' },
      { at: 5550, name: 'Denali Pass', fact: 'O colo entre os dois cumes da montanha.' },
      { at: 6190, name: 'Cume do Denali', fact: 'Você está no teto da América do Norte.' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 111, snow: 0.28, rough: 0.3, palette: 'alpine' },
  },
  {
    id: 'ojosdelsalado',
    name: 'Ojos del Salado',
    kind: 'mountain',
    place: 'Atacama · Catamarca',
    region: 'americas',
    countries: ['CL', 'AR'],
    season: 'andes',
    total: 6893,
    blurb: 'O vulcão mais alto do mundo, na fronteira entre o Chile e a Argentina.',
    facts: [
      'Com 6.893 m, é o vulcão mais alto da Terra e a segunda montanha das Américas.',
      'Na encosta fica um dos lagos mais altos do planeta, perto de 6.400 m.',
      'O deserto do Atacama em volta é um dos lugares mais secos do mundo.',
    ],
    checkpoints: [
      { at: 4300, name: 'Laguna Verde', fact: 'Uma lagoa turquesa com águas termais na beira.' },
      { at: 5260, name: 'Refúgio Atacama', fact: 'Contêineres pintados de laranja no meio do deserto.' },
      { at: 5830, name: 'Refúgio Tejos', fact: 'O acampamento de ataque ao cume.' },
      { at: 6500, name: 'Cratera', fact: 'Fumarolas e gelo dentro do vulcão.' },
      { at: 6893, name: 'Cume do Ojos del Salado', fact: 'Uma escalada final de pedra até o vulcão mais alto do mundo.' },
    ],
    shape: { kind: 'mountain', style: 'volcano', seed: 113, snow: 0.86, rough: 0.16, palette: 'desert' },
  },
  {
    id: 'eiger',
    name: 'Eiger',
    kind: 'mountain',
    place: 'Alpes Berneses, Suíça',
    region: 'europa',
    countries: ['CH'],
    season: 'alpes',
    total: 3967,
    blurb: 'A montanha da temida face norte, o “Mordwand”, sobre a vila de Grindelwald.',
    facts: [
      'A face norte tem cerca de 1.800 m de paredão e só foi escalada em 1938.',
      'A primeira ascensão do cume foi em 1858.',
      'Um trem de cremalheira atravessa a montanha por dentro até o Jungfraujoch.',
    ],
    checkpoints: [
      { at: 1034, name: 'Grindelwald', fact: 'A vila aos pés da face norte.' },
      { at: 2061, name: 'Kleine Scheidegg', fact: 'O colo de onde se vê a Mordwand de frente.' },
      { at: 2320, name: 'Eigergletscher', fact: 'A estação onde o trem entra na montanha.' },
      { at: 3355, name: 'Cabana Mittellegi', fact: 'Uma cabana equilibrada na aresta nordeste.' },
      { at: 3967, name: 'Cume do Eiger', fact: 'O Mönch e a Jungfrau logo ao lado.' },
    ],
    shape: { kind: 'mountain', style: 'horn', seed: 117, snow: 0.55, rough: 0.34, palette: 'alpine' },
  },
  {
    id: 'elbrus',
    name: 'Elbrus',
    kind: 'mountain',
    place: 'Cáucaso',
    region: 'europa',
    countries: [],
    season: 'caucaso',
    total: 5642,
    blurb: 'Um vulcão adormecido de dois cumes, o ponto mais alto do Cáucaso.',
    facts: [
      'O cume oeste tem 5.642 m; o leste, 5.621 m.',
      'É um dos Sete Cumes, na lista dos montanhistas como teto da Europa.',
      'É coberto por mais de 20 geleiras.',
    ],
    checkpoints: [
      { at: 2350, name: 'Azau', fact: 'A base dos teleféricos, no vale do Baksan.' },
      { at: 3800, name: 'Garabashi', fact: 'Os famosos “barris”, abrigos em forma de tanque.' },
      { at: 4700, name: 'Rochas Pastukhov', fact: 'Um ponto de aclimatação na encosta de neve.' },
      { at: 5300, name: 'A Sela', fact: 'O vale entre os dois cumes.' },
      { at: 5642, name: 'Cume oeste', fact: 'O ponto mais alto do Cáucaso.' },
    ],
    shape: { kind: 'mountain', style: 'massif', seed: 119, snow: 0.38, rough: 0.2, palette: 'alpine' },
  },
];

export const LANDMARK_BY_ID: Record<string, Landmark> = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));

export function getLandmark(id: string | null | undefined): Landmark | undefined {
  return id ? LANDMARK_BY_ID[id] : undefined;
}

/** Everything in the regular list (season exclusives are reached through their season). */
export const CATALOG: Landmark[] = LANDMARKS.filter((l) => !l.season);

export const kindLabel = (k: Landmark['kind']) => t(`landmarks.kind.${k}`);

export const regionLabel = (r: Landmark['region']) => t(`landmarks.region.${r}`);
