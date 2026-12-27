import { operationIds, type OperationId } from "./game/operations";

const key = "ava-operations-v1";

/** Cosmetic only. Never use this record to unlock operations or award stars. */
export class Commendations {
  readonly earned = new Set<OperationId>();
  warning = "";

  constructor() {
    try {
      this.read();
    } catch {
      this.warning = "Commendations could not be read.";
    }
  }

  private read() {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(data)) throw new Error("Invalid commendations");
    for (const id of operationIds) if (data.includes(id)) this.earned.add(id);
  }

  award(id: OperationId) {
    this.earned.add(id);
    try {
      this.read();
      localStorage.setItem(key, JSON.stringify([...this.earned]));
      this.warning = "";
    } catch {
      this.warning = "Commendations apply only in this tab. Reset campaign to clear invalid records.";
    }
  }

  reset() {
    this.earned.clear();
    try {
      localStorage.removeItem(key);
      this.warning = "";
    } catch {
      this.warning = "Commendations reset only in this tab.";
    }
  }
}
