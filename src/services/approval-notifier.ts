import type { ApprovalRequest } from "../domain/approval.ts";

export interface ApprovalNotifier {
  requested(request: ApprovalRequest): Promise<void>;
  decisionRecorded(request: ApprovalRequest): Promise<void>;
}

export class ConsoleApprovalNotifier implements ApprovalNotifier {
  async requested(request: ApprovalRequest): Promise<void> {
    console.log(
      `[approval] ${request.requestedBy} requested ${request.targetEnvironment} approval for ${request.service}@${request.version}`,
    );
  }

  async decisionRecorded(request: ApprovalRequest): Promise<void> {
    console.log(
      `[approval] ${request.service}@${request.version} is now ${request.status}`,
    );
  }
}

export class RecordingApprovalNotifier implements ApprovalNotifier {
  readonly messages: Array<{ type: "requested" | "decision"; request: ApprovalRequest }> = [];

  async requested(request: ApprovalRequest): Promise<void> {
    this.messages.push({ type: "requested", request: structuredClone(request) });
  }

  async decisionRecorded(request: ApprovalRequest): Promise<void> {
    this.messages.push({ type: "decision", request: structuredClone(request) });
  }
}

