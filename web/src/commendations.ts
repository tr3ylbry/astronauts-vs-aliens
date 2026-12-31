import { operationIds, type OperationId } from "./game/operations";

/** Cosmetic only. Never use this record to unlock operations or award stars. */
export class Commendations {
  readonly earned = new Set<OperationId>();
  warning = "";

  private readonly key: string;

  constructor(private readonly label: "Commendations" | "Operation mastery" = "Commendations") {
    this.key = label === "Commendations" ? "ava-operations-v1" : "ava-operation-mastery-v1";
    try {
      this.read();
    } catch {
      this.warning = this.label + " could not be read.";
    }
  }

  private read() {
    const data: unknown = JSON.parse(localStorage.getItem(this.key) ?? "[]");
    if (!Array.isArray(data)) throw new Error("Invalid commendations");
    for (const id of operationIds) if (data.includes(id)) this.earned.add(id);
  }

  award(id: OperationId) {
    this.earned.add(id);
    try {
      this.read();
      localStorage.setItem(this.key, JSON.stringify([...this.earned]));
      this.warning = "";
    } catch {
      this.warning = this.label + " saved in this tab only. Reset campaign to clear invalid records.";
    }
  }

  reset() {
    this.earned.clear();
    try {
      localStorage.removeItem(this.key);
      this.warning = "";
    } catch {
      this.warning = this.label + " reset only in this tab.";
    }
  }
}
