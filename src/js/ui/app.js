import { CATALOG, SOLID_IDS } from '../data/catalog.js';
import { createSolid } from '../geometry/solids.js';
import { unfoldSolid } from '../geometry/unfold.js';
import { storage } from '../core/storage.js';
import { FORMULAS, totalArea, volume } from '../math/formulas.js';

const YEARS = [
  '6º ano', '7º ano', '8º ano', '9º ano',
  '1º ano do Ensino Médio', '2º ano do Ensino Médio', '3º ano do Ensino Médio',
];

const LEVELS = [
  { id: 'explorar', label: 'Explorar (visualizar)' },
  { id: 'investigar', label: 'Investigar (descobrir)' },
  { id: 'desafiar', label: 'Desafiar (resolver)' },
];

const COLORS = [
  { name: 'Turquesa', hex: '#2dd4bf' },
  { name: 'Laranja', hex: '#fb923c' },
  { name: 'Rosa', hex: '#f472b6' },
  { name: 'Azul', hex: '#60a5fa' },
  { name: 'Verde', hex: '#a3e635' },
  { name: 'Violeta', hex: '#a78bfa' },
];

const STEP = 0.3;
const NUDGES = {
  up: [0, STEP],
  down: [0, -STEP],
  left: [STEP, 0],
  right: [-STEP, 0],
};

const SELECTION_DEFAULT_TITLE = 'Toque no sólido';
const SELECTION_DEFAULT_TEXT = 'Toque em uma face, em uma aresta ou em um vértice para ver o que ele é.';
const SVG_NS = 'http://www.w3.org/2000/svg';

const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });

export class App {
  constructor(doc) {
    this.doc = doc;
    this.viewer = null;
    this.solid = null;
    this.selection = null;
    this.currentId = SOLID_IDS[0];
    this.color = COLORS[0].hex;
    this.year = YEARS[0];
    this.level = LEVELS[0].id;
    this.explored = new Set();
    this.lab = { faces: true, edges: true, vertices: false, transparent: false, autoRotate: false };
  }

  el(id) {
    return this.doc.getElementById(id);
  }

  async start() {
    this._loadPrefs();
    this._buildSelects();
    this._buildPicker();
    this._buildColors();
    this._bindHome();
    this._bindLab();
    this._updateProgress();
    await this._initViewer();
    this._setSolid(this.currentId);
    this._showHome();
  }

  /* ---------------- preferências salvas ---------------- */

  _loadPrefs() {
    const id = storage.get('solid', SOLID_IDS[0]);
    if (SOLID_IDS.includes(id)) this.currentId = id;

    const color = storage.get('color', COLORS[0].hex);
    if (COLORS.some((c) => c.hex === color)) this.color = color;

    const year = storage.get('year', YEARS[0]);
    if (YEARS.includes(year)) this.year = year;

    const level = storage.get('level', LEVELS[0].id);
    if (LEVELS.some((l) => l.id === level)) this.level = level;

    const explored = storage.get('explored', []);
    if (Array.isArray(explored)) explored.filter((x) => SOLID_IDS.includes(x)).forEach((x) => this.explored.add(x));
  }

  /* ---------------- visualizador ---------------- */

  async _initViewer() {
    try {
      const { SolidViewer } = await import('../engine/viewer.js');
      if (!SolidViewer.isSupported()) throw new Error('WebGL indisponível');
      this.viewer = new SolidViewer();
      this.viewer.onPick = (result) => this._onPick(result);
    } catch (err) {
      console.error('Visualização 3D indisponível:', err);
      this.viewer = null;
      for (const id of ['home-viewer', 'lab-viewer']) {
        const p = this.doc.createElement('p');
        p.className = 'viewer-fallback';
        p.textContent = 'Não foi possível carregar a visualização 3D neste aparelho. Os dados do sólido continuam disponíveis.';
        this.el(id).appendChild(p);
      }
    }
  }

  _homeOptions() {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { faces: true, edges: true, vertices: false, transparent: false, autoRotate: !reduce, color: this.color };
  }

  /* ---------------- tela inicial ---------------- */

  _buildSelects() {
    const year = this.el('select-year');
    for (const y of YEARS) year.appendChild(new Option(y, y));
    year.value = this.year;
    year.addEventListener('change', () => {
      this.year = year.value;
      storage.set('year', this.year);
    });

    const level = this.el('select-level');
    for (const l of LEVELS) level.appendChild(new Option(l.label, l.id));
    level.value = this.level;
    level.addEventListener('change', () => {
      this.level = level.value;
      storage.set('level', this.level);
    });
  }

  _buildPicker() {
    const picker = this.el('solid-picker');
    for (const id of SOLID_IDS) {
      const def = CATALOG[id];
      const btn = this.doc.createElement('button');
      btn.type = 'button';
      btn.className = 'solid-btn';
      btn.dataset.solid = id;
      btn.setAttribute('aria-pressed', 'false');

      const name = this.doc.createElement('span');
      name.textContent = def.shortName;
      const small = this.doc.createElement('small');
      small.textContent = `${def.expected.F} faces`;
      btn.append(name, small);

      btn.addEventListener('click', () => this._setSolid(id));
      picker.appendChild(btn);
    }
  }

  _bindHome() {
    this.el('btn-start').addEventListener('click', () => this._showLab());
    this.el('btn-achievements').addEventListener('click', () => {
      this.el('home-status').textContent = 'As conquistas chegam na Etapa 6.';
    });
  }

  _updateProgress() {
    const n = this.explored.size;
    this.el('progress-label').textContent = `Sólidos explorados: ${n} de ${SOLID_IDS.length}`;
    this.el('progress-bar').value = n;
  }

  _markExplored() {
    if (this.explored.has(this.currentId)) return;
    this.explored.add(this.currentId);
    storage.set('explored', [...this.explored]);
    this._updateProgress();
  }

  /* ---------------- sólido atual ---------------- */

  _setSolid(id) {
    this.currentId = id;
    this.solid = createSolid(id, 1);
    storage.set('solid', id);

    if (this.viewer) this.viewer.setSolid(this.solid);
    this.selection = null;
    this._renderSelection();

    for (const btn of this.doc.querySelectorAll('.solid-btn')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.solid === id));
    }
    this.el('home-caption').textContent = CATALOG[id].summary;

    if (this.screen === 'lab') {
      this._renderLab();
      if (!this.el('unfold-viewer').hidden) this._renderUnfolding();
    }
  }

  /* ---------------- seleção de face, aresta e vértice ---------------- */

  _onPick(result) {
    this.selection = result;
    this._renderSelection();
  }

  _clearSelection() {
    this.selection = null;
    if (this.viewer) this.viewer.select(null);
    this._renderSelection();
  }

  _renderSelection() {
    const title = this.el('selection-title');
    const text = this.el('selection-text');
    const sel = this.selection;
    const solid = this.solid;

    if (!sel || !solid) {
      title.textContent = SELECTION_DEFAULT_TITLE;
      text.textContent = SELECTION_DEFAULT_TEXT;
      return;
    }

    const a = Number(this.el('input-edge').value);
    const ok = Number.isFinite(a) && a > 0;
    const scale = ok ? a / solid.edgeLength : 0;
    const pos = (i) => solid.vertices[i].position;
    const nF = solid.faces.length;
    const nE = solid.edges.length;
    const warn = 'Digite uma medida de aresta maior que 0 para ver o valor.';

    if (sel.type === 'face') {
      const face = solid.faces[sel.id];
      if (!face) return;
      let area = 0;
      for (const tri of face.triangles) {
        const [p, q, r] = tri.map(pos);
        const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        area += Math.hypot(
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ) / 2;
      }
      area *= scale * scale;
      const sides = face.triangles.length + 2;
      const names = { 3: 'triângulo equilátero', 4: 'quadrado', 5: 'pentágono regular' };
      const shape = names[sides] || `polígono de ${sides} lados`;
      title.textContent = 'Face';
      text.textContent =
        `Formato: ${shape}, com ${sides} lados. ` +
        (ok ? `Área: ${fmt(area)}. ` : `${warn} `) +
        `Uma face é uma região plana que forma uma "parede" do sólido. ` +
        `Este sólido tem ${nF} faces iguais a esta` +
        (ok ? `, e a soma das áreas delas dá a área total: ${fmt(totalArea(this.currentId, a))}.` : '.');
    } else if (sel.type === 'edge') {
      const e = solid.edges[sel.id];
      if (!e) return;
      const p = pos(e.vertices[0]);
      const q = pos(e.vertices[1]);
      const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * scale;
      title.textContent = 'Aresta';
      text.textContent =
        (ok ? `Comprimento: ${fmt(len)}. ` : `${warn} `) +
        `Uma aresta é o segmento onde duas faces se encontram. ` +
        `Nos sólidos de Platão, as ${nE} arestas têm o mesmo comprimento.`;
    } else if (sel.type === 'vertex') {
      const edgesAt = solid.edges.filter((e) => e.vertices.includes(sel.id)).length;
      const facesAt = solid.faces.filter((f) => f.triangles.some((t) => t.includes(sel.id))).length;
      title.textContent = 'Vértice';
      text.textContent =
        `Neste vértice se encontram ${edgesAt} arestas e ${facesAt} faces. ` +
        `Um vértice é um ponto onde as arestas se encontram, ou seja, um canto do sólido.`;
    }
  }

  /* ---------------- laboratório ---------------- */

  _buildColors() {
    const box = this.doc.querySelector('.colors');
    for (const c of COLORS) {
      const btn = this.doc.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.dataset.color = c.hex;
      btn.setAttribute('aria-pressed', String(c.hex === this.color));

      const dot = this.doc.createElement('i');
      dot.style.background = c.hex;
      dot.setAttribute('aria-hidden', 'true');
      const label = this.doc.createElement('span');
      label.textContent = c.name;
      btn.append(dot, label);

      btn.addEventListener('click', () => {
        this.color = c.hex;
        storage.set('color', c.hex);
        this._syncColors();
        if (this.viewer) this.viewer.setOptions({ color: c.hex });
        this._announce(`Cor ${c.name}.`);
      });
      box.appendChild(btn);
    }
  }

  _syncColors() {
    for (const b of this.doc.querySelectorAll('.swatch')) {
      b.setAttribute('aria-pressed', String(b.dataset.color === this.color));
    }
  }

  _syncChips() {
    for (const chip of this.doc.querySelectorAll('[data-toggle]')) {
      chip.setAttribute('aria-pressed', String(Boolean(this.lab[chip.dataset.toggle])));
    }
  }

  _bindLab() {
    this.el('btn-back').addEventListener('click', () => this._showHome());
    this.el('btn-prev').addEventListener('click', () => this._step(-1));
    this.el('btn-next').addEventListener('click', () => this._step(1));
    this.el('input-edge').addEventListener('input', () => {
      this._renderFormulas();
      this._renderSelection();
    });

    this.el('btn-unfold').addEventListener('click', () => this._toggleUnfolding());

    for (const chip of this.doc.querySelectorAll('[data-toggle]')) {
      chip.addEventListener('click', () => {
        const key = chip.dataset.toggle;
        this.lab[key] = !this.lab[key];
        this._syncChips();
        if (this.viewer) this.viewer.setOptions({ [key]: this.lab[key] });
        this._announce(`${chip.textContent}: ${this.lab[key] ? 'ligado' : 'desligado'}.`);
      });
    }

    for (const btn of this.doc.querySelectorAll('[data-nudge]')) {
      btn.addEventListener('click', () => {
        const [az, pol] = NUDGES[btn.dataset.nudge];
        if (this.viewer) this.viewer.nudge(az, pol);
      });
    }

    for (const btn of this.doc.querySelectorAll('[data-zoom]')) {
      btn.addEventListener('click', () => {
        if (this.viewer) this.viewer.zoom(btn.dataset.zoom === 'in' ? 0.8 : 1.25);
      });
    }

    this.el('btn-reset').addEventListener('click', () => {
      if (this.viewer) this.viewer.resetView();
      this._announce('Visão inicial restaurada.');
    });
  }

  _toggleUnfolding() {
    const button = this.el('btn-unfold');
    const area = this.el('unfold-viewer');
    const show = area.hidden;

    area.hidden = !show;
    button.setAttribute('aria-expanded', String(show));
    button.textContent = show ? 'Ocultar planificação' : 'Mostrar planificação';

    if (show) {
      this._renderUnfolding();
      area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      this._announce('Planificação exibida.');
    } else {
      this._announce('Planificação ocultada.');
    }
  }

  _renderUnfolding() {
    const area = this.el('unfold-viewer');
    const unfolding = unfoldSolid(this.solid);
    const allPoints = unfolding.faces.flatMap((face) => face.vertices);
    const minX = Math.min(...allPoints.map((point) => point.x));
    const maxX = Math.max(...allPoints.map((point) => point.x));
    const minY = Math.min(...allPoints.map((point) => point.y));
    const maxY = Math.max(...allPoints.map((point) => point.y));
    const spanX = Math.max(maxX - minX, 1e-6);
    const spanY = Math.max(maxY - minY, 1e-6);
    const pad = Math.max(spanX, spanY) * 0.08;
    const width = spanX + pad * 2;
    const height = spanY + pad * 2;

    const svg = this.doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `${minX - pad} ${-maxY - pad} ${width} ${height}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Planificação de ${CATALOG[this.currentId].name}`);

    const background = this.doc.createElementNS(SVG_NS, 'rect');
    background.setAttribute('x', String(minX - pad));
    background.setAttribute('y', String(-maxY - pad));
    background.setAttribute('width', String(width));
    background.setAttribute('height', String(height));
    background.setAttribute('fill', '#f8fafc');
    svg.appendChild(background);

    for (const face of unfolding.faces) {
      const polygon = this.doc.createElementNS(SVG_NS, 'polygon');
      const points = face.vertices
        .map(({ x, y }) => `${x},${-y}`)
        .join(' ');
      polygon.setAttribute('points', points);
      polygon.setAttribute('fill', this.color);
      polygon.setAttribute('fill-opacity', '0.72');
      polygon.setAttribute('stroke', '#0f172a');
      polygon.setAttribute('stroke-width', String(this.solid.edgeLength * 0.025));
      polygon.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(polygon);

      const centerX = face.vertices.reduce((sum, point) => sum + point.x, 0) / face.vertices.length;
      const centerY = face.vertices.reduce((sum, point) => sum + point.y, 0) / face.vertices.length;
      const label = this.doc.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', String(centerX));
      label.setAttribute('y', String(-centerY));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('dominant-baseline', 'central');
      label.setAttribute('font-size', String(this.solid.edgeLength * 0.18));
      label.setAttribute('font-family', 'system-ui, sans-serif');
      label.setAttribute('font-weight', '700');
      label.setAttribute('fill', '#0f172a');
      label.textContent = String(face.id + 1);
      svg.appendChild(label);
    }

    area.replaceChildren(svg);
  }

  _step(delta) {
    const n = SOLID_IDS.length;
    const next = SOLID_IDS[(SOLID_IDS.indexOf(this.currentId) + delta + n) % n];
    this._setSolid(next);
    this._markExplored();
    const def = CATALOG[next];
    this._announce(`Mostrando ${def.name}: ${def.expected.F} faces, ${def.expected.E} arestas, ${def.expected.V} vértices.`);
  }

  _renderLab() {
    const def = CATALOG[this.currentId];
    const { F, E, V } = def.expected;
    const nF = this.solid.faces.length;
    const nE = this.solid.edges.length;
    const nV = this.solid.vertices.length;

    this.el('lab-title').textContent = def.name;
    this.el('count-faces').textContent = String(nF);
    this.el('count-edges').textContent = String(nE);
    this.el('count-vertices').textContent = String(nV);
    this.el('euler-text').textContent =
      `Relação de Euler: V − A + F = ${nV} − ${nE} + ${nF} = ${nV - nE + nF}`;
    this.el('lab-description').textContent = def.description;
    this._renderFormulas();
    this.el('lab-viewer').setAttribute(
      'aria-label',
      `${def.name}, sólido tridimensional com ${F} faces, ${E} arestas e ${V} vértices.`
    );
  }

  _renderFormulas() {
    const id = this.currentId;
    const f = FORMULAS[id];
    const a = Number(this.el('input-edge').value);
    const ok = Number.isFinite(a) && a > 0;

    this.el('formula-area-text').textContent = f.areaText;
    this.el('formula-volume-text').textContent = f.volumeText;
    this.el('result-area').textContent = ok ? fmt(totalArea(id, a)) : 'Digite uma aresta maior que 0';
    this.el('result-volume').textContent = ok ? fmt(volume(id, a)) : 'Digite uma aresta maior que 0';
  }

  _announce(text) {
    this.el('lab-status').textContent = text;
  }

  /* ---------------- troca de telas ---------------- */

  _showHome() {
    this.screen = 'home';
    this._clearSelection();
    this.el('screen-lab').hidden = true;
    this.el('screen-home').hidden = false;
    if (this.viewer) {
      this.viewer.setOptions(this._homeOptions());
      this.viewer.mount(this.el('home-viewer'));
      this.viewer.resetView();
    }
    this.el('home-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  _showLab() {
    this.screen = 'lab';
    this.el('screen-home').hidden = true;
    this.el('screen-lab').hidden = false;
    this._markExplored();
    this._renderLab();
    this._syncChips();
    this._syncColors();
    if (this.viewer) {
      this.viewer.setOptions({ ...this.lab, color: this.color });
      this.viewer.mount(this.el('lab-viewer'));
      this.viewer.resetView();
    }
    this.el('lab-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}