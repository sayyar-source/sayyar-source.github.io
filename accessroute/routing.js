export const places = {
  entrance: { name: "Main entrance", floor: 0, x: 95, y: 206 },
  lobby: { name: "Lobby", floor: 0, x: 200, y: 206 },
  cafe: { name: "Café", floor: 0, x: 633, y: 102 },
  groundJunction: { name: "Central corridor", floor: 0, x: 328, y: 206 },
  stairsDown: { name: "Stairs", floor: 0, x: 418, y: 102 },
  westDown: { name: "West lift", floor: 0, x: 328, y: 292 },
  eastJunction: { name: "East corridor", floor: 0, x: 523, y: 206 },
  eastDown: { name: "East lift", floor: 0, x: 655, y: 206 },
  meeting: { name: "Meeting room", floor: 1, x: 153, y: 102 },
  upperWest: { name: "West corridor", floor: 1, x: 328, y: 206 },
  stairsUp: { name: "Stairs", floor: 1, x: 418, y: 102 },
  westUp: { name: "West lift", floor: 1, x: 328, y: 292 },
  upperJunction: { name: "Central corridor", floor: 1, x: 523, y: 206 },
  eastUp: { name: "East lift", floor: 1, x: 655, y: 206 },
  conference: { name: "Conference hall", floor: 1, x: 633, y: 102 },
};

export const destinations = ["entrance", "cafe", "meeting", "conference"];

export const disruptions = {
  westLift: "West lift out of service",
  eastLift: "East lift out of service",
  mainCorridor: "Ground-floor central corridor closed",
};

export const links = [
  { from: "entrance", to: "lobby", meters: 13 },
  { from: "lobby", to: "groundJunction", meters: 16 },
  { from: "groundJunction", to: "stairsDown", meters: 24, via: [[418,206]] },
  { from: "groundJunction", to: "westDown", meters: 12 },
  { from: "groundJunction", to: "eastJunction", meters: 25, id: "mainCorridor" },
  { from: "stairsDown", to: "cafe", meters: 43 },
  { from: "cafe", to: "eastJunction", meters: 27, via: [[523,102]] },
  { from: "eastJunction", to: "eastDown", meters: 17 },
  { from: "stairsDown", to: "stairsUp", meters: 8, kind: "stairs" },
  { from: "westDown", to: "westUp", meters: 6, kind: "lift", id: "westLift" },
  { from: "eastDown", to: "eastUp", meters: 6, kind: "lift", id: "eastLift" },
  { from: "westUp", to: "upperWest", meters: 12 },
  { from: "upperWest", to: "meeting", meters: 35, via: [[153,206]] },
  { from: "upperWest", to: "upperJunction", meters: 25 },
  { from: "stairsUp", to: "upperJunction", meters: 27, via: [[523,102]] },
  { from: "stairsUp", to: "conference", meters: 30 },
  { from: "upperJunction", to: "conference", meters: 28, via: [[523,102]] },
  { from: "upperJunction", to: "eastUp", meters: 17 },
];

export function findRoute(start, end, { stepFree = false, closed = [] } = {}) {
  if (!Object.hasOwn(places, start) || !Object.hasOwn(places, end)) return null;
  const distances = new Map([[start, 0]]);
  const previous = new Map();
  const remaining = new Set(Object.keys(places));
  const closedIds = new Set(closed);

  while (remaining.size) {
    let current = null;
    let best = Infinity;
    for (const node of remaining) {
      const distance = distances.get(node) ?? Infinity;
      if (distance < best) {
        current = node;
        best = distance;
      }
    }
    if (current === null) return null;
    if (current === end) {
      const steps = [];
      for (let node = end; node !== start;) {
        const step = previous.get(node);
        steps.unshift(step);
        node = step.from;
      }
      return { meters: best, steps };
    }
    remaining.delete(current);

    for (const edge of links) {
      if (closedIds.has(edge.id) || (stepFree && edge.kind === "stairs")) continue;
      const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null;
      if (!remaining.has(next)) continue;
      const distance = best + edge.meters;
      if (distance < (distances.get(next) ?? Infinity)) {
        distances.set(next, distance);
        previous.set(next, { edge, from: current, to: next });
      }
    }
  }
  return null;
}
