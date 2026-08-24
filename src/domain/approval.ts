import type { Environment } from "./release.ts";

export type ApprovalDecision = "approved" | "changes_requested";
export type ApprovalRequestStatus = "pending" | "approved" | "blocked" | "expired";

export type ApprovalPolicy = {
  targetEnvironment: Environment;
  minimumApprovals: number;
  allowedTeams: string[];
  expiresAfterHours: number;
  requireReasonForChanges: boolean;
};

export type Approval = {
  reviewer: string;
  team: string;
  decision: ApprovalDecision;
  reason?: string;
  createdAt: string;
};

export type ApprovalRequest = {
  id: string;
  releaseId: string;
  service: string;
  version: string;
  sourceEnvironment: Environment;
  targetEnvironment: Environment;
  requestedBy: string;
  status: ApprovalRequestStatus;
  policy: ApprovalPolicy;
  approvals: Approval[];
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
};

export type CreateApprovalRequestInput = {
  releaseId: string;
  requestedBy: string;
  policy: ApprovalPolicy;
};

export type RecordDecisionInput = {
  reviewer: string;
  team: string;
  decision: ApprovalDecision;
  reason?: string;
};

export type ApprovalProgress = {
  approved: number;
  required: number;
  remaining: number;
  hasBlockingDecision: boolean;
};

export function validateApprovalPolicy(policy: ApprovalPolicy): string[] {
  const errors: string[] = [];

  if (policy.targetEnvironment === "development") {
    errors.push("Development promotions do not require an approval policy");
  }
  if (policy.minimumApprovals < 1) {
    errors.push("At least one approval is required");
  }
  if (policy.minimumApprovals > 10) {
    errors.push("Approval count cannot exceed 10");
  }
  if (policy.allowedTeams.length === 0) {
    errors.push("At least one reviewer team is required");
  }
  if (policy.expiresAfterHours < 1 || policy.expiresAfterHours > 168) {
    errors.push("Approval expiry must be between 1 and 168 hours");
  }

  return errors;
}

export function validateDecision(
  request: ApprovalRequest,
  input: RecordDecisionInput,
): string[] {
  const errors: string[] = [];

  if (!input.reviewer.trim()) errors.push("Reviewer is required");
  if (!input.team.trim()) errors.push("Reviewer team is required");
  if (!request.policy.allowedTeams.includes(input.team)) {
    errors.push(`${input.team} is not allowed to approve this promotion`);
  }
  if (
    input.decision === "changes_requested" &&
    request.policy.requireReasonForChanges &&
    !input.reason?.trim()
  ) {
    errors.push("A reason is required when requesting changes");
  }

  return errors;
}

export function approvalProgress(request: ApprovalRequest): ApprovalProgress {
  const approved = request.approvals.filter((approval) => approval.decision === "approved").length;
  const hasBlockingDecision = request.approvals.some(
    (approval) => approval.decision === "changes_requested",
  );

  return {
    approved,
    required: request.policy.minimumApprovals,
    remaining: Math.max(0, request.policy.minimumApprovals - approved),
    hasBlockingDecision,
  };
}

export function deriveApprovalStatus(
  request: ApprovalRequest,
  now: Date,
): ApprovalRequestStatus {
  if (now > new Date(request.expiresAt)) return "expired";

  const progress = approvalProgress(request);
  if (progress.hasBlockingDecision) return "blocked";
  if (progress.remaining === 0) return "approved";
  return "pending";
}

export function calculateExpiry(createdAt: Date, expiresAfterHours: number): string {
  return new Date(createdAt.getTime() + expiresAfterHours * 60 * 60 * 1_000).toISOString();
}

