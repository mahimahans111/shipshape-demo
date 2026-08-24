import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ApprovalPolicy } from "../src/domain/approval.ts";
import { InMemoryApprovalRepository } from "../src/repositories/approval-repository.ts";
import { InMemoryAuditRepository } from "../src/repositories/audit-repository.ts";
import { InMemoryReleaseRepository } from "../src/repositories/release-repository.ts";
import { RecordingApprovalNotifier } from "../src/services/approval-notifier.ts";
import { ApprovalWorkflowService } from "../src/services/approval-workflow-service.ts";

const now = () => new Date("2026-08-20T10:00:00.000Z");
const productionPolicy: ApprovalPolicy = {
  targetEnvironment: "production",
  minimumApprovals: 2,
  allowedTeams: ["Platform", "Quality"],
  expiresAfterHours: 12,
  requireReasonForChanges: true,
};

function setup() {
  const releases = new InMemoryReleaseRepository([
    {
      id: "release_1",
      service: "checkout-api",
      version: "2.8.0",
      owner: "Payments",
      environment: "staging",
      status: "healthy",
      createdAt: now().toISOString(),
      updatedAt: now().toISOString(),
    },
  ]);
  const approvals = new InMemoryApprovalRepository();
  const audit = new InMemoryAuditRepository();
  const notifier = new RecordingApprovalNotifier();
  const service = new ApprovalWorkflowService(
    releases,
    approvals,
    audit,
    notifier,
    now,
    () => "approval_1",
  );
  return { releases, approvals, audit, notifier, service };
}

describe("ApprovalWorkflowService", () => {
  it("creates an approval request and links it to the release", async () => {
    const { service, releases, notifier } = setup();

    const request = await service.request("release_1", "mahima", productionPolicy);

    assert.equal(request.id, "approval_1");
    assert.equal(request.targetEnvironment, "production");
    assert.equal(request.expiresAt, "2026-08-20T22:00:00.000Z");
    assert.equal((await releases.findById("release_1"))?.pendingApprovalId, "approval_1");
    assert.equal(notifier.messages[0]?.type, "requested");
  });

  it("records decisions and marks a request approved at quorum", async () => {
    const { service } = setup();
    await service.request("release_1", "mahima", productionPolicy);

    await service.decide("approval_1", {
      reviewer: "anika",
      team: "Platform",
      decision: "approved",
    });
    const request = await service.decide("approval_1", {
      reviewer: "sam",
      team: "Quality",
      decision: "approved",
    });

    assert.equal(request.status, "approved");
    assert.equal(request.approvals.length, 2);
  });

  it("promotes a release after the request is approved", async () => {
    const { service, audit } = setup();
    await service.request("release_1", "mahima", productionPolicy);
    await service.decide("approval_1", { reviewer: "anika", team: "Platform", decision: "approved" });
    await service.decide("approval_1", { reviewer: "sam", team: "Quality", decision: "approved" });

    const release = await service.promote("approval_1", "mahima");

    assert.equal(release.environment, "production");
    assert.equal(release.pendingApprovalId, undefined);
    assert.equal((await audit.listForRelease("release_1")).at(-1)?.name, "release.promoted");
  });
});
