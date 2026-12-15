import { destinations, disruptions, findRoute, links, places } from "./routing.js";

const form = document.getElementById("route-form");
const startInput = document.getElementById("start");
const endInput = document.getElementById("end");
const map = document.getElementById("map");
const summary = document.getElementById("route-summary");
const directions = document.getElementById("directions");
const floorButtons = [...document.querySelectorAll("[data-floor]")];
const floorNames = ["ground floor", "first floor"];
let floor = 0;

for (const id of destinations) {
  const place = places[id];
  const label = place.name + " · " + floorNames[place.floor];
  startInput.add(new Option(label, id, id === "entrance"));
  endInput.add(new Option(label, id, id === "conference"));
}
startInput.value = "entrance";
endInput.value = "conference";

const rooms = [
  [
    [56, 66, 190, 91], [266, 66, 106, 91], [454, 66, 44, 91], [552, 65, 148, 88],
    [55, 245, 226, 73], [375, 245, 150, 73], [550, 246, 150, 73],
  ],
  [
    [55, 64, 174, 96], [255, 66, 119, 91], [452, 66, 46, 91], [552, 65, 148, 88],
    [55, 245, 225, 73], [375, 245, 150, 73], [550, 245, 150, 73],
  ],
];

const labelIds = [
  ["entrance", "lobby", "stairsDown", "westDown", "eastDown", "cafe"],
  ["meeting", "stairsUp", "westUp", "eastUp", "conference"],
];

function svg(tag, props, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}

function pathFor(edge) {
  const a = places[edge.from], b = places[edge.to];
  return [[a.x, a.y], ...(edge.via ?? []), [b.x, b.y]].map((point) => point.join(",")).join(" ");
}

function line(edge, color, width, dash) {
  return svg("polyline", {
    points: pathFor(edge), fill: "none", stroke: color, "stroke-width": width,
    "stroke-linecap": "round", "stroke-linejoin": "round", ...(dash && { "stroke-dasharray": dash }),
  });
}

function drawMap(start, end, route, closed) {
  map.replaceChildren();
  map.setAttribute("aria-label", "Exhibition centre, " + floorNames[floor] + (route ? ", with planned route" : ""));
  map.append(svg("rect", { x: 30, y: 35, width: 700, height: 304, rx: 20, fill: "#dbe4e8", stroke: "#aebfc9", "stroke-width": 2 }));
  for (const [x, y, width, height] of rooms[floor]) {
    map.append(svg("rect", { x, y, width, height, rx: 9, fill: "#f7fafb", stroke: "#bbcbd2", "stroke-width": 2 }));
  }
  const visible = links.filter((edge) => places[edge.from].floor === floor && places[edge.to].floor === floor);
  for (const edge of visible) map.append(line(edge, "#b3c7ce", 19));
  const routeEdges = new Set(route?.steps.map((step) => step.edge));
  for (const edge of visible) {
    if (routeEdges.has(edge)) {
      map.append(line(edge, "#f0fffe", 14), line(edge, "#007b80", 8));
    }
    if (closed.includes(edge.id)) map.append(line(edge, "#ac3438", 5, "9 7"));
  }
  for (const id of labelIds[floor]) {
    const place = places[id];
    const connector = links.find((edge) => edge.kind && (edge.from === id || edge.to === id));
    const shut = connector?.id && closed.includes(connector.id);
    const marked = id === start || id === end || routeEdges.has(connector);
    map.append(svg("circle", {
      cx: place.x, cy: place.y, r: marked ? 10 : 6,
      fill: shut ? "#ac3438" : marked ? "#007b80" : "#f6fbfc",
      stroke: shut ? "#ac3438" : marked ? "#f1ffff" : "#547083", "stroke-width": 2,
    }));
    const labelY = (place.y <= 102 ? place.y - 24 : place.y + 29);
    map.append(svg("text", {
      x: place.x, y: labelY, "text-anchor": "middle", ...(shut && { class: "map-closed-label" }),
    }, place.name));
  }
}

function textItem(list, text) {
  const element = document.createElement("li");
  element.textContent = text;
  list.append(element);
}

function describeRoute(start, end, result, stepFree, closed) {
  directions.replaceChildren();
  summary.classList.toggle("unavailable", !result);
  if (!result) {
    const stairsOnly = stepFree && findRoute(start, end, { closed });
    summary.textContent = stairsOnly
      ? "No step-free route. The lifts linking these floors are closed. Reopen a lift, or select Shortest to view the route using stairs."
      : "No route connects these points with the current closures. Reopen a link or select another destination.";
    return;
  }
  if (start === end) {
    summary.textContent = "You’re already at " + places[end].name + ".";
    return;
  }
  const mode = stepFree ? "Step-free" : "Shortest";
  const original = findRoute(start, end, { stepFree });
  const affected = original?.steps.map((step) => step.edge.id).filter((id) => closed.includes(id)) ?? [];
  const rerouted = affected.map((id) => disruptions[id]).join("; ");
  summary.textContent = mode + " route · approximately " + result.meters + " m." + (rerouted ? " Rerouted because: " + rerouted.toLowerCase() + "." : "");
  textItem(directions, "Start at " + places[start].name + " on the " + floorNames[places[start].floor] + ".");
  for (const step of result.steps.filter((item) => item.edge.kind)) {
    const from = places[step.from];
    const to = places[step.to];
    textItem(directions, "Follow the corridor to " + from.name + ", then take it to the " + floorNames[to.floor] + ".");
  }
  textItem(directions, "Continue to " + places[end].name + " on the " + floorNames[places[end].floor] + ".");
}

function render() {
  const settings = new FormData(form);
  const start = startInput.value;
  const end = endInput.value;
  const stepFree = settings.get("mode") === "step-free";
  const closed = settings.getAll("closure");
  const result = findRoute(start, end, { stepFree, closed });
  for (const button of floorButtons) button.setAttribute("aria-pressed", String(Number(button.dataset.floor) === floor));
  drawMap(start, end, result, closed);
  describeRoute(start, end, result, stepFree, closed);
}

form.addEventListener("change", (event) => {
  if (event.target === startInput) floor = places[startInput.value].floor;
  render();
});
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("reset", () => {
  floor = 0;
  requestAnimationFrame(render);
});
for (const button of floorButtons) {
  button.addEventListener("click", () => {
    floor = Number(button.dataset.floor);
    render();
  });
}
render();
