import { applyChange, equipment, initialBoard, priorities, statuses, technicians } from "./board.js";

const byId = (id) => document.getElementById(id);
const queue = byId("queue");
const filter = byId("status-filter");
const report = byId("report-form");
const feedback = byId("feedback");
const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("fieldops-live") : null;
const dateFormat = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });
let database;
let board;
let saving = false;

function openDatabase() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open("fieldops-live", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("boards");
      request.onsuccess = () => {
        const connection = request.result;
        connection.onversionchange = () => connection.close();
        resolve(connection);
      };
      request.onerror = () => reject(request.error);
    });
  }
  return database;
}

async function transact(change) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("boards", "readwrite");
    const store = transaction.objectStore("boards");
    const read = store.get("demo");
    let result;
    read.onsuccess = () => {
      const current = read.result ?? initialBoard(Date.now());
      result = change ? applyChange(current, change, Date.now()) : { board: current };
      if ((!read.result || change) && result.board) store.put(result.board, "demo");
      if (result.error) result = { ...result, board: current };
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function addOptions(select, values) {
  for (const value of values) select.add(new Option(value, value));
}

function duration(start, end) {
  const minutes = Math.max(0, Math.floor((end - start) / 60_000));
  return minutes < 60 ? minutes + "m" : Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
}

function renderCard(incident) {
  const card = element("article", "", "incident");
  const header = element("div", "", "incident-header");
  const heading = element("div");
  heading.append(
    element("p", "FO-" + String(incident.number).padStart(3, "0"), "ticket-number"),
    element("h3", incident.equipment),
  );
  const badges = element("div", "", "badges");
  badges.append(element("span", incident.priority, "badge priority-" + incident.priority.toLowerCase()));
  badges.append(element("span", statuses[incident.status], "badge state-" + incident.status));
  header.append(heading, badges);

  const meta = element("div", "", "incident-meta");
  const downtime = element("span", "Downtime " + duration(incident.openedAt, incident.resolvedAt ?? Date.now()));
  if (incident.resolvedAt === null) downtime.dataset.openedAt = String(incident.openedAt);
  meta.append(element("span", incident.technician ?? "Unassigned"), downtime);
  card.append(header, element("p", incident.description, "fault"), meta);

  if (incident.status === "reported") {
    const form = element("form", "", "assignment");
    const select = element("select");
    select.name = "technician";
    select.required = true;
    select.setAttribute("aria-label", "Technician for " + incident.equipment);
    const placeholder = new Option("Choose a technician", "");
    placeholder.disabled = true;
    placeholder.selected = true;
    select.add(placeholder);
    addOptions(select, technicians);
    const button = element("button", "Assign");
    button.disabled = saving;
    form.append(select, button);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitChange({ type: "assign", number: incident.number, revision: incident.revision, technician: select.value });
    });
    card.append(form);
  } else if (incident.status === "assigned" || incident.status === "repairing") {
    const assigned = incident.status === "assigned";
    const button = element("button", assigned ? "Start repair" : "Resolve", "action");
    button.type = "button";
    button.disabled = saving;
    button.addEventListener("click", () => submitChange({
      type: assigned ? "start" : "resolve", number: incident.number, revision: incident.revision,
    }));
    card.append(button);
  }

  const history = element("details", "", "history");
  const list = element("ol");
  for (const event of incident.history) {
    const item = element("li");
    const time = element("time", dateFormat.format(event.at));
    time.dateTime = new Date(event.at).toISOString();
    item.append(time, element("span", event.text));
    list.append(item);
  }
  history.append(element("summary", "Activity"), list);
  history.open = expandedHistory.has(incident.number);
  history.addEventListener("toggle", () => {
    if (history.open) expandedHistory.add(incident.number);
    else expandedHistory.delete(incident.number);
  });
  card.append(history);
  return card;
}

const expandedHistory = new Set();

function render() {
  if (!board) return;
  const incidents = board.incidents;
  byId("reported-count").textContent = String(incidents.filter((item) => item.status === "reported").length);
  byId("active-count").textContent = String(incidents.filter((item) => item.status === "assigned" || item.status === "repairing").length);
  byId("resolved-count").textContent = String(incidents.filter((item) => item.status === "resolved").length);
  const visible = incidents.filter((item) => !filter.value || item.status === filter.value);
  queue.replaceChildren(...(visible.length ? visible.map(renderCard) : [element("p", "No requests in this status.", "empty")]));
}

function showFeedback(message, error = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", error);
}

async function submitChange(change) {
  if (saving) return false;
  saving = true;
  report.querySelector("fieldset").disabled = true;
  for (const button of queue.querySelectorAll("button")) button.disabled = true;
  try {
    const result = await transact(change);
    board = result.board;
    showFeedback(result.error ?? result.message, Boolean(result.error));
    if (!result.error) channel?.postMessage("changed");
    return !result.error;
  } catch {
    showFeedback("This browser could not save the change. Reload the demo and try again.", true);
    return false;
  } finally {
    saving = false;
    report.querySelector("fieldset").disabled = false;
    render();
  }
}

async function refresh() {
  try {
    board = (await transact()).board;
    report.querySelector("fieldset").disabled = saving;
    render();
  } catch {
    showFeedback("The demo could not open browser storage. Try a browser that allows site storage.", true);
  }
}

addOptions(byId("equipment"), equipment);
addOptions(byId("priority"), priorities);
byId("priority").value = "Normal";
for (const [key, value] of Object.entries(statuses)) filter.add(new Option(value, key));
filter.addEventListener("change", render);
report.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fields = new FormData(report);
  const saved = await submitChange({
    type: "report", equipment: fields.get("equipment"), priority: fields.get("priority"),
    description: fields.get("description"),
  });
  if (saved) {
    report.reset();
    byId("priority").value = "Normal";
    filter.value = "";
    render();
    byId("equipment").focus();
  }
});
channel?.addEventListener("message", refresh);
window.addEventListener("focus", refresh);
if (!channel) window.setInterval(refresh, 5000);
window.setInterval(() => {
  const now = Date.now();
  for (const node of queue.querySelectorAll("[data-opened-at]")) {
    node.textContent = "Downtime " + duration(Number(node.dataset.openedAt), now);
  }
}, 15_000);
refresh();
