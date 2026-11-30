// Catálogo dos cinco sólidos de Platão.
// Os vértices canônicos já têm aresta = 1 e centro na origem.
// Arestas e faces NÃO são digitadas aqui: são derivadas em geometry/solids.js.

const PHI = (1 + Math.sqrt(5)) / 2; // razão áurea

// Gera todas as combinações de sinais, sem duplicar coordenadas nulas.
function withSigns([x, y, z]) {
  const xs = x === 0 ? [0] : [-x, x];
  const ys = y === 0 ? [0] : [-y, y];
  const zs = z === 0 ? [0] : [-z, z];
  const out = [];
  for (const a of xs) for (const b of ys) for (const c of zs) out.push([a, b, c]);
  return out;
}

const scaled = (pts, k) => pts.map(([x, y, z]) => [x * k, y * k, z * k]);

export const SOLID_IDS = ['tetrahedron', 'cube', 'octahedron', 'dodecahedron', 'icosahedron'];

export const CATALOG = Object.freeze({
  tetrahedron: {
    id: 'tetrahedron',
    name: 'Tetraedro regular',
    shortName: 'Tetraedro',
    faceName: 'triângulo equilátero',
    expected: { V: 4, E: 6, F: 4, faceSides: 3, vertexDegree: 3 },
    summary: 'O mais simples dos sólidos de Platão: 4 triângulos equiláteros.',
    description:
      'Tem 4 faces triangulares equiláteras, 6 arestas e 4 vértices. Em cada vértice se encontram 3 faces. É uma pirâmide de base triangular em que todas as faces são iguais.',
    // (±1,±1,±1) com número par de sinais negativos; aresta = 2√2
    canonicalVertices: () =>
      scaled([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 1 / (2 * Math.SQRT2)),
  },
  cube: {
    id: 'cube',
    name: 'Hexaedro regular (cubo)',
    shortName: 'Cubo',
    faceName: 'quadrado',
    expected: { V: 8, E: 12, F: 6, faceSides: 4, vertexDegree: 3 },
    summary: 'O cubo: 6 quadrados iguais, 3 deles se encontrando em cada vértice.',
    description:
      'Tem 6 faces quadradas, 12 arestas e 8 vértices. Em cada vértice se encontram 3 faces. É o único sólido de Platão que preenche o espaço sem deixar vazios.',
    canonicalVertices: () => scaled(withSigns([1, 1, 1]), 0.5), // aresta = 2
  },
  octahedron: {
    id: 'octahedron',
    name: 'Octaedro regular',
    shortName: 'Octaedro',
    faceName: 'triângulo equilátero',
    expected: { V: 6, E: 12, F: 8, faceSides: 3, vertexDegree: 4 },
    summary: 'Duas pirâmides de base quadrada unidas pela base: 8 triângulos.',
    description:
      'Tem 8 faces triangulares equiláteras, 12 arestas e 6 vértices. Em cada vértice se encontram 4 faces. Seus vértices ficam sobre os três eixos, a distâncias iguais da origem.',
    canonicalVertices: () =>
      scaled(
        [...withSigns([1, 0, 0]), ...withSigns([0, 1, 0]), ...withSigns([0, 0, 1])],
        1 / Math.SQRT2 // aresta = √2
      ),
  },
  dodecahedron: {
    id: 'dodecahedron',
    name: 'Dodecaedro regular',
    shortName: 'Dodecaedro',
    faceName: 'pentágono regular',
    expected: { V: 20, E: 30, F: 12, faceSides: 5, vertexDegree: 3 },
    summary: '12 pentágonos regulares, 3 deles se encontrando em cada vértice.',
    description:
      'Tem 12 faces pentagonais regulares, 30 arestas e 20 vértices. Em cada vértice se encontram 3 faces. Suas coordenadas envolvem a razão áurea.',
    // aresta = 2/φ  ->  escala φ/2 leva a aresta a 1
    canonicalVertices: () =>
      scaled(
        [
          ...withSigns([1, 1, 1]),
          ...withSigns([0, 1 / PHI, PHI]),
          ...withSigns([1 / PHI, PHI, 0]),
          ...withSigns([PHI, 0, 1 / PHI]),
        ],
        PHI / 2
      ),
  },
  icosahedron: {
    id: 'icosahedron',
    name: 'Icosaedro regular',
    shortName: 'Icosaedro',
    faceName: 'triângulo equilátero',
    expected: { V: 12, E: 30, F: 20, faceSides: 3, vertexDegree: 5 },
    summary: '20 triângulos equiláteros, 5 deles se encontrando em cada vértice.',
    description:
      'Tem 20 faces triangulares equiláteras, 30 arestas e 12 vértices. Em cada vértice se encontram 5 faces. É o sólido de Platão com mais faces.',
    canonicalVertices: () =>
      scaled(
        [
          ...withSigns([0, 1, PHI]),
          ...withSigns([1, PHI, 0]),
          ...withSigns([PHI, 0, 1]),
        ],
        0.5 // aresta = 2
      ),
  },
});