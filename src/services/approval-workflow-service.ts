import {
  calculateExpiry,
  deriveApprovalStatus,
  validateApprovalPolicy,
  validateDecision,
  type ApprovalPolicy,
  type ApprovalRequest,
  type RecordDecisionInput,
} from "../domain/approval.ts";
import { createAuditEvent } from "../domain/audit-event.ts";
import { nextEnvironment, type Release } from "../domain/release.ts";
import type { ApprovalRepository } from "../repositories/approval-repository.ts";
import type { AuditRepository } from "../repositories/audit-repository.ts";
import type { ReleaseRepository } from "../repositories/release-repository.ts";
import type { ApprovalNotifier } from "./approval-notifier.ts";
import { ReleaseError } from "./release-service.ts";

type Clock = () => Date;
type IdGenerator = () => string;

export class ApprovalWorkflowService {
  constructor(
    private readonly releases: ReleaseRepository,
    private readonly approvals: ApprovalRepository,
    private readonly audit: AuditRepository,
    private readonly notifier: ApprovalNotifier,
    private readonly now: Clock = () => new Date(),
    private readonly id: IdGenerator = () => crypto.randomUUID(),
  ) {}

  list(): Promise<ApprovalRequest[]> {
    return this.approvals.list();
  }

  async request(
    releaseId: string,
    requestedBy: string,
    policy: ApprovalPolicy,
  ): Promise<ApprovalRequest> {
    const release = await this.releases.findById(releaseId);
    if (!release) throw new ReleaseError("Release not found", "NOT_FOUND");

    const targetEnvironment = nextEnvironment(release.environment);
    if (!targetEnvironment) {
      throw new ReleaseError("Production releases cannot be promoted", "CONFLICT");
    }
    if (policy.targetEnvironment !== targetEnvironment) {
      throw new ReleaseError(
        `Approval policy must target ${targetEnvironment}`,
        "INVALID",
      );
    }

    const policyErrors = validateApprovalPolicy(policy);
    if (policyErrors.length) throw new ReleaseError(policyErrors.join(", "), "INVALID");
    if (!requestedBy.trim()) throw new ReleaseError("Requester is required", "INVALID");

    const existing = await this.approvals.findOpenByRelease(releaseId);
    if (existing) {
      throw new ReleaseError("Release already has an open approval request", "CONFLICT");
    }

    const createdAt = this.now();
    const request: ApprovalRequest = {
      id: this.id(),
      releaseId,
      service: release.service,
      version: release.version,
      sourceEnvironment: release.environment,
      targetEnvironment,
      requestedBy: requestedBy.trim(),
      status: "pending",
      policy: structuredClone(policy),
      approvals: [],
      createdAt: createdAt.toISOString(),
      expiresAt: calculateExpiry(createdAt, policy.expiresAfterHours),
    };

    await this.approvals.save(request);
    await this.releases.save({
      ...release,
      pendingApprovalId: request.id,
      updatedAt: createdAt.toISOString(),
    });
    await this.audit.append(
      createAuditEvent({
        name: "approval.requested",
        actor: { id: requestedBy.trim() },
        releaseId,
        approvalRequestId: request.id,
        occurredAt: createdAt.toISOString(),
        details: {
          targetEnvironment,
          minimumApprovals: policy.minimumApprovals,
        },
      }),
    );
    await this.notifier.requested(request);
    return request;
  }

  async decide(id: string, input: RecordDecisionInput): Promise<ApprovalRequest> {
    const request = await this.approvals.findById(id);
    if (!request) throw new ReleaseError("Approval request not found", "NOT_FOUND");

    const currentStatus = deriveApprovalStatus(request, this.now());
    if (currentStatus !== "pending") {
      throw new ReleaseError(`Approval request is already ${currentStatus}`, "CONFLICT");
    }

    const errors = validateDecision(request, input);
    if (errors.length) throw new ReleaseError(errors.join(", "), "INVALID");

    const timestamp = this.now().toISOString();
    const updated: ApprovalRequest = {
      ...request,
      approvals: [
        ...request.approvals,
        {
          reviewer: input.reviewer.trim(),
          team: input.team.trim(),
          decision: input.decision,
          ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
          createdAt: timestamp,
        },
      ],
    };
    updated.status = deriveApprovalStatus(updated, this.now());
    if (updated.status === "approved" || updated.status === "blocked") {
      updated.decidedAt = timestamp;
    }

    await this.approvals.save(updated);
    await this.audit.append(
      createAuditEvent({
        name: "approval.decision_recorded",
        actor: { id: input.reviewer.trim(), team: input.team.trim() },
        releaseId: request.releaseId,
        approvalRequestId: request.id,
        occurredAt: timestamp,
        details: { decision: input.decision, status: updated.status },
      }),
    );
    await this.notifier.decisionRecorded(updated);
    return updated;
  }

  async promote(id: string, actor: string): Promise<Release> {
    const request = await this.approvals.findById(id);
    if (!request) throw new ReleaseError("Approval request not found", "NOT_FOUND");
    if (deriveApprovalStatus(request, this.now()) !== "approved") {
      throw new ReleaseError("Promotion does not have the required approvals", "CONFLICT");
    }

    const release = await this.releases.findById(request.releaseId);
    if (!release) throw new ReleaseError("Release not found", "NOT_FOUND");
    if (release.pendingApprovalId !== request.id) {
      throw new ReleaseError("Release approval is no longer current", "CONFLICT");
    }

    const occupied = await this.releases.findActive(release.service, request.targetEnvironment);
    if (occupied) {
      throw new ReleaseError(
        `Service already has an active ${request.targetEnvironment} release`,
        "CONFLICT",
      );
    }

    const { pendingApprovalId: _, ...releaseWithoutApproval } = release;
    const promoted: Release = {
      ...releaseWithoutApproval,
      environment: request.targetEnvironment,
      status: "queued",
      updatedAt: this.now().toISOString(),
    };
    await this.releases.save(promoted);
    await this.audit.append(
      createAuditEvent({
        name: "release.promoted",
        actor: { id: actor.trim() },
        releaseId: release.id,
        approvalRequestId: request.id,
        occurredAt: this.now().toISOString(),
        details: { environment: promoted.environment },
      }),
    );
    return promoted;
  }
}

