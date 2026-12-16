import { STAGES, LOCATIONS, buildingCount, dist, grow, challenge, nearest, network, newCity, projection, snap } from './roads.mjs';
import { createCamera, inside } from './camera.mjs';
import { createMap } from './map.mjs';
import { createTraffic } from './traffic.mjs';
import { DELIVERY_SIZE, STOCK_LIMIT, newMarket } from './market.mjs';
import { PUZZLES, districtReport, puzzleReport } from './puzzles.mjs';
import { createPuzzleTraffic } from './puzzle-traffic.mjs';
import { blockedByTerrain, generateDistrict } from './districts.mjs';

const byId = id => document.getElementById(id);
const board = byId('board');
const dialog = byId('dialog');
const resetDialog = byId('reset-dialog');
const objectives = byId('objectives-dialog');
const tempo = byId('tempo');
const flowView = byId('flow-view');
const renderer = createMap(byId('map'));
const camera = createCamera();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const saveKeys = { town: 'junction-works-live-v1', puzzles: 'junction-works-graph-v1' };
const modeKey = 'junction-works-mode-v1';
const drafts = new Map();
let mode = restoreMode();
const tools = [...byId('tools').querySelectorAll('[data-tool]')];
const toolTips = {
  widen: 'Tap a road to widen it',
  erase: 'Tap a road to remove it', move: 'Drag to move the map'
};
let city = restore();
const districtFor = city => mode === 'puzzles' && Number.isSafeInteger(city.district) && city.district > 0 ?
  generateDistrict(city.district).district : null;
let district = districtFor(city);
let traffic;
let showingFlow = false;
let map;
let report;
let selected = 'road';
let cursor = null;
let roadStart = null;
let stroke = null;
let gesture = null;
const pointers = new Map();
let history = [];
let growIn = .8;
let statusIn = 0;
let last = 0;
let dirty = true;
let previousPaintActive = false;

function restoreMode() {
  try { return localStorage.getItem(modeKey) === 'puzzles' ? 'puzzles' : 'town'; } catch { return 'town'; }
}
function restore() {
  if (drafts.has(mode)) return drafts.get(mode);
  try {
    const saved = JSON.parse(localStorage.getItem(saveKeys[mode]));
    if (saved && Number.isInteger(saved.stage) && STAGES[saved.stage] && Number.isInteger(saved.nextRoad) && Number.isInteger(saved.lotSeed) &&
      Array.isArray(saved.roads) && Array.isArray(saved.buildings) && saved.trips) {
      saved.speed = [0, .5, 1, 2].includes(saved.speed) ? saved.speed : .5;
      saved.market = { ...newMarket(), ...saved.market };
      return saved;
    }
  } catch {
    // The same session can run in an embed that provides no persistent storage.
  }
  return newCity();
}
function save() {
  drafts.set(mode, city);
  try {
    localStorage.setItem(saveKeys[mode], JSON.stringify(city));
    localStorage.setItem(modeKey, mode);
  } catch {}
}
function message(text = roadStart ? 'Place the other end' : toolTips[selected] || '') {
  const label = byId('feedback');
  if (label.textContent !== text) label.textContent = text;
  label.hidden = !text;
}
function rebuild() {
  map = network(city.roads, city.stage, { graph: mode === 'puzzles', district });
  report = district ? districtReport(district, city.roads, map) :
    mode === 'puzzles' ? puzzleReport(city.stage, city.roads, map) : null;
  const demo = Boolean(report?.checks.length);
  if (!traffic || demo !== showingFlow) {
    traffic = demo ? createPuzzleTraffic(city) : createTraffic(city);
    showingFlow = demo;
  }
  if (demo) displayFlow();
  else traffic.use(map);
  renderRules();
  dirty = true;
}
function displayFlow() {
  const flow = report.flows[flowView.value] || report.flows.main;
  setText('flow-key', flow?.legend || '');
  traffic.use(flow);
  dirty = true;
}

function checkStage() {
  if (mode === 'puzzles') return;
  const step = challenge(city.stage, city, map);
  if (step.complete) nextStage();
}
function nextStage() {
  city.stage++;
  flowView.value = 'main';
  rebuild();
  save();
}
function renderRules() {
  const puzzle = mode === 'puzzles';
  const checks = report?.checks ?? [];
  const met = checks.filter(rule => rule.met).length;
  const solved = Boolean(district && city.solvedDistrict);
  byId('open-objectives').hidden = !puzzle;
  byId('town-brief').hidden = puzzle;
  setText('objectives-badge', checks.length ? `${met}/${checks.length}` : '');
  byId('check-plan').hidden = !checks.length || solved;
  byId('next-district').hidden = !puzzle || (district ? !solved : city.stage < PUZZLES.length - 1);
  setText('next-district', district ? 'Open next district' : 'Start endless districts');
  flowView.hidden = !report?.flows.market;
  flowView.options[1].textContent = district ? 'Backup routes' : 'Market backups';
  flowView.options[2].textContent = district ? 'Market deliveries' : 'Freight route';
  byId('flow-key').hidden = !checks.length;
  if (!puzzle) return;
  const step = district ? `District ${district.round}` : city.stage < PUZZLES.length - 1 ?
    `Puzzle ${city.stage + 1} of ${PUZZLES.length - 1} · ${PUZZLES[city.stage].name}` : 'Starter campaign complete';
  setText('objectives-step',step);
  setText('objectives-title',district ? district.name : PUZZLES[city.stage].task);
  setText('objectives-hint',district ? 'Meet the flow, delivery and backup targets within budget. Roads must stay clear of wetlands.' : PUZZLES[city.stage].hint);
  setText('objective-feedback', solved ? 'District solved. The next district opens a fresh map.' :
    !checks.length ? 'Endless districts open on a fresh map with new destinations and terrain.' : '');
  byId('puzzle-rules').replaceChildren(...checks.map(rule => {
    const row = document.createElement('li');
    const check = document.createElement('input');
    const copy = document.createElement('div');
    const label = document.createElement('span');
    const detail = document.createElement('small');
    row.dataset.met = String(rule.met);
    check.type = 'checkbox';
    check.disabled = true;
    check.checked = rule.met;
    check.setAttribute('aria-label', rule.label);
    label.textContent = rule.label;
    detail.textContent = rule.current === rule.target ? rule.current : `${rule.current} · target ${rule.target}`;
    copy.append(label, detail);
    row.append(check, copy);
    return row;
  }));
}
function setText(id, text) {
  const node = byId(id);
  if (node.textContent !== text) node.textContent = text;
}
function updateUI() {
  const stages = mode === 'puzzles' ? PUZZLES : STAGES;
  const stage = stages[city.stage];
  const prefix = mode === 'puzzles' ? 'Puzzle ' : '';
  setText('step', city.stage < stages.length - 1 ? `${stage.name} · ${prefix}${city.stage + 1}/${stages.length - 1}` : stage.name);
  setText('task', stage.task);
  setText('hint', stage.hint);
  setText('goal', mode === 'town' && city.stage ? challenge(city.stage, city, map).label : '');
  if (dialog.open) updateMetrics();
  byId('undo').disabled = !history.length && !roadStart;
  for (const button of tools) {
    button.hidden = button.dataset.tool === 'widen' && city.stage < 3;
    button.setAttribute('aria-pressed', String(button.dataset.tool === selected));
  }
}
function updateMetrics() {
  setText('moving', String(traffic.cars.length));
  setText('waiting', String(traffic.waiting));
  setText('trips', String(city.trips.total));
  setText('buildings', String(buildingCount(city)));
  setText('switch-mode', mode === 'puzzles' ? 'Return to live town' : 'Graph puzzles');
  setText('restart', mode === 'puzzles' ? 'Restart puzzles' : 'Start a new town');
  const open = city.stage >= 2;
  byId('market-locked').hidden = open;
  byId('market-details').hidden = !open;
  if (!open) return;
  const market = city.market;
  setText('stock', `${market.stock}/${STOCK_LIMIT}`);
  byId('stock').dataset.low = String(market.stock <= 4);
  setText('sales', String(market.sales));
  setText('missed', String(market.missed));
  setText('deliveries', String(market.deliveries));
  const connected = map.routes.some(route => route.type === 'market' && route.path);
  setText('market-hint', !connected ? 'Connect a road to Market so customers can reach it.' :
    city.stage < 4 ? 'Each customer buys one crate. Freight service unlocks after rush hour.' :
    `Trucks that reach Market add ${DELIVERY_SIZE} crates. Customers leave without buying if stock runs out.`);
}
function select(key) {
  if (stroke || gesture) return;
  selected = key;
  roadStart = null;
  cursor = null;
  dirty = true;
  message();
  updateUI();
  board.dataset.move = String(key === 'move');
}
function edit(roads, removeUnder) {
  const removed = [];
  if (removeUnder) {
    city.buildings = city.buildings.filter(plot => {
      if (!nearest(plot, [removeUnder], removeUnder.wide ? 32 : 25)) return true;
      removed.push(plot);
      return false;
    });
  }
  history.push({ roads: city.roads, removed });
  if (history.length > 35) history.shift();
  city.roads = roads;
  rebuild();
  checkStage();
  updateUI();
  save();
}
function addRoad(start, end) {
  if (dist(start, end) < 12) return;
  if (city.roads.length >= 120) {
    message('Remove an old road to place another.');
    return;
  }
  const same = nearest(start, city.roads, 1);
  if (same && dist(end, projection(end, same.road.points[same.index - 1], same.road.points[same.index])) < 1) {
    message('There’s already a road here.');
    return;
  }
  const points = [start, end].map(({ x, z }) => ({ x, z }));
  const road = { id: city.nextRoad, wide: false, points };
  if (blockedByTerrain(district, road)) {
    message('Place roads around the wetlands.');
    return;
  }
  city.nextRoad++;
  message();
  edit([...city.roads, road], road);
}
function placement(point) {
  const radius = Math.min(45, Math.max(18, 15 / camera.scale));
  return snap(point, city.roads, city.stage, radius, district);
}
function placeEnd(start, end) {
  roadStart = null;
  if (dist(start, end) < 12) {
    message();
    return;
  }
  addRoad(start, end);
}
function useTool(point) {
  const hit = nearest(point, city.roads, Math.max(25, Math.min(43, 15 / camera.scale)));
  if (!hit) {
    message('Tap an existing road.');
    return;
  }
  const { road } = hit;
  if (selected === 'erase') {
    edit(city.roads.filter(item => item !== road));
    message('Road removed. Undo brings it back.');
  } else if (!road.wide) {
    const major = { ...road, wide: true };
    if (blockedByTerrain(district, major)) {
      message('The wetlands leave no room to widen here.');
      return;
    }
    edit(city.roads.map(item => item === road ? major : item), major);
    message('Road widened.');
  } else message('This road is already wide.');
}

function screenPoint(event) {
  const rect = board.getBoundingClientRect();
  return { x: event.clientX - rect.left, z: event.clientY - rect.top };
}
function viewChanged() {
  dirty = true;
  byId('zoom-out').disabled = camera.zoom <= 1;
  byId('zoom-in').disabled = camera.zoom >= 5;
}
function resetView() {
  camera.reset();
  viewChanged();
}
function viewSize() {
  camera.size(board.clientWidth, board.clientHeight);
  viewChanged();
}
function zoomBy(factor, point) {
  if (stroke || gesture) return;
  camera.zoomBy(factor, point);
  viewChanged();
}
function gesturePoint() {
  const [a, b] = pointers.values();
  if (!b) return { screen: a, span: 0 };
  return {
    screen: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
    span: Math.max(1, dist(a, b))
  };
}
function beginGesture() {
  const { screen, span } = gesturePoint();
  gesture = { world: camera.worldAt(screen), span, zoom: camera.zoom };
  stroke = null;
  cursor = null;
  viewChanged();
}
board.addEventListener('pointerdown', event => {
  if (![0, 1].includes(event.button)) return;
  if (event.pointerType !== 'touch') {
    event.preventDefault();
    board.setPointerCapture(event.pointerId);
  }
  const screen = screenPoint(event);
  pointers.set(event.pointerId, screen);
  if (pointers.size > 1 || selected === 'move' || event.button === 1) {
    beginGesture();
    return;
  }
  const point = inside(camera.worldAt(screen));
  stroke = { pointer: event.pointerId, screen, start: selected === 'road' ? placement(point) : point };
  cursor = point;
  dirty = true;
});
board.addEventListener('pointermove', event => {
  const screen = screenPoint(event);
  if (!pointers.has(event.pointerId)) {
    if (event.pointerType === 'mouse' && roadStart && selected === 'road') {
      cursor = inside(camera.worldAt(screen));
      dirty = true;
    }
    return;
  }
  pointers.set(event.pointerId, screen);
  if (gesture) {
    const pinch = gesturePoint();
    const zoom = gesture.span ? gesture.zoom * pinch.span / gesture.span : gesture.zoom;
    camera.anchor(zoom, gesture.world, pinch.screen);
    viewChanged();
    return;
  }
  if (stroke?.pointer !== event.pointerId) return;
  const point = inside(camera.worldAt(screen));
  cursor = point;
});
function endStroke(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (gesture) {
    if (pointers.size) beginGesture();
    else gesture = null;
    viewChanged();
    return;
  }
  if (stroke?.pointer !== event.pointerId) return;
  const current = stroke;
  stroke = null;
  cursor = null;
  dirty = true;
  if (event.type !== 'pointerup') return;
  const screen = screenPoint(event);
  const point = inside(camera.worldAt(screen));
  if (selected !== 'road') {
    if (dist(current.screen, screen) < 12) useTool(point);
    return;
  }
  if (roadStart || dist(current.screen, screen) >= 8) placeEnd(roadStart || current.start, placement(point));
  else {
    roadStart = current.start;
    message();
    updateUI();
  }
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) board.addEventListener(type, endStroke);
board.addEventListener('wheel', event => {
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? board.clientHeight : 1);
  zoomBy(Math.exp(-Math.max(-120, Math.min(120, delta)) * .006), screenPoint(event));
}, { passive: false });
board.addEventListener('keydown', event => {
  if (gesture || stroke) return;
  if (['+', '=', '-', 'Home'].includes(event.key)) {
    event.preventDefault();
    if (event.key === 'Home') resetView();
    else zoomBy(event.key === '-' ? .8 : 1.25);
    return;
  }
  if (event.key === 'Enter' && city.stage === 0) {
    event.preventDefault();
    placeEnd(LOCATIONS.west, LOCATIONS.east);
    dirty = true;
    return;
  }
  if (event.key === 'Escape' && roadStart) {
    roadStart = null;
    cursor = null;
    message();
    updateUI();
    dirty = true;
    return;
  }
  const shift = event.shiftKey ? 60 : 19;
  const move = { ArrowUp:[0,-shift], ArrowDown:[0,shift], ArrowLeft:[-shift,0], ArrowRight:[shift,0] }[event.key];
  if (move) {
    event.preventDefault();
    if (selected === 'move') {
      const center = { x: board.clientWidth / 2, z: board.clientHeight / 2 };
      camera.anchor(camera.zoom, camera.worldAt(center), { x: center.x - move[0], z: center.z - move[1] });
      viewChanged();
      return;
    }
    const at = cursor || LOCATIONS.west;
    cursor = inside({ x: at.x + move[0], z: at.z + move[1] });
    dirty = true;
  } else if (event.code === 'Space') {
    event.preventDefault();
    cursor ||= { ...LOCATIONS.west };
    if (selected === 'move') return;
    if (selected !== 'road') useTool(cursor);
    else if (roadStart) placeEnd(roadStart, placement(cursor));
    else {
      roadStart = placement(cursor);
      message();
      updateUI();
    }
    dirty = true;
  }
});
board.addEventListener('blur', () => {
  if (!stroke) cursor = null;
  dirty = true;
});

// Complete button taps directly after a drawing gesture, even when the browser drops a synthetic click.
let tap;
document.addEventListener('touchstart', event => {
  const button = event.target.closest('button');
  const touch = event.touches[0];
  tap = button && event.touches.length === 1 ? { button, id: touch.identifier, x: touch.clientX, y: touch.clientY } : null;
}, { passive: true });
document.addEventListener('touchmove', event => {
  const touch = event.touches[0];
  if (tap && Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) > 8) tap = null;
}, { passive: true });
document.addEventListener('touchcancel', () => { tap = null; }, { passive: true });
document.addEventListener('touchend', event => {
  const at = tap;
  tap = null;
  if (!at || at.button.disabled || !event.cancelable) return;
  const touch = Array.from(event.changedTouches).find(value => value.identifier === at.id);
  if (touch && document.elementFromPoint(touch.clientX, touch.clientY)?.closest('button') === at.button) {
    event.preventDefault();
    at.button.click();
  }
}, { passive: false });

for (const button of tools) button.addEventListener('click', () => select(button.dataset.tool));
tempo.addEventListener('change', () => {
  city.speed = Number(tempo.value);
  save();
});
flowView.addEventListener('change', () => { if (showingFlow) displayFlow(); });
byId('zoom-in').addEventListener('click', () => zoomBy(1.33));
byId('zoom-out').addEventListener('click', () => zoomBy(1 / 1.33));
byId('fit').addEventListener('click', () => { if (!stroke && !gesture) resetView(); });
byId('undo').addEventListener('click', () => {
  if (stroke || gesture) return;
  if (roadStart) {
    roadStart = null;
    cursor = null;
    message();
    dirty = true;
    updateUI();
    return;
  }
  const old = history.pop();
  if (!old) return;
  city.roads = old.roads;
  for (const plot of old.removed) {
    if (!city.buildings.some(building => dist(building, plot) < 34) && !nearest(plot, city.roads, 22)) city.buildings.push(plot);
  }
  rebuild();
  updateUI();
  save();
  message('Road edit undone.');
});
byId('town').addEventListener('click', () => {
  if (stroke || gesture) return;
  dialog.showModal();
  updateMetrics();
});
byId('close-town').addEventListener('click', () => dialog.close());
byId('open-objectives').addEventListener('click', () => {
  if (mode === 'puzzles' && !stroke && !gesture) objectives.showModal();
});
byId('close-objectives').addEventListener('click', () => objectives.close());
objectives.addEventListener('click', event => {
  if (event.target !== objectives) return;
  const { left, right, top, bottom } = objectives.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    objectives.close();
  }
});
byId('check-plan').addEventListener('click', () => {
  if (stroke || gesture || !report) return;
  if (!report.complete) {
    setText('objective-feedback', 'Meet the unchecked targets to continue.');
    return;
  }
  roadStart = null;
  cursor = null;
  if (district) {
    city.solvedDistrict = true;
    renderRules();
    save();
  } else {
    nextStage();
    updateUI();
    if (city.stage < PUZZLES.length - 1) setText('objective-feedback', 'Plan accepted. Here are your next targets.');
  }
});
byId('next-district').addEventListener('click', () => {
  if (mode !== 'puzzles' || city.stage < PUZZLES.length - 1 || (district && !city.solvedDistrict)) return;
  loadCity({ ...newCity(), stage:PUZZLES.length - 1, district:(district?.round ?? 0) + 1, speed:city.speed });
});
byId('switch-mode').addEventListener('click', () => {
  save();
  mode = mode === 'town' ? 'puzzles' : 'town';
  dialog.close();
  loadCity(restore());
  if (mode === 'puzzles') objectives.showModal();
});
byId('restart').addEventListener('click', () => {
  dialog.close();
  resetDialog.returnValue = '';
  setText('reset-title', mode === 'puzzles' ? 'Restart the puzzle campaign?' : 'Start a new town?');
  setText('reset-copy', mode === 'puzzles' ? 'This clears the puzzle map and its progress.' : 'This clears the current town and its milestones.');
  resetDialog.showModal();
});
byId('cancel-reset').addEventListener('click', () => resetDialog.close());
byId('confirm-reset').addEventListener('click', () => resetDialog.close('reset'));
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue !== 'reset') return;
  loadCity({ ...newCity(), speed: city.speed });
});
function loadCity(next) {
  city = next;
  district = districtFor(city);
  traffic = null;
  flowView.value = 'main';
  history = [];
  selected = 'road';
  cursor = null;
  roadStart = null;
  growIn = .8;
  board.dataset.move = 'false';
  tempo.value = String(city.speed);
  resetView();
  rebuild();
  updateUI();
  message();
  save();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); last = 0; });
const resize = new ResizeObserver(viewSize);
resize.observe(board);

function advance(simulated) {
  const subdivisions = Math.ceil(simulated * 60);
  let arrived = 0;
  for (let i = 0; i < subdivisions; i++) arrived += traffic.step(simulated / subdivisions);
  if (arrived) save();
  if (map.connected) {
    growIn -= simulated;
    if (growIn <= 0) {
      if (grow(city, map)) { dirty = true; save(); }
      growIn = city.stage === 1 ? 1.25 : 1.65;
    }
  }
  checkStage();
}
function frame(now) {
  const dt = last ? Math.min(.045, (now - last) / 1000) : 0;
  last = now;
  if (city.speed && !resetDialog.open && dt > 0) advance(dt * city.speed);
  statusIn -= dt;
  if (statusIn <= 0) { updateUI(); statusIn = .22; }
  const redraw = dirty;
  if (dirty) {
    renderer.prepare(city, map, camera);
    dirty = false;
  }
  const active = traffic.cars.length > 0 && !reducedMotion.matches;
  if (redraw || stroke || active || previousPaintActive) {
    const start = selected === 'road' ? roadStart || stroke?.start : null;
    const point = cursor && selected === 'road' ? placement(cursor) : cursor;
    renderer.paint(traffic.cars, start, point, reducedMotion.matches);
  }
  previousPaintActive = active;
  requestAnimationFrame(frame);
}
rebuild();
viewSize();
updateUI();
tempo.value = String(city.speed);
message();
frame(performance.now());
