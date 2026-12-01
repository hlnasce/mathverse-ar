/**
 * Planificação dos sólidos.
 *
 * A árvore geradora escolhe as arestas que mantêm as faces conectadas.
 * unfoldSolid posiciona as faces no plano preservando os comprimentos das arestas.
 */

export function buildSpanningTree(solid, root = 0, pick = () => 0) {
  const faceCount = solid.faces.length;

  if (!Number.isInteger(root) || root < 0 || root >= faceCount) {
    throw new RangeError(`Face raiz inválida: ${root}`);
  }

  const visited = new Set([root]);
  const frontier = [];
  const links = [];

  const addToFrontier = (faceId) => {
    for (const neighbor of solid.faces[faceId].neighbors) {
      if (!visited.has(neighbor.face)) {
        frontier.push({
          face: neighbor.face,
          parent: faceId,
          edge: neighbor.edge,
        });
      }
    }
  };

  addToFrontier(root);

  while (frontier.length > 0) {
    const index = pick(frontier.length);

    if (!Number.isInteger(index) || index < 0 || index >= frontier.length) {
      throw new RangeError(`Índice de escolha inválido: ${index}`);
    }

    const [candidate] = frontier.splice(index, 1);

    if (visited.has(candidate.face)) continue;

    visited.add(candidate.face);
    links.push(candidate);
    addToFrontier(candidate.face);
  }

  if (links.length !== faceCount - 1) {
    throw new Error('As faces do sólido não formam um grafo conectado.');
  }

  const glued = new Set(links.map((link) => link.edge));
  const cut = solid.edges
    .map((edge) => edge.id)
    .filter((id) => !glued.has(id));

  return { root, links, glued: [...glued], cut };
}

function cross2(a, b, point) {
  return (b[0] - a[0]) * (point[1] - a[1]) -
    (b[1] - a[1]) * (point[0] - a[0]);
}

function averagePoint(points) {
  const sum = points.reduce(
    (result, point) => [result[0] + point[0], result[1] + point[1]],
    [0, 0]
  );

  return [sum[0] / points.length, sum[1] / points.length];
}

/**
 * Constrói um polígono regular percorrendo os vértices da face em sua ordem.
 * turnSign escolhe de que lado da aresta ficará o polígono: 1 ou -1.
 */
function regularPolygonFromEdge(
  vertexIds,
  startVertex,
  endVertex,
  startPoint,
  endPoint,
  sideLength,
  turnSign
) {
  const count = vertexIds.length;
  const startIndex = vertexIds.indexOf(startVertex);

  if (startIndex < 0 || vertexIds[(startIndex + 1) % count] !== endVertex) {
    throw new Error('A aresta não corresponde à ordem dos vértices da face.');
  }

  const points = new Array(count);
  points[startIndex] = startPoint;
  points[(startIndex + 1) % count] = endPoint;

  const turn = turnSign * (2 * Math.PI / count);
  let angle = Math.atan2(
    endPoint[1] - startPoint[1],
    endPoint[0] - startPoint[0]
  );
  let previous = endPoint;

  for (let step = 2; step < count; step++) {
    angle += turn;
    const next = [
      previous[0] + sideLength * Math.cos(angle),
      previous[1] + sideLength * Math.sin(angle),
    ];

    points[(startIndex + step) % count] = next;
    previous = next;
  }

  return points;
}

function pointsForFace(face, vertexIds, points) {
  return new Map(vertexIds.map((vertexId, index) => [vertexId, points[index]]));
}

/**
 * Desdobra todas as faces do sólido no plano.
 *
 * As coordenadas retornadas são relativas ao plano e não incluem escala de tela.
 */
export function unfoldSolid(solid, root = 0, pick = () => 0) {
  const tree = buildSpanningTree(solid, root, pick);
  const placed = new Map();
  const rootFace = solid.faces[root];

  if (rootFace.vertices.length < 3) {
    throw new Error(`A face ${root} não é um polígono válido.`);
  }

  const rootStart = rootFace.vertices[0];
  const rootEnd = rootFace.vertices[1];
  const rootEdgeId = rootFace.edges[0];
  const rootEdge = solid.edges[rootEdgeId];

  if (
    !rootEdge ||
    !rootEdge.vertices.includes(rootStart) ||
    !rootEdge.vertices.includes(rootEnd)
  ) {
    throw new Error(`Não foi possível identificar a primeira aresta da face ${root}.`);
  }

  const rootPoints = regularPolygonFromEdge(
    rootFace.vertices,
    rootStart,
    rootEnd,
    [0, 0],
    [rootEdge.length, 0],
    rootEdge.length,
    1
  );

  placed.set(root, pointsForFace(rootFace, rootFace.vertices, rootPoints));

  for (const link of tree.links) {
    const parentFace = solid.faces[link.parent];
    const childFace = solid.faces[link.face];
    const edge = solid.edges[link.edge];

    if (!parentFace.edges.includes(link.edge)) {
      throw new Error(`A face pai não contém a aresta ${link.edge}.`);
    }

    if (!childFace.edges.includes(link.edge)) {
      throw new Error(`A face filha não contém a aresta ${link.edge}.`);
    }

    const [vertexA, vertexB] = edge.vertices;
    const parentCoordinates = placed.get(link.parent);

    if (!parentCoordinates?.has(vertexA) || !parentCoordinates.has(vertexB)) {
      throw new Error(`Não foi possível localizar a aresta ${link.edge} na face pai.`);
    }

    const parentPointA = parentCoordinates.get(vertexA);
    const parentPointB = parentCoordinates.get(vertexB);
    const parentCenter = averagePoint([...parentCoordinates.values()]);

    const childIndexA = childFace.vertices.indexOf(vertexA);
    const childFollowsAtoB =
      childFace.vertices[(childIndexA + 1) % childFace.vertices.length] === vertexB;

    const startVertex = childFollowsAtoB ? vertexA : vertexB;
    const endVertex = childFollowsAtoB ? vertexB : vertexA;
    const startPoint = childFollowsAtoB ? parentPointA : parentPointB;
    const endPoint = childFollowsAtoB ? parentPointB : parentPointA;

    // Use a mesma orientação da aresta empregada para testar a face filha.
    const parentSide = cross2(startPoint, endPoint, parentCenter);

    const candidates = [1, -1].map((turnSign) =>
      regularPolygonFromEdge(
        childFace.vertices,
        startVertex,
        endVertex,
        startPoint,
        endPoint,
        edge.length,
        turnSign
      )
    );

    const oppositeCandidate = candidates.find((candidate) => {
      const center = averagePoint(candidate);
      return cross2(startPoint, endPoint, center) * parentSide < 0;
    });

    if (!oppositeCandidate) {
      throw new Error(`Não foi possível posicionar a face ${link.face}.`);
    }

    placed.set(
      link.face,
      pointsForFace(childFace, childFace.vertices, oppositeCandidate)
    );
  }

  const faces = solid.faces.map((face) => {
    const coordinates = placed.get(face.id);

    if (!coordinates) {
      throw new Error(`A face ${face.id} não recebeu coordenadas 2D.`);
    }

    const vertices = face.vertices.map((id) => {
      const [x, y] = coordinates.get(id);
      return { id, x, y };
    });

    return {
      id: face.id,
      vertices,
      polygon: vertices.map(({ x, y }) => [x, y]),
    };
  });

  return { ...tree, faces };
}