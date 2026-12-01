import assert from 'node:assert/strict';
import { createSolid } from '../src/js/geometry/solids.js';
import { unfoldSolid } from '../src/js/geometry/unfold.js';

const SOLIDS = ['tetrahedron', 'cube', 'octahedron', 'dodecahedron', 'icosahedron'];
const EPS = 1e-8;
let checks = 0;

function signedArea(polygon) {
  let area = 0;

  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    area += a[0] * b[1] - b[0] * a[1];
  }

  return area / 2;
}

function intersectionArea(subject, clip) {
  let output = subject;
  const orientation = signedArea(clip) >= 0 ? 1 : -1;

  for (let i = 0; i < clip.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const input = output;
    output = [];

    if (input.length === 0) break;

    const side = (p) =>
      orientation * ((b[0] - a[0]) * (p[1] - a[1]) -
        (b[1] - a[1]) * (p[0] - a[0]));

    const intersect = (p, q) => {
      const dx1 = q[0] - p[0];
      const dy1 = q[1] - p[1];
      const dx2 = b[0] - a[0];
      const dy2 = b[1] - a[1];
      const denominator = dx1 * dy2 - dy1 * dx2;

      if (Math.abs(denominator) < EPS) return q;

      const t = ((a[0] - p[0]) * dy2 - (a[1] - p[1]) * dx2) / denominator;
      return [p[0] + t * dx1, p[1] + t * dy1];
    };

    let previous = input[input.length - 1];

    for (const current of input) {
      const previousInside = side(previous) >= -EPS;
      const currentInside = side(current) >= -EPS;

      if (currentInside) {
        if (!previousInside) output.push(intersect(previous, current));
        output.push(current);
      } else if (previousInside) {
        output.push(intersect(previous, current));
      }

      previous = current;
    }
  }

  return output.length < 3 ? 0 : Math.abs(signedArea(output));
}

for (const id of SOLIDS) {
  const result = unfoldSolid(createSolid(id));
  let overlappingPairs = 0;

  for (let i = 0; i < result.faces.length; i++) {
    for (let j = i + 1; j < result.faces.length; j++) {
      const area = intersectionArea(
        result.faces[i].polygon,
        result.faces[j].polygon
      );

      checks++;
      if (area > EPS) {
        overlappingPairs++;
        console.log(
          `Sobreposição em ${id}: faces ${result.faces[i].id} e ${result.faces[j].id}, área ${area}`
        );
      }
    }
  }

  assert.equal(
    overlappingPairs,
    0,
    `${id}: foram encontradas ${overlappingPairs} sobreposições`
  );

  console.log(`OK ${id}: nenhuma sobreposição entre faces`);
}

console.log(`\n${checks} comparações de pares de faces concluídas.`);