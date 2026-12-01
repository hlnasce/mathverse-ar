import { SOLID_IDS } from '../src/js/data/catalog.js';
import { createSolid } from '../src/js/geometry/solids.js';
import { buildSpanningTree } from '../src/js/geometry/unfold.js';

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

// Gerador de números "aleatórios" repetível, para o teste dar sempre o mesmo resultado.
function makePicker(seed) {
  let x = seed;
  return (size) => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x % size;
  };
}

function checkTree(label, solid, tree) {
  const F = solid.faces.length;
  const E = solid.edges.length;

  report(tree.links.length === F - 1, `${label}: tem F - 1 ligações`, `${tree.links.length} contra ${F - 1}`);
  report(tree.glued.length === F - 1, `${label}: tem F - 1 arestas coladas`);
  report(tree.cut.length === E - (F - 1), `${label}: tem E - (F - 1) arestas cortadas`);

  const all = new Set([...tree.glued, ...tree.cut]);
  report(all.size === E && tree.glued.length + tree.cut.length === E, `${label}: coladas e cortadas cobrem todas as arestas sem repetir`);

  const seen = new Set([tree.root]);
  let order = true;
  let real = true;
  for (const l of tree.links) {
    if (!seen.has(l.parent) || seen.has(l.face)) order = false;
    const parentHasIt = solid.faces[l.parent].neighbors.some((n) => n.face === l.face && n.edge === l.edge);
    const edgeHasBoth = solid.edges[l.edge].faces.includes(l.parent) && solid.edges[l.edge].faces.includes(l.face);
    if (!parentHasIt || !edgeHasBoth) real = false;
    seen.add(l.face);
  }
  report(order, `${label}: cada face aparece uma vez e depois do seu pai`);
  report(real, `${label}: cada ligação usa uma aresta real compartilhada pelas duas faces`);
  report(seen.size === F, `${label}: todas as faces estão conectadas`);
}

const expected = {
  tetrahedron: { glued: 3, cut: 3 },
  cube: { glued: 5, cut: 7 },
  octahedron: { glued: 7, cut: 5 },
  dodecahedron: { glued: 11, cut: 19 },
  icosahedron: { glued: 19, cut: 11 },
};

console.log('Árvore geradora das faces');

for (const id of SOLID_IDS) {
  const solid = createSolid(id, 1);
  const F = solid.faces.length;

  const base = buildSpanningTree(solid, 0);
  report(base.glued.length === expected[id].glued, `${id}: ${expected[id].glued} arestas coladas`, `${base.glued.length}`);
  report(base.cut.length === expected[id].cut, `${id}: ${expected[id].cut} arestas cortadas`, `${base.cut.length}`);

  let count = 0;
  for (let root = 0; root < F; root++) {
    checkTree(`${id} raiz ${root} (largura)`, solid, buildSpanningTree(solid, root));
    for (let s = 1; s <= 5; s++) {
      checkTree(`${id} raiz ${root} (sorteio ${s})`, solid, buildSpanningTree(solid, root, makePicker(s * 7919 + root)));
      count += 1;
    }
  }
  console.log(`OK?    ${id}: ${F} raízes testadas, ${count} árvores sorteadas`);

  report(throws(() => buildSpanningTree(solid, -1)), `${id}: rejeita raiz negativa`);
  report(throws(() => buildSpanningTree(solid, F)), `${id}: rejeita raiz fora do intervalo`);
}

console.log(`\n${total - failed} de ${total} verificações passaram.`);
if (failed > 0) {
  console.log(`${failed} falharam.`);
  process.exit(1);
}
console.log('Todos os testes da árvore geradora passaram.');