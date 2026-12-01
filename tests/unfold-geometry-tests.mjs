import assert from 'node:assert/strict';
import { createSolid } from '../src/js/geometry/solids.js';
import { unfoldSolid } from '../src/js/geometry/unfold.js';

const SOLIDS = ['tetrahedron', 'cube', 'octahedron', 'dodecahedron', 'icosahedron'];
const EPS = 1e-8;
let checks = 0;

function close(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) < EPS,
    `${message}: esperado ${expected}, recebido ${actual}`
  );
  checks++;
}

for (const id of SOLIDS) {
  const solid = createSolid(id, 1);
  const result = unfoldSolid(solid);

  assert.equal(result.faces.length, solid.faces.length, `${id}: quantidade de faces`);
  checks++;

  const flatFaces = new Map(result.faces.map((face) => [face.id, face]));

  for (const face of result.faces) {
    for (const vertex of face.vertices) {
      assert.ok(Number.isFinite(vertex.x) && Number.isFinite(vertex.y),
        `${id}: coordenada inválida na face ${face.id}`);
      checks++;
    }

    const sourceFace = solid.faces[face.id];

    for (let i = 0; i < sourceFace.vertices.length; i++) {
      const vertexA = face.vertices[i];
      const vertexB = face.vertices[(i + 1) % face.vertices.length];
      const edge = solid.edges[sourceFace.edges[i]];
      const flatLength = Math.hypot(vertexB.x - vertexA.x, vertexB.y - vertexA.y);

      close(flatLength, edge.length, `${id}: comprimento da aresta ${edge.id}`);
    }
  }

  for (const link of result.links) {
    const edge = solid.edges[link.edge];
    const parent = new Map(flatFaces.get(link.parent).vertices.map((v) => [v.id, v]));
    const child = new Map(flatFaces.get(link.face).vertices.map((v) => [v.id, v]));

    for (const vertexId of edge.vertices) {
      close(parent.get(vertexId).x, child.get(vertexId).x,
        `${id}: coordenada x do vértice ${vertexId} na aresta colada`);
      close(parent.get(vertexId).y, child.get(vertexId).y,
        `${id}: coordenada y do vértice ${vertexId} na aresta colada`);
    }
  }

  console.log(`OK ${id}: coordenadas e arestas preservadas`);
}

console.log(`\n${checks} verificações geométricas passaram.`);