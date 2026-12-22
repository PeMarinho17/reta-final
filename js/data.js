// Conteúdo do jogo: equipes, pilotos, pistas e fichas técnicas. Tudo inventado.

export const TEAMS = [
  { id: 'vertice', name: 'Vértice', main: '#d81e1e', second: '#f4f4f2', detail: '#1b1b1d' },
  { id: 'boreal', name: 'Boreal', main: '#0fa3a3', second: '#f2f5f4', detail: '#103a3c' },
  { id: 'tamoio', name: 'Tamoio', main: '#f2c40f', second: '#12633a', detail: '#13241a' },
  { id: 'kasai', name: 'Kasai', main: '#f2641a', second: '#18181b', detail: '#f4f1ea' },
  { id: 'lumen', name: 'Lúmen', main: '#f3f4f6', second: '#1d46d8', detail: '#15203f' },
  { id: 'ardosia', name: 'Ardósia', main: '#3a3d45', second: '#e0338a', detail: '#e8e8ec' },
  // pinturas de prêmio: só o jogador usa
  { id: 'aurora', name: 'Aurora', main: '#5b2bd9', second: '#21e6c1', detail: '#12102e', prize: true },
  { id: 'mata', name: 'Mata', main: '#1f6b3a', second: '#d8f04a', detail: '#0d2415', prize: true },
  { id: 'ouro', name: 'Ouro', main: '#d9a520', second: '#161616', detail: '#fff3cf', prize: true },
];

// team = índice em TEAMS. O piloto 0 de cada equipe cede a vaga ao jogador.
export const DRIVERS = [
  { name: 'Caio Valença', code: 'VAL', team: 0, skill: 0.92 },
  { name: 'Nina Okoro', code: 'OKO', team: 0, skill: 1.0 },
  { name: 'Lars Vinter', code: 'VIN', team: 1, skill: 0.78 },
  { name: 'Teo Marquetti', code: 'MAR', team: 1, skill: 0.55 },
  { name: 'Inês Duarte', code: 'DUA', team: 2, skill: 0.85 },
  { name: 'Kofi Mensah', code: 'MEN', team: 2, skill: 0.4 },
  { name: 'Yuki Arada', code: 'ARA', team: 3, skill: 0.96 },
  { name: 'Bruno Sarmento', code: 'SAR', team: 3, skill: 0.62 },
  { name: 'Maya Lindholm', code: 'LIN', team: 4, skill: 0.7 },
  { name: 'Élio Fontes', code: 'FON', team: 4, skill: 0.3 },
  { name: 'Rafa Quintela', code: 'QUI', team: 5, skill: 0.48 },
  { name: 'Zara Haddad', code: 'HAD', team: 5, skill: 0.2 },
];

export const POINTS = [25, 20, 16, 13, 11, 9, 7, 5, 4, 3, 2, 1];

// Física em unidades SI. lat = aceleração lateral máxima; latV cresce com v² (pressão aerodinâmica).
export const SPECS = {
  formula: {
    vmax: 92, a0: 14.5, power: 700, brake: 19, brakeV: 0.0034, lat: 17, latV: 0.002,
    minRadius: 9, steerRate: 5.5, yawRate: 10, slip: 13, len: 5.3, wid: 1.95, gears: 8,
    wallCrash: 24, turbo: 1.32,
  },
  moto: {
    vmax: 95, a0: 12, power: 640, brake: 14.5, brakeV: 0.0011, lat: 15, latV: 0.0006,
    minRadius: 8, steerRate: 4.2, yawRate: 7.5, slip: 15, len: 2.15, wid: 0.85, gears: 6,
    wallCrash: 10, turbo: 1.32,
  },
};

export const LEVELS = [
  { id: 'facil', name: 'Fácil', base: 0.80, span: 0.09, rubber: 0.05 },
  { id: 'medio', name: 'Médio', base: 0.875, span: 0.075, rubber: 0.03 },
  { id: 'dificil', name: 'Difícil', base: 0.935, span: 0.06, rubber: 0.012 },
  { id: 'lenda', name: 'Lenda', base: 0.975, span: 0.05, rubber: 0.008 },
  { id: 'adapta', name: 'Adaptável', base: 0.85, span: 0.08, rubber: 0.03 }, // a base muda com os seus resultados
];

// Pneus: aderência, voltas que aguenta e quanto perde no fim.
export const TYRES = [
  { name: 'Macio', g: 1.025, life: 3.6 }, { name: 'Médio', g: 1, life: 6.5 }, { name: 'Duro', g: 0.985, life: 12 },
];

export const LAP_OPTIONS = [2, 3, 5, 8];

// pts: [x, z, altura?]; a largada fica em pts[0] e a pista segue a ordem dos pontos.
export const TRACKS = [
  {
    id: 'baia', cat: 'formula', name: 'Baía Dourada', place: 'Rua à beira-mar, pôr do sol', length: 3900, width: 15,
    note: 'Muros colados e uma reta longa na orla.', grip: 1, style: 'street', theme: 'baia',
    pts: [[0, 0], [250, 0], [430, -8], [476, -58], [446, -112], [495, -172], [565, -245], [530, -330], [425, -325], [335, -290], [282, -345], [330, -430], [325, -520], [220, -555], [60, -505], [-40, -410], [-160, -380], [-300, -420], [-415, -340], [-405, -210], [-310, -130], [-335, -40], [-200, 0]],
  },
  {
    id: 'serra', cat: 'formula', name: 'Serra da Chuva', place: 'Mata fechada, chuva forte', length: 4300, width: 15,
    note: 'Molhada: freie antes e abra a curva.', grip: 0.86, style: 'circuit', theme: 'serra',
    pts: [[0, 0, 0], [220, 15, 3], [370, -30, 10], [415, -150, 18], [520, -250, 25], [680, -245, 24], [850, -290, 19], [893, -345, 15], [850, -400, 12], [735, -405, 9], [640, -490, 6], [500, -470, 9], [370, -490, 14], [290, -600, 18], [140, -640, 16], [10, -560, 10], [30, -430, 8], [140, -350, 10], [125, -235, 8], [-20, -215, 5], [-150, -300, 4], [-300, -250, 3], [-330, -105, 1], [-200, -10, 0]],
  },
  {
    id: 'neon', cat: 'formula', name: 'Porto Néon', place: 'Centro da cidade, noite', length: 4000, width: 15,
    note: 'Esquinas de 90 graus sob os refletores.', grip: 1, style: 'street', theme: 'neon',
    pts: [[0, 0], [290, 0], [345, -12], [362, -62], [362, -190], [380, -245], [430, -262], [570, -262], [622, -280], [636, -330], [636, -470], [618, -520], [565, -536], [380, -536], [330, -520], [312, -470], [300, -370], [250, -325], [110, -325], [66, -345], [50, -400], [50, -520], [20, -575], [-40, -590], [-190, -590], [-235, -570], [-250, -520], [-235, -300], [-265, -250], [-380, -215], [-408, -180], [-412, -60], [-385, -12], [-320, 0], [-150, 0]],
  },
  {
    id: 'enseada', cat: 'moto', name: 'Enseada Clara', place: 'Litoral, meio-dia', length: 3700, width: 13.5,
    note: 'Curvas longas, ritmo solto. Boa para começar.', grip: 1, style: 'circuit', theme: 'enseada',
    pts: [[0, 0, 0], [240, 5, 1], [430, -50, 4], [560, -180, 8], [520, -325, 10], [395, -365, 8], [285, -290, 6], [165, -265, 7], [90, -355, 10], [160, -470, 13], [110, -590, 14], [-50, -620, 12], [-175, -540, 9], [-180, -405, 7], [-290, -310, 6], [-430, -335, 7], [-540, -240, 6], [-490, -110, 3], [-350, -60, 1], [-190, -10, 0]],
  },
  {
    id: 'dunas', cat: 'moto', name: 'Dunas Vermelhas', place: 'Deserto, fim de tarde', length: 4300, width: 14.5,
    note: 'Reta enorme: use o vácuo e o turbo.', grip: 1, style: 'circuit', theme: 'dunas',
    pts: [[0, 0, 0], [350, 0, 0], [600, -10, 3], [705, -90, 6], [645, -190, 8], [490, -200, 7], [385, -270, 5], [430, -380, 4], [570, -430, 7], [600, -550, 10], [480, -625, 11], [280, -600, 8], [150, -500, 4], [40, -400, 2], [-100, -425, 4], [-190, -520, 8], [-330, -545, 10], [-425, -440, 8], [-380, -315, 5], [-255, -250, 3], [-250, -155, 2], [-365, -110, 1], [-380, -20, 0], [-250, 5, 0]],
  },
  {
    id: 'pico', cat: 'moto', name: 'Pico Branco', place: 'Serra nevada, manhã', length: 4100, width: 13.5,
    note: 'Sobe, desce e tem grampos fechados.', grip: 0.96, style: 'circuit', theme: 'pico',
    pts: [[0, 0, 0], [260, 0, 5], [385, -50, 12], [375, -160, 20], [240, -190, 26], [85, -180, 32], [15, -250, 38], [90, -325, 42], [260, -310, 45], [400, -330, 47], [465, -425, 45], [390, -520, 40], [240, -500, 36], [100, -455, 34], [-40, -490, 31], [-130, -600, 27], [-260, -615, 22], [-345, -520, 18], [-285, -400, 14], [-165, -330, 12], [-185, -225, 10], [-320, -190, 7], [-420, -110, 4], [-365, -10, 1], [-190, 0, 0]],
  },
];

export const byCat = (cat) => TRACKS.filter((t) => t.cat === cat);
