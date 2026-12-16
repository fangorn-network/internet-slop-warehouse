import { LOCATIONS, buildCost, dist, gates, pathOf, roadLength } from './roads.mjs';

export const PUZZLES = [
  { name: 'Connection', task: 'Connect West and East', hint: 'Any connected layout within the road budget counts.' },
  { name: 'Redundancy', task: 'Give traffic a backup route', hint: 'Build two routes that share no street segment.' },
  { name: 'Shortest paths', task: 'Keep Market trips short', hint: 'Choose where to join the network so trips from both gates stay short.' },
  { name: 'Network flow', task: 'Carry three lanes of traffic', hint: 'Regular streets carry one lane each way. Wide streets carry two.' },
  { name: 'Routing', task: 'Give freight a short trip', hint: 'Find an efficient route from Freight to Market.' },
  { name: 'Optimization', task: 'Balance the whole network', hint: 'Fit capacity, a short freight route, and a backup for Market within the budget.' },
  { name: 'Puzzles complete', task: 'Keep building your city', hint: 'Keep this network or take on a generated district with a new layout to solve.' }
];

function nodeAt(nodes, point) {
  let nearest = -1;
  let limit = 1.4;
  for (const [i, node] of nodes.entries()) {
    const gap = dist(node, point);
    if (gap < limit) {
      nearest = i;
      limit = gap;
    }
  }
  return nearest;
}

/** Max flow on undirected street segments. Reverse residual arcs let a later path reroute an earlier one. */
function augmentingPath(edges, start, end) {
  const previous = new Int32Array(edges.length).fill(-1);
  previous[start] = start;
  const queue = [start];
  for (let i = 0; i < queue.length && previous[end] < 0; i++) {
    for (const [next, capacity] of edges[queue[i]]) {
      if (capacity <= 0 || previous[next] !== -1) continue;
      previous[next] = queue[i];
      queue.push(next);
    }
  }
  if (previous[end] < 0) return [];
  const path = [end];
  while (path.at(-1) !== start) path.push(previous[path.at(-1)]);
  return path.reverse();
}

export function streetFlowPaths(graph, origins, destination, limit, lanes = false) {
  const { nodes, edges } = graph;
  const sink = nodeAt(nodes, destination);
  const sources = origins.map(point => nodeAt(nodes, point)).filter(index => index >= 0 && index !== sink);
  if (sink < 0 || !sources.length) return [];
  const source = nodes.length;
  const initial = Array.from({ length: nodes.length + 1 }, () => new Map());
  for (const edge of edges) {
    const capacity = lanes ? edge.lanes : 1;
    initial[edge.a].set(edge.b, capacity);
    initial[edge.b].set(edge.a, capacity);
  }
  for (const id of sources) {
    initial[source].set(id, origins.length > 1 ? 1 : limit);
    initial[id].set(source, 0);
  }

  const residual = initial.map(edges => new Map(edges));
  let total = 0;
  while (total < limit) {
    const path = augmentingPath(residual, source, sink);
    if (!path.length) break;
    const steps = path.slice(1).map((to, i) => [path[i], to]);
    const amount = Math.min(limit - total, ...steps.map(([from, to]) => residual[from].get(to)));
    for (const [from, to] of steps) {
      residual[from].set(to, residual[from].get(to) - amount);
      residual[to].set(from, (residual[to].get(from) || 0) + amount);
    }
    total += amount;
  }

  // Augmenting paths can cancel earlier segments. Decompose the final net flow for the cars.
  const flow = initial.map((edges, from) => new Map([...edges].map(([to, capacity]) => [to, capacity - residual[from].get(to)])));
  const paths = [];
  for (let i = 0; i < total; i++) {
    const path = augmentingPath(flow, source, sink);
    if (!path.length) break;
    for (const [j, to] of path.slice(1).entries()) {
      const from = path[j];
      flow[from].set(to, flow[from].get(to) - 1);
    }
    paths.push(path.slice(1));
  }
  return paths;
}
export const streetFlow = (...args) => streetFlowPaths(...args).length;

const routeColors = ['#fff0ac', '#9ce5d6', '#d4c6ff', '#e5bbce', '#becffb', '#ffd1a5'];
function flowVehicles(paths, map, roads, stage, type) {
  const allRoads = [...roads, ...gates(stage, map.district)];
  const occupied = new Map();
  return paths.flatMap((nodes, i) => {
    const path = pathOf(nodes.map(id => map.graph.nodes[id]), allRoads);
    if (!path) return [];
    path.segments.forEach((segment, j) => {
      const key = `${nodes[j]}:${nodes[j + 1]}`;
      const lane = occupied.get(key) ?? 0;
      segment.flowLane = lane;
      occupied.set(key, lane + 1);
    });
    return [{ id: `flow-${i}`, type, color: routeColors[i % routeColors.length], path }];
  });
}

const meters = value => Math.ceil(value - 1e-7);
const distanceRule = (label, value, max) => ({
  label, target: `≤ ${max} m`, current: Number.isFinite(value) ? `${meters(value)} m` : 'Unlinked', met: meters(value) <= max
});
const countRule = (label, value, min) => ({ label, target: `≥ ${min}`, current: String(value), met: value >= min });
const budgetRule = (roads, max, weighted = false) => {
  const amount = meters(weighted ? buildCost(roads) : roads.reduce((sum, road) => sum + roadLength(road), 0));
  return { label: weighted ? 'Build cost' : 'Road built', target: `≤ ${max}${weighted ? ' credits' : ' m'}`,
    current: `${amount}${weighted ? ' credits' : ' m'}`, met: amount <= max };
};

export function puzzleReport(stage, roads, map) {
  const { west, east, market } = LOCATIONS;
  const route = id => map.routes.find(item => item.id === id);
  const path = id => route(id)?.path?.length ?? Infinity;
  const connected = { label: 'West to East', target: 'Connected', current: map.connected ? 'Connected' : 'Unlinked', met: map.connected };
  const flows = {};
  const shortest = (slot, ids, legend) => {
    flows[slot] = { legend, routes: ids.flatMap((id, i) => {
      const item = route(id);
      return item?.path ? [{ ...item, color: routeColors[i] }] : [];
    }) };
  };
  const independence = (slot, origins, goal, limit, lanes, label, type) => {
    const paths = streetFlowPaths(map.graph, origins, goal, limit, lanes);
    const routes = flowVehicles(paths, map, roads, stage, type);
    flows[slot] = { routes, legend: lanes ? 'Each car shows one unit of West–East flow.' : 'Each car follows a route with its own street segments.' };
    return countRule(label, routes.length, limit);
  };
  const independent = () => independence('main', [west], east, 2, false, 'Independent routes', 'through');
  const capacity = () => independence('main', [west], east, 3, true, 'West–East flow', 'through');
  const freight = (slot = 'main') => {
    shortest(slot, ['freight-market'], 'The truck shows the shortest Freight-to-Market trip.');
    return distanceRule('Freight to Market', path('freight-market'), 765);
  };
  let checks = [];
  switch (stage) {
    case 0:
      shortest('main', ['west-east'], 'The car follows the West-to-East connection.');
      checks = [connected, budgetRule(roads, 1080)];
      break;
    case 1:
      checks = [independent(), budgetRule(roads, 2040)];
      break;
    case 2:
      shortest('main', ['west-market', 'east-market'], 'Cars show the shortest trip from each gate to Market.');
      checks = [distanceRule('West to Market', path('west-market'), 865),
        distanceRule('East to Market', path('east-market'), 520), budgetRule(roads, 2320)];
      break;
    case 3:
      checks = [capacity(), budgetRule(roads, 2875, true)];
      break;
    case 4:
      checks = [connected, freight(), budgetRule(roads, 3400, true)];
      break;
    case 5:
      checks = [capacity(), independence('market', [west, east], market, 2, false, 'Independent Market links', 'market'),
        freight('freight'), budgetRule(roads, 3120, true)];
      break;
  }
  return { checks, flows, complete: checks.length > 0 && checks.every(check => check.met) };
}


export function districtReport(district, roads, map) {
  const { west, east, market } = district.locations;
  const main = flowVehicles(streetFlowPaths(map.graph,[west],east,district.targetFlow,true),map,roads,6,'through');
  const deliveries = [];
  const backups = [];
  const ways = [];
  for (const stop of district.stops) {
    const route = map.routes.find(item => item.id === `${stop.id}-market`);
    if (route?.path) ways.push(route);
    deliveries.push(distanceRule(`${stop.name} to Market`,route?.path?.length ?? Infinity,stop.limit));
    if (stop.backup) {
      const paths = streetFlowPaths(map.graph,[stop],market,2);
      backups.push(countRule(`${stop.name} backup routes`,paths.length,2));
    }
  }
  const primaryBackup = district.stops.find(stop => stop.backup);
  const alternative = flowVehicles(streetFlowPaths(map.graph,[primaryBackup],market,2),map,roads,6,'market');
  const checks = [countRule('West–East flow',main.length,district.targetFlow), ...deliveries, ...backups, budgetRule(roads,district.budget,true)];
  return {
    checks, complete:checks.every(rule => rule.met),
    flows:{
      main:{routes:main,legend:'Each car represents one unit of West–East flow.'},
      market:{routes:alternative,legend:`Independent ${primaryBackup.name}-to-Market routes.`},
      freight:{routes:ways,legend:'Vehicles show the shortest trip from each stop to Market.'}
    }
  };
}
