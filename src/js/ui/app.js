import { CATALOG, SOLID_IDS } from '../data/catalog.js';
import { createSolid } from '../geometry/solids.js';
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

const STEP = 0.3; // radianos por toque nos botões de giro
const NUDGES = {
  up: [0, STEP],
  down: [0, -STEP],
  left: [STEP, 0],
  right: [-STEP, 0],
};

export class App {
  constructor(doc) {
    this.doc = doc;
    this.viewer = null;
    this.solid = null;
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

    for (const btn of this.doc.querySelectorAll('.solid-btn')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.solid === id));
    }
    this.el('home-caption').textContent = CATALOG[id].summary;

    if (this.screen === 'lab') this._renderLab();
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
    this.el('input-edge').addEventListener('input', () => this._renderFormulas());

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
    const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });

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