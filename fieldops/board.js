export const equipment = ["Press 04", "Conveyor 02", "Pump 07", "Packaging Line 03"];
export const technicians = ["Alex Morgan", "Jamie Chen", "Sam Rivera"];
export const priorities = ["Low", "Normal", "Urgent"];
export const statuses = {
  reported: "Reported",
  assigned: "Assigned",
  repairing: "In repair",
  resolved: "Resolved",
};

export function initialBoard(now) {
  return {
    nextNumber: 3,
    incidents: [
      {
        number: 2, revision: 0, equipment: "Press 04", priority: "Urgent",
        description: "The hydraulic pressure drops after the first cycle.",
        status: "reported", technician: null, openedAt: now - 8 * 60_000,
        resolvedAt: null, history: [{ at: now - 8 * 60_000, text: "Fault reported" }],
      },
      {
        number: 1, revision: 2, equipment: "Conveyor 02", priority: "Normal",
        description: "The belt is slipping during startup.",
        status: "repairing", technician: "Jamie Chen", openedAt: now - 34 * 60_000,
        resolvedAt: null, history: [
          { at: now - 34 * 60_000, text: "Fault reported" },
          { at: now - 29 * 60_000, text: "Assigned to Jamie Chen" },
          { at: now - 18 * 60_000, text: "Repair started" },
        ],
      },
    ],
  };
}

export function applyChange(board, change, now) {
  if (change.type === "report") {
    const description = change.description.trim();
    if (!equipment.includes(change.equipment) || !priorities.includes(change.priority) ||
        !description || description.length > 240) {
      return { error: "Choose equipment and priority, then describe the fault in 240 characters or fewer." };
    }
    const incident = {
      number: board.nextNumber, revision: 0, equipment: change.equipment,
      priority: change.priority, description, status: "reported", technician: null,
      openedAt: now, resolvedAt: null, history: [{ at: now, text: "Fault reported" }],
    };
    return { board: { nextNumber: board.nextNumber + 1, incidents: [incident, ...board.incidents] }, message: "Fault reported." };
  }

  const incident = board.incidents.find((item) => item.number === change.number);
  if (!incident || incident.revision !== change.revision) {
    return { error: "This request changed in another tab. Review the latest status before trying again." };
  }

  let update;
  let entry;
  if (change.type === "assign" && incident.status === "reported" && technicians.includes(change.technician)) {
    update = { status: "assigned", technician: change.technician };
    entry = "Assigned to " + change.technician;
  } else if (change.type === "start" && incident.status === "assigned") {
    update = { status: "repairing" };
    entry = "Repair started";
  } else if (change.type === "resolve" && incident.status === "repairing") {
    update = { status: "resolved", resolvedAt: now };
    entry = "Repair completed";
  } else {
    return { error: "This action is unavailable for the current status." };
  }

  const updated = {
    ...incident, ...update, revision: incident.revision + 1,
    history: [...incident.history, { at: now, text: entry }],
  };
  return {
    board: { ...board, incidents: board.incidents.map((item) => item.number === updated.number ? updated : item) },
    message: entry + ".",
  };
}
