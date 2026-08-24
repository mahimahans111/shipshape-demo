import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  approvalProgress,
  calculateExpiry,
  deriveApprovalStatus,
  validateDecision,
  type ApprovalRequest,
} from "../src/domain/approval.ts";

function request(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: "approval_1",
    releaseId: "release_1",
    service: "checkout-api",
    version: "2.8.0",
    sourceEnvironment: "staging",
    targetEnvironment: "production",
    requestedBy: "mahima",
    status: "pending",
    policy: {
      targetEnvironment: "production",
      minimumApprovals: 2,
      allowedTeams: ["Platform", "Quality"],
      expiresAfterHours: 12,
      requireReasonForChanges: true,
    },
    approvals: [],
    createdAt: "2026-08-20T10:00:00.000Z",
    expiresAt: "2026-08-20T22:00:00.000Z",
    ...overrides,
  };
}

describe("approval domain", () => {
  it("tracks remaining approvals", () => {
    const value = request({
      approvals: [
        {
          reviewer: "anika",
          team: "Platform",
          decision: "approved",
          createdAt: "2026-08-20T11:00:00.000Z",
        },
      ],
    });

    assert.deepEqual(approvalProgress(value), {
      approved: 1,
      required: 2,
      remaining: 1,
      hasBlockingDecision: false,
    });
  });

  it("marks a request approved when the quorum is met", () => {
    const value = request({
      approvals: [
        { reviewer: "anika", team: "Platform", decision: "approved", createdAt: "2026-08-20T11:00:00.000Z" },
        { reviewer: "sam", team: "Quality", decision: "approved", createdAt: "2026-08-20T11:30:00.000Z" },
      ],
    });

    assert.equal(deriveApprovalStatus(value, new Date("2026-08-20T12:00:00.000Z")), "approved");
  });

  it("expires a request after its deadline", () => {
    assert.equal(
      deriveApprovalStatus(request(), new Date("2026-08-21T08:00:00.000Z")),
      "expired",
    );
  });

  it("requires context when a reviewer requests changes", () => {
    assert.deepEqual(
      validateDecision(request(), {
        reviewer: "sam",
        team: "Quality",
        decision: "changes_requested",
      }),
      ["A reason is required when requesting changes"],
    );
  });

  it("calculates the expiry from a policy duration", () => {
    assert.equal(
      calculateExpiry(new Date("2026-08-20T10:00:00.000Z"), 12),
      "2026-08-20T22:00:00.000Z",
    );
  });
});
