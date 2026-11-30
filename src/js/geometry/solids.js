import { CATALOG } from '../data/catalog.js';
import { add, sub, scale, dot, cross, length, distance, normalize, centroid } from './vec3.js';

const EPS = 1e-9;

/* ------------------------------------------------------------------ */
/* Construção da topologia a partir dos vértices (aresta canônica = 1) */
/* ------------------------------------------------------------------ */

// Faces = planos de suporte do fecho convexo: todo vértice fica de um mesmo lado.
function findFaces(points) {
  const n = points.length;
  const found = new Map();
  for (let i = 0; i < n - 2; i++) {
    for (let j = i + 1; j < n - 1; j++) {
      for (let k = j + 1; k < n; k++) {
        const c = cross(sub(points[j], points[i]), sub(points[k], points[i]));
        const len = length(c);
        if (len < EPS) continue; // pontos colineares
        let normal = scale(c, 1 / len);
        const d = dot(normal, points[i]);
        let above = false;
        let below = false;
        const onPlane = [];
        for (let m = 0; m < n; m++) {
          const s = dot(normal, points[m]) - d;
          if (s > EPS) above = true;
          else if (s < -EPS) below = true;
          else onPlane.push(m);
        }
        if (above && below) continue; // não é plano de suporte
        if (above) normal = scale(normal, -1); // normal apontando para fora
        const key = onPlane.join(',');
        if (!found.has(key)) found.set(key, { indices: onPlane, normal });
      }
    }
  }
  return [...found.values()];
}

// Ordena os vértices da face em sentido anti-horário, visto de fora (de ponta da normal).
function orderFace(points, indices, normal) {
  const c = centroid(indices.map((i) => points[i]));
  const u = normalize(sub(points[indices[0]], c));
  const w = cross(normal, u);
  return indices
    .map((i) => {
      const r = sub(points[i], c);
      return { i, angle: Math.atan2(dot(r, w), dot(r, u)) };
    })
    .sort((p, q) => p.angle - q.angle)
    .map((p) => p.i);
}

const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

function buildTopology(id) {
  const def = CATALOG[id];
  if (!def) throw new Error(`Sólido desconhecido: ${id}`);
  const points = def.canonicalVertices();

  // Arestas: pares de vértices à distância mínima.
  let minD = Infinity;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) minD = Math.min(minD, distance(points[i], points[j]));

  const edges = [];
  const edgeIndex = new Map();
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (Math.abs(distance(points[i], points[j]) - minD) < EPS) {
        edgeIndex.set(edgeKey(i, j), edges.length);
        edges.push({ id: edges.length, vertices: [i, j], faces: [] });
      }
    }
  }

  const faces = findFaces(points).map((f, id) => ({
    id,
    vertices: orderFace(points, f.indices, f.normal),
    normal: f.normal,
    edges: [],
    neighbors: [],
  }));

  // faces[f].edges[k] liga vertices[k] a vertices[k+1].
  for (const face of faces) {
    const m = face.vertices.length;
    for (let k = 0; k < m; k++) {
      const a = face.vertices[k];
      const b = face.vertices[(k + 1) % m];
      const eid = edgeIndex.get(edgeKey(a, b));
      if (eid === undefined) throw new Error(`Face ${face.id} contém um lado que não é aresta (${a},${b}).`);
      face.edges.push(eid);
      edges[eid].faces.push(face.id);
    }
  }

  const vertices = points.map((_, i) => ({ id: i, edges: [], faces: [] }));
  for (const e of edges) for (const v of e.vertices) vertices[v].edges.push(e.id);
  for (const f of faces) for (const v of f.vertices) vertices[v].faces.push(f.id);

  // Grafo de adjacência entre faces (base do desdobramento, Etapa 3).
  for (const f of faces) {
    for (const eid of f.edges) {
      const other = edges[eid].faces.find((x) => x !== f.id);
      if (other !== undefined) f.neighbors.push({ face: other, edge: eid });
    }
  }

  return { id, points, vertices, edges, faces };
}

const topologyCache = new Map();
function getTopology(id) {
  if (!topologyCache.has(id)) topologyCache.set(id, buildTopology(id));
  return topologyCache.get(id);
}

/* ------------------------------------------------------------------ */
/* Medidas geométricas (independentes das fórmulas fechadas)           */
/* ------------------------------------------------------------------ */

export function polygonArea(points) {
  let s = [0, 0, 0];
  for (let k = 1; k < points.length - 1; k++)
    s = add(s, cross(sub(points[k], points[0]), sub(points[k + 1], points[0])));
  return length(s) / 2;
}

const SHAPE_NAMES = { 3: 'triângulo equilátero', 4: 'quadrado', 5: 'pentágono regular' };

/**
 * Cria um sólido com aresta de comprimento `a`.
 * Retorna uma estrutura consultável: vértices, arestas e faces com suas relações.
 */
export function createSolid(id, a = 1) {
  if (!Number.isFinite(a) || a <= 0) throw new RangeError('A aresta deve ser um número positivo.');
  const t = getTopology(id);
  const def = CATALOG[id];
  const pos = t.points.map((p) => scale(p, a));

  const vertices = t.vertices.map((v) => ({
    id: v.id,
    position: pos[v.id],
    edges: [...v.edges],
    faces: [...v.faces],
    degree: v.edges.length,
  }));

  const edges = t.edges.map((e) => {
    const [i, j] = e.vertices;
    return {
      id: e.id,
      vertices: [i, j],
      faces: [...e.faces],
      length: distance(pos[i], pos[j]),
      midpoint: scale(add(pos[i], pos[j]), 0.5),
    };
  });

  const faces = t.faces.map((f) => {
    const pts = f.vertices.map((i) => pos[i]);
    const triangles = [];
    for (let k = 1; k < f.vertices.length - 1; k++)
      triangles.push([f.vertices[0], f.vertices[k], f.vertices[k + 1]]);
    return {
      id: f.id,
      vertices: [...f.vertices],
      edges: [...f.edges],
      neighbors: f.neighbors.map((n) => ({ ...n })),
      normal: [...f.normal],
      sides: f.vertices.length,
      shape: SHAPE_NAMES[f.vertices.length] ?? `polígono de ${f.vertices.length} lados`,
      area: polygonArea(pts),
      centroid: centroid(pts),
      triangles,
    };
  });

  return {
    id,
    name: def.name,
    edgeLength: a,
    vertices,
    edges,
    faces,
    circumradius: length(pos[0]),
  };
}

export const surfaceArea = (solid) => solid.faces.reduce((s, f) => s + f.area, 0);

// Volume pela soma de tetraedros com vértice na origem (exige faces orientadas para fora).
export function signedVolume(solid) {
  let v = 0;
  for (const f of solid.faces)
    for (const [i, j, k] of f.triangles)
      v += dot(solid.vertices[i].position, cross(solid.vertices[j].position, solid.vertices[k].position)) / 6;
  return v;
}