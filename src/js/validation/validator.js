import { CATALOG, SOLID_IDS } from '../data/catalog.js';
import { createSolid, surfaceArea, signedVolume } from '../geometry/solids.js';
import { totalArea, volume, faceArea } from '../math/formulas.js';
import { dot, sub, cross, distance, length } from '../geometry/vec3.js';

// Compara dois números com tolerância relativa.
const close = (x, y, tol = 1e-9) => Math.abs(x - y) <= tol * Math.max(1, Math.abs(x), Math.abs(y));

/**
 * Valida um sólido de Platão para uma aresta `a`.
 * Retorna { id, a, ok, checks: [{ name, ok, detail }] }.
 */
export function validateSolid(id, a = 1) {
  const def = CATALOG[id];
  const exp = def.expected;
  const s = createSolid(id, a);
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  // 1. Contagens
  check('Número de vértices', s.vertices.length === exp.V, `obtido ${s.vertices.length}, esperado ${exp.V}`);
  check('Número de arestas', s.edges.length === exp.E, `obtido ${s.edges.length}, esperado ${exp.E}`);
  check('Número de faces', s.faces.length === exp.F, `obtido ${s.faces.length}, esperado ${exp.F}`);

  // 2. Teorema de Euler
  const euler = s.vertices.length - s.edges.length + s.faces.length;
  check('Teorema de Euler (V − E + F = 2)', euler === 2, `V − E + F = ${euler}`);

  // 3. Arestas
  check(
    'Todas as arestas medem a',
    s.edges.every((e) => close(e.length, a)),
    `aresta pedida = ${a}`
  );
  check(
    'Cada aresta pertence a exatamente 2 faces',
    s.edges.every((e) => e.faces.length === 2),
    ''
  );

  // 4. Faces regulares
  check(
    `Todas as faces têm ${exp.faceSides} lados`,
    s.faces.every((f) => f.sides === exp.faceSides),
    ''
  );
  check(
    'Lados de cada face têm o mesmo comprimento',
    s.faces.every((f) => f.edges.every((eid) => close(s.edges[eid].length, a))),
    ''
  );
  check(
    'Área de cada face confere com a fórmula',
    s.faces.every((f) => close(f.area, faceArea(id, a))),
    `esperada ${faceArea(id, a).toFixed(6)}`
  );

  // 5. Vértices
  check(
    `Cada vértice tem grau ${exp.vertexDegree}`,
    s.vertices.every((v) => v.degree === exp.vertexDegree && v.faces.length === exp.vertexDegree),
    ''
  );
  check(
    'Todos os vértices ficam à mesma distância do centro',
    s.vertices.every((v) => close(length(v.position), s.circumradius)),
    `raio circunscrito = ${s.circumradius.toFixed(6)}`
  );

  // 6. Orientação das faces (essencial para o desenho e para o volume)
  check(
    'Normais apontam para fora',
    s.faces.every((f) => dot(f.normal, f.centroid) > 0),
    ''
  );
  check(
    'Vértices de cada face estão em sentido anti-horário visto de fora',
    s.faces.every((f) => {
      const [i, j, k] = f.triangles[0];
      const p = s.vertices[i].position;
      const n = cross(sub(s.vertices[j].position, p), sub(s.vertices[k].position, p));
      return dot(n, f.normal) > 0;
    }),
    ''
  );

  // 7. Área e volume: geometria versus fórmula fechada
  const areaGeo = surfaceArea(s);
  const areaFormula = totalArea(id, a);
  check('Área total confere com a fórmula', close(areaGeo, areaFormula), `geometria ${areaGeo.toFixed(6)}, fórmula ${areaFormula.toFixed(6)}`);

  const volGeo = signedVolume(s);
  const volFormula = volume(id, a);
  check('Volume confere com a fórmula', close(volGeo, volFormula), `geometria ${volGeo.toFixed(6)}, fórmula ${volFormula.toFixed(6)}`);
  check('Volume é positivo', volGeo > 0, '');

  // 8. Escala: área cresce com a², volume com a³
  if (a !== 1) {
    const u = createSolid(id, 1);
    check('Área escala com a²', close(areaGeo, surfaceArea(u) * a * a), '');
    check('Volume escala com a³', close(volGeo, signedVolume(u) * a * a * a), '');
  }

  // 9. Distância entre vértices vizinhos nas faces (confere a ordem dos vértices)
  check(
    'Vértices consecutivos de cada face estão ligados por aresta',
    s.faces.every((f) =>
      f.vertices.every((v, k) => close(distance(s.vertices[v].position, s.vertices[f.vertices[(k + 1) % f.vertices.length]].position), a))
    ),
    ''
  );

  return { id, a, ok: checks.every((c) => c.ok), checks };
}

/** Valida os cinco sólidos para uma lista de tamanhos de aresta. */
export function validateAll(edgeLengths = [1, 2.5]) {
  const results = [];
  for (const id of SOLID_IDS) for (const a of edgeLengths) results.push(validateSolid(id, a));
  return results;
}