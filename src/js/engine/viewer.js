import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Motor gráfico. Só desenha a estrutura produzida por geometry/solids.js.
 * Usa um único renderer (um único contexto WebGL), economizando memória em celulares.
 */
export class SolidViewer {
  static isSupported() {
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(3, 5, 4);
    const fill = new THREE.DirectionalLight(0xffffff, 0.45);
    fill.position.set(-4, -2, -3);
    this.scene.add(key, fill);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.autoRotateSpeed = 1.6;
    this.controls.addEventListener('start', () => { this._pristine = false; });

    this.materials = {
      face: new THREE.MeshStandardMaterial({
        color: '#2dd4bf', roughness: 0.45, metalness: 0.1,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      }),
      edge: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.2 }),
      vertex: new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35, metalness: 0.2 }),
      // Materiais do destaque (elemento selecionado).
      hlFace: new THREE.MeshBasicMaterial({
        color: '#f472b6',
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }),
      hlEdge: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
      hlVertex: new THREE.MeshBasicMaterial({ color: '#ef4444' }),
    };

    this.group = new THREE.Group();
    this.layers = { faces: new THREE.Group(), edges: new THREE.Group(), vertices: new THREE.Group() };
    this.highlight = new THREE.Group();
    this.group.add(this.layers.faces, this.layers.edges, this.layers.vertices, this.highlight);
    this.scene.add(this.group);

    this.state = {
      color: '#2dd4bf', transparent: false,
      faces: true, edges: true, vertices: false, autoRotate: false,
    };

    this._geometries = [];
    this._radius = 1;
    this._pristine = true;
    this._running = false;
    this._container = null;
    this._raf = 0;

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._onVisibility = () => {
      if (document.hidden) this._stopLoop();
      else if (this._container) this._startLoop();
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this.onPick = null; // função que o app define para receber o toque
    this.selection = null; // elemento selecionado: { type, id } ou null
    this._solid = null;
    this._triFace = [];
    this._raycaster = new THREE.Raycaster();
    this._down = null;
    this._onPointerDown = (e) => {
      if (e.button !== 0) return;
      if (this._down) { this._down.cancel = true; return; } // segundo dedo: é pinça
      this._down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, cancel: false };
    };
    this._onPointerUp = (e) => {
      const d = this._down;
      if (!d || d.id !== e.pointerId) return;
      this._down = null;
      const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      if (d.cancel || moved > 8 || performance.now() - d.t > 600) return; // arrasto, pinça ou toque longo
      const result = this.pick(e.clientX, e.clientY, e.pointerType !== 'mouse');
      this.select(result);
      if (this.onPick) this.onPick(result);
    };
    this._onPointerCancel = () => { this._down = null; };
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this._onPointerDown);
    el.addEventListener('pointerup', this._onPointerUp);
    el.addEventListener('pointercancel', this._onPointerCancel);

    this._applyState();
  }

  get canvas() { return this.renderer.domElement; }

  mount(container) {
    this._container = container;
    container.querySelectorAll('.viewer-fallback').forEach((n) => n.remove());
    container.appendChild(this.renderer.domElement);
    this._resizeObserver.disconnect();
    this._resizeObserver.observe(container);
    this.resize();
    this._startLoop();
  }

  unmount() {
    this._stopLoop();
    this._resizeObserver.disconnect();
    this.renderer.domElement.remove();
    this._container = null;
  }

  resize() {
    if (!this._container) return;
    const w = this._container.clientWidth;
    const h = this._container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this._pristine) this.resetView();
  }

  setSolid(solid) {
    this._disposeContent();
    this._build(solid);
    this._radius = solid.circumradius;
    this.resetView();
  }

  setOptions(partial) {
    Object.assign(this.state, partial);
    this._applyState();
  }

  resetView() {
    this._pristine = true;
    const dist = this._fitDistance();
    const dir = new THREE.Vector3(0.9, 0.7, 1.1).normalize();
    this.camera.position.copy(dir.multiplyScalar(dist));
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = this._radius * 1.3;
    this.controls.maxDistance = this._radius * 10;
    this.camera.lookAt(0, 0, 0);
    this.controls.update();
  }

  // Alternativa aos gestos: gira a câmera em torno do alvo.
  nudge(dAzimuth, dPolar) {
    const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dAzimuth;
    sph.phi = THREE.MathUtils.clamp(sph.phi + dPolar, 0.05, Math.PI - 0.05);
    offset.setFromSpherical(sph);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
    this._pristine = false;
  }

  // Alternativa aos gestos: aproxima ou afasta (factor < 1 aproxima).
  zoom(factor) {
    const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    const d = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    offset.setLength(d);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this._pristine = false;
  }

  // Descobre o que está sob o toque: vértice, aresta, face, ou null (espaço vazio).
  pick(clientX, clientY, touch = true) {
    const solid = this._solid;
    if (!solid) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    this.camera.updateMatrixWorld();

    // Face atingida pelo raio: também diz o que está na frente do sólido.
    let faceId = null;
    let faceDist = Infinity;
    if (this.layers.faces.visible) {
      const ndc = new THREE.Vector2((px / rect.width) * 2 - 1, -(py / rect.height) * 2 + 1);
      this._raycaster.setFromCamera(ndc, this.camera);
      const hit = this._raycaster.intersectObjects(this.layers.faces.children, false)[0];
      if (hit) {
        faceId = this._triFace[hit.faceIndex];
        faceDist = hit.distance;
      }
    }

    const hidesBack = this.layers.faces.visible && !this.state.transparent;
    const tol = solid.edgeLength * 0.3;
    const cam = this.camera.position;
    const isFront = (d) => !hidesBack || faceDist === Infinity || d <= faceDist + tol;
    const project = (p) => {
      const v = p.clone().project(this.camera);
      return new THREE.Vector2(((v.x + 1) / 2) * rect.width, ((1 - v.y) / 2) * rect.height);
    };
    const touchPt = new THREE.Vector2(px, py);

    // 1) Vértice mais próximo do toque.
    if (this.layers.vertices.visible) {
      let best = null;
      let bestD = touch ? 24 : 12;
      for (const v of solid.vertices) {
        const p = new THREE.Vector3(...v.position);
        const d = project(p).distanceTo(touchPt);
        if (d < bestD && isFront(cam.distanceTo(p))) {
          best = v.id;
          bestD = d;
        }
      }
      if (best !== null) return { type: 'vertex', id: best };
    }

    // 2) Aresta mais próxima do toque.
    if (this.layers.edges.visible) {
      let best = null;
      let bestD = touch ? 16 : 8;
      for (const e of solid.edges) {
        const p3 = new THREE.Vector3(...solid.vertices[e.vertices[0]].position);
        const q3 = new THREE.Vector3(...solid.vertices[e.vertices[1]].position);
        const a = project(p3);
        const ab = project(q3).sub(a);
        const len2 = ab.lengthSq();
        const t = len2 ? THREE.MathUtils.clamp(touchPt.clone().sub(a).dot(ab) / len2, 0, 1) : 0;
        const d = a.clone().add(ab.multiplyScalar(t)).distanceTo(touchPt);
        if (d < bestD && isFront(cam.distanceTo(p3.clone().lerp(q3, t)))) {
          best = e.id;
          bestD = d;
        }
      }
      if (best !== null) return { type: 'edge', id: best };
    }

    // 3) Face.
    if (faceId !== null) return { type: 'face', id: faceId };
    return null;
  }

  // Destaca o elemento escolhido. select(null) remove o destaque.
  select(sel) {
    this.clearSelection();
    const solid = this._solid;
    if (!sel || !solid) return;
    const a = solid.edgeLength;
    let mesh = null;

    if (sel.type === 'face') {
      const face = solid.faces[sel.id];
      if (!face) return;
      const off = a * 0.006; // levanta um pouco para não brigar com a face de baixo
      const pos = [];
      for (const tri of face.triangles) {
        for (const vi of tri) {
          const p = solid.vertices[vi].position;
          pos.push(
            p[0] + face.normal[0] * off,
            p[1] + face.normal[1] * off,
            p[2] + face.normal[2] * off,
          );
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      mesh = new THREE.Mesh(geo, this.materials.hlFace);
    } else if (sel.type === 'edge') {
      const e = solid.edges[sel.id];
      if (!e) return;
      const p = new THREE.Vector3(...solid.vertices[e.vertices[0]].position);
      const q = new THREE.Vector3(...solid.vertices[e.vertices[1]].position);
      const dir = q.clone().sub(p);
      const len = dir.length();
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(a * 0.035, a * 0.035, 1, 12, 1), this.materials.hlEdge);
      mesh.position.copy(p).add(q).multiplyScalar(0.5);
      mesh.scale.set(1, len, 1);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    } else if (sel.type === 'vertex') {
      const v = solid.vertices[sel.id];
      if (!v) return;
      mesh = new THREE.Mesh(new THREE.SphereGeometry(a * 0.07, 20, 14), this.materials.hlVertex);
      mesh.position.set(...v.position);
    }

    if (!mesh) return;
    this.highlight.add(mesh);
    this.selection = { type: sel.type, id: sel.id };
  }

  clearSelection() {
    for (const child of [...this.highlight.children]) {
      this.highlight.remove(child);
      child.geometry.dispose();
    }
    this.selection = null;
  }

  dispose() {
    this.unmount();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this._onPointerDown);
    el.removeEventListener('pointerup', this._onPointerUp);
    el.removeEventListener('pointercancel', this._onPointerCancel);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._disposeContent();
    Object.values(this.materials).forEach((m) => m.dispose());
    this.controls.dispose();
    this.renderer.dispose();
  }

  /* ---------------- internos ---------------- */

  _fitDistance() {
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    return (this._radius / Math.sin(Math.min(vfov, hfov) / 2)) * 1.1;
  }

  _applyState() {
    const s = this.state;
    const m = this.materials.face;
    m.color.set(s.color);
    m.transparent = s.transparent;
    m.opacity = s.transparent ? 0.35 : 1;
    m.depthWrite = !s.transparent;
    m.side = s.transparent ? THREE.DoubleSide : THREE.FrontSide;
    m.needsUpdate = true;
    this.layers.faces.visible = s.faces;
    this.layers.edges.visible = s.edges;
    this.layers.vertices.visible = s.vertices;
    this.controls.autoRotate = s.autoRotate;
  }

  _build(solid) {
    const a = solid.edgeLength;
    this._solid = solid;
    this._triFace = [];

    // Faces: normais explícitas por face (sombreamento plano correto).
    const positions = [];
    const normals = [];
    for (const face of solid.faces) {
      for (const tri of face.triangles) {
        this._triFace.push(face.id);
        for (const vi of tri) {
          positions.push(...solid.vertices[vi].position);
          normals.push(...face.normal);
        }
      }
    }
    const faceGeo = new THREE.BufferGeometry();
    faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    faceGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    this._geometries.push(faceGeo);
    this.layers.faces.add(new THREE.Mesh(faceGeo, this.materials.face));

    // Arestas: cilindros finos, pois linhas WebGL têm espessura fixa de 1 px.
    const tubeGeo = new THREE.CylinderGeometry(a * 0.016, a * 0.016, 1, 10, 1);
    this._geometries.push(tubeGeo);
    const up = new THREE.Vector3(0, 1, 0);
    for (const e of solid.edges) {
      const p = new THREE.Vector3(...solid.vertices[e.vertices[0]].position);
      const q = new THREE.Vector3(...solid.vertices[e.vertices[1]].position);
      const dir = q.clone().sub(p);
      const len = dir.length();
      const mesh = new THREE.Mesh(tubeGeo, this.materials.edge);
      mesh.position.copy(p).add(q).multiplyScalar(0.5);
      mesh.scale.set(1, len, 1);
      mesh.quaternion.setFromUnitVectors(up, dir.normalize());
      this.layers.edges.add(mesh);
    }

    // Vértices: esferas.
    const sphereGeo = new THREE.SphereGeometry(a * 0.04, 16, 12);
    this._geometries.push(sphereGeo);
    for (const v of solid.vertices) {
      const mesh = new THREE.Mesh(sphereGeo, this.materials.vertex);
      mesh.position.set(...v.position);
      this.layers.vertices.add(mesh);
    }
  }

  _disposeContent() {
    this.clearSelection();
    for (const layer of Object.values(this.layers)) layer.clear();
    this._geometries.forEach((g) => g.dispose());
    this._geometries = [];
  }

  _startLoop() {
    if (this._running) return;
    this._running = true;
    const tick = () => {
      if (!this._running) return;
      this._raf = requestAnimationFrame(tick);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  _stopLoop() {
    this._running = false;
    cancelAnimationFrame(this._raf);
  }
}