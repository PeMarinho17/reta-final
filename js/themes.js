// Clima e paleta de cada pista. sun = direção do sol; as cores são sRGB.
export const THEMES = {
  baia: {
    sky: ['#3d5f9e', '#e58a6b', '#ffcf8f'], sun: [-0.72, 0.2, 0.62], sunGlow: '#ffb35c', cloud: ['#ffb48f', '#8a5f86'], cover: 0.5,
    light: ['#ffbd80', 3.3], hemi: ['#ccd0f0', '#b58a6c', 1.9], env: 0.85, fog: ['#eeb08c', 260, 1900],
    ground: ['#7f8a45', '#a08a55'], run: '#a5a09c', run2: '#aca59f', road: '#77747a', far: ['#7d6a86', '#a77f86'], snow: 9999, hills: 26, mount: 150,
    sea: { color: '#2f6f86', level: -3 }, trees: ['palm'], density: 0.9, city: 'coast', barrier: 'street', lamps: 'post', exposure: 1.0,
  },
  serra: {
    sky: ['#5d6b78', '#8b98a1', '#b6c0c4'], sun: [0.3, 0.75, 0.4], sunGlow: '#c9d2d6', cloud: ['#aab4ba', '#5b6670'], cover: 0.95,
    light: ['#dbe6ee', 1.15], hemi: ['#c3d0d8', '#46543e', 1.9], env: 0.9, fog: ['#a5b1b5', 60, 1000],
    ground: ['#33552c', '#456a35'], run: '#3f6b35', run2: '#8a7f6a', road: '#2f3236', far: ['#5d7370', '#829596'], snow: 9999, hills: 60, mount: 190,
    trees: ['pine', 'round', 'pine'], density: 2.2, barrier: 'rail', wet: true, rain: true, exposure: 1.0,
  },
  neon: {
    sky: ['#070a1c', '#141a3a', '#33305f'], sun: [0.35, 0.85, -0.3], sunGlow: '#1b2250', cloud: ['#2c2f5a', '#0d1026'], cover: 0.35, stars: true,
    light: ['#eef0ff', 3.4], hemi: ['#9aa4e6', '#4a4468', 2.3], env: 0.7, fog: ['#2b2752', 180, 1500],
    ground: ['#22242f', '#2b2d3a'], run: '#4b4d57', run2: '#4b4d57', road: '#63656e', far: ['#191a35', '#221f42'], snow: 9999, hills: 6, mount: 60,
    trees: ['round'], density: 0.25, city: 'tower', barrier: 'street', lamps: 'flood', night: true, exposure: 1.05,
  },
  enseada: {
    sky: ['#2472c8', '#6db4ea', '#cfe9f5'], sun: [0.5, 0.78, 0.36], sunGlow: '#ffffff', cloud: ['#ffffff', '#b8cbdc'], cover: 0.42,
    light: ['#fff4dc', 3.3], hemi: ['#bfe0ff', '#8c9a5e', 1.35], env: 0.8, fog: ['#c4dfee', 380, 2300],
    ground: ['#6d9a3c', '#8fae4d'], run: '#78a544', run2: '#d9c393', road: '#6d6e72', far: ['#6f9a7a', '#93b8b4'], snow: 9999, hills: 38, mount: 130,
    sea: { color: '#1384a8', level: -3 }, trees: ['round', 'palm', 'round'], density: 1.1, city: 'village', barrier: 'rail', exposure: 1.0,
  },
  dunas: {
    sky: ['#3a6db3', '#9fbfd0', '#f6d9a8'], sun: [-0.62, 0.42, -0.5], sunGlow: '#ffe2a6', cloud: ['#fff0dc', '#c9a891'], cover: 0.22,
    light: ['#ffdfae', 3.5], hemi: ['#c4d4ea', '#b8703f', 1.2], env: 0.75, fog: ['#ecc79a', 300, 2100],
    ground: ['#c56f3b', '#d98c4c'], run: '#cf8346', run2: '#dfa468', road: '#6a6361', far: ['#a9573a', '#c98a68'], snow: 9999, hills: 24, mount: 210, mesa: true,
    trees: ['cactus', 'rock', 'rock'], density: 0.65, barrier: 'rail', exposure: 1.0,
  },
  pico: {
    sky: ['#2b66b8', '#83b9e6', '#e3eff6'], sun: [0.6, 0.5, -0.45], sunGlow: '#fff8e6', cloud: ['#ffffff', '#b3c6da'], cover: 0.38,
    light: ['#fff0d8', 3.1], hemi: ['#cfe3fb', '#8b98a8', 1.45], env: 0.8, fog: ['#cfe0ec', 320, 3000],
    ground: ['#e6edf3', '#f5f8fb'], run: '#dfe8ef', run2: '#c3ccd2', road: '#5d6167', far: ['#5d6f86', '#7d90a6'], snow: 60, hills: 55, mount: 300,
    trees: ['snowpine', 'snowpine', 'rock'], density: 1.7, city: 'cabin', barrier: 'rail', exposure: 0.95, flakes: true,
  },
};
