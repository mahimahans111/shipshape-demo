export type AuditActor = {
  id: string;
  team?: string;
};

export type AuditEventName =
  | "approval.requested"
  | "approval.decision_recorded"
  | "approval.completed"
  | "release.promoted";

export type AuditEvent = {
  id: string;
  name: AuditEventName;
  actor: AuditActor;
  releaseId: string;
  approvalRequestId?: string;
  occurredAt: string;
  details: Record<string, string | number | boolean>;
};

export function createAuditEvent(input: Omit<AuditEvent, "id">): AuditEvent {
  return {
    ...input,
    id: crypto.randomUUID(),
  };
}

