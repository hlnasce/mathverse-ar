import { validateAll } from '../src/js/validation/validator.js';
import { SOLID_IDS, CATALOG } from '../src/js/data/catalog.js';
import { createSolid } from '../src/js/geometry/solids.js';
import { totalArea, volume } from '../src/js/math/formulas.js';

let total = 0;
let failed = 0;

function report(ok, name, detail = '') {
  total += 1;
  if (!ok) {
    failed += 1;
    console.log(`  FALHOU  ${name}${detail ? ' — ' + detail : ''}`);
  }
}

function throws(fn) {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

// 1. Validação completa de cada sólido, em três tamanhos de aresta
for (const result of validateAll([1, 2.5, 0.37])) {
  console.log(`${result.ok ? 'OK    ' : 'FALHOU'}  ${result.id} (a = ${result.a})  ${result.checks.length} verificações`);
  for (const c of result.checks) report(c.ok, `${result.id} a=${result.a}: ${c.name}`, c.detail);
}

// 2. Verificações extras
console.log('\nVerificações extras');

for (const id of SOLID_IDS) {
  const s = createSolid(id, 1);
  const sumSides = s.faces.reduce((acc, f) => acc + f.sides, 0);
  report(sumSides === 2 * s.edges.length, `${id}: soma dos lados das faces = 2E`, `${sumSides} contra ${2 * s.edges.length}`);
  report(
    s.faces.every((f) => f.neighbors.length === f.sides),
    `${id}: cada face tem um vizinho por lado`
  );
  report(
    s.faces.every((f) => new Set(f.neighbors.map((n) => n.face)).size === f.sides),
    `${id}: vizinhos de cada face são distintos`
  );
  report(
    s.vertices.every((v) => v.faces.length >= 3),
    `${id}: cada vértice pertence a pelo menos 3 faces`
  );
}

// Dualidade: V e F trocam de papel (cubo e octaedro; dodecaedro e icosaedro; tetraedro consigo mesmo)
const dual = [
  ['cube', 'octahedron'],
  ['dodecahedron', 'icosahedron'],
  ['tetrahedron', 'tetrahedron'],
];
for (const [p, q] of dual) {
  const a = CATALOG[p].expected;
  const b = CATALOG[q].expected;
  report(a.V === b.F && a.F === b.V && a.E === b.E, `dualidade: ${p} e ${q}`);
}

// Entradas inválidas devem ser rejeitadas
report(throws(() => createSolid('cube', 0)), 'createSolid rejeita aresta 0');
report(throws(() => createSolid('cube', -1)), 'createSolid rejeita aresta negativa');
report(throws(() => createSolid('cube', NaN)), 'createSolid rejeita NaN');
report(throws(() => createSolid('bola', 1)), 'createSolid rejeita sólido desconhecido');
report(throws(() => totalArea('cube', 0)), 'totalArea rejeita aresta 0');
report(throws(() => volume('bola', 1)), 'volume rejeita sólido desconhecido');

// Valores conhecidos para o cubo de aresta 3
report(Math.abs(totalArea('cube', 3) - 54) < 1e-9, 'cubo de aresta 3 tem área 54');
report(Math.abs(volume('cube', 3) - 27) < 1e-9, 'cubo de aresta 3 tem volume 27');

console.log(`\n${total - failed} de ${total} verificações passaram.`);
if (failed > 0) {
  console.log(`${failed} falharam.`);
  process.exit(1);
}
console.log('Todos os testes passaram.');