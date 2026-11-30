// Fórmulas fechadas em função da aresta a.  Área = coef · a²,  Volume = coef · a³.
const S2 = Math.SQRT2;
const S3 = Math.sqrt(3);
const S5 = Math.sqrt(5);

export const FORMULAS = Object.freeze({
  tetrahedron: {
    areaCoef: S3,
    volumeCoef: 1 / (6 * S2),
    faceAreaCoef: S3 / 4,
    areaText: 'A = √3 · a²',
    volumeText: 'V = a³ / (6√2)',
  },
  cube: {
    areaCoef: 6,
    volumeCoef: 1,
    faceAreaCoef: 1,
    areaText: 'A = 6 · a²',
    volumeText: 'V = a³',
  },
  octahedron: {
    areaCoef: 2 * S3,
    volumeCoef: S2 / 3,
    faceAreaCoef: S3 / 4,
    areaText: 'A = 2√3 · a²',
    volumeText: 'V = √2 · a³ / 3',
  },
  dodecahedron: {
    areaCoef: 3 * Math.sqrt(25 + 10 * S5),
    volumeCoef: (15 + 7 * S5) / 4,
    faceAreaCoef: Math.sqrt(25 + 10 * S5) / 4,
    areaText: 'A = 3√(25 + 10√5) · a²',
    volumeText: 'V = (15 + 7√5) · a³ / 4',
  },
  icosahedron: {
    areaCoef: 5 * S3,
    volumeCoef: (5 * (3 + S5)) / 12,
    faceAreaCoef: S3 / 4,
    areaText: 'A = 5√3 · a²',
    volumeText: 'V = 5(3 + √5) · a³ / 12',
  },
});

function get(id, a) {
  const f = FORMULAS[id];
  if (!f) throw new Error(`Sólido desconhecido: ${id}`);
  if (!Number.isFinite(a) || a <= 0) throw new RangeError('A aresta deve ser um número positivo.');
  return f;
}

export const totalArea = (id, a) => get(id, a).areaCoef * a * a;
export const volume = (id, a) => get(id, a).volumeCoef * a * a * a;
export const faceArea = (id, a) => get(id, a).faceAreaCoef * a * a;