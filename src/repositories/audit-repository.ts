import type { AuditEvent } from "../domain/audit-event.ts";

export interface AuditRepository {
  append(event: AuditEvent): Promise<void>;
  listForRelease(releaseId: string): Promise<AuditEvent[]>;
}

export class InMemoryAuditRepository implements AuditRepository {
  readonly #events: AuditEvent[] = [];

  async append(event: AuditEvent): Promise<void> {
    this.#events.push(structuredClone(event));
  }

  async listForRelease(releaseId: string): Promise<AuditEvent[]> {
    return this.#events
      .filter((event) => event.releaseId === releaseId)
      .map((event) => structuredClone(event))
      .sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));
  }
}

