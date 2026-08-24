import type { IncomingMessage, ServerResponse } from "node:http";
import { policyFor } from "../config/approval-policies.ts";
import { nextEnvironment } from "../domain/release.ts";
import type { AuditRepository } from "../repositories/audit-repository.ts";
import type { ReleaseRepository } from "../repositories/release-repository.ts";
import type { ApprovalWorkflowService } from "../services/approval-workflow-service.ts";
import { ReleaseError } from "../services/release-service.ts";
import { readJson, routeParameter, sendJson } from "./http-utils.ts";

type ApprovalRouteDependencies = {
  workflow: ApprovalWorkflowService;
  releases: ReleaseRepository;
  audit: AuditRepository;
};

function decision(value: unknown): "approved" | "changes_requested" {
  if (value === "approved" || value === "changes_requested") return value;
  throw new ReleaseError("Decision must be approved or changes_requested", "INVALID");
}

export function createApprovalRoutes(dependencies: ApprovalRouteDependencies) {
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
  ): Promise<boolean> => {
    if (request.method === "GET" && url.pathname === "/api/approval-requests") {
      sendJson(response, 200, { approvalRequests: await dependencies.workflow.list() });
      return true;
    }

    const releaseId = routeParameter(
      url.pathname,
      /^\/api\/releases\/([^/]+)\/approval-requests$/,
    );
    if (request.method === "POST" && releaseId) {
      const body = await readJson(request);
      const release = await dependencies.releases.findById(releaseId);
      if (!release) throw new ReleaseError("Release not found", "NOT_FOUND");

      const target = nextEnvironment(release.environment);
      const policy = target ? policyFor(target) : undefined;
      if (!policy) throw new ReleaseError("No approval policy exists for this promotion", "CONFLICT");

      const approvalRequest = await dependencies.workflow.request(
        releaseId,
        String(body.requestedBy ?? ""),
        policy,
      );
      sendJson(response, 201, { approvalRequest });
      return true;
    }

    const decisionRequestId = routeParameter(
      url.pathname,
      /^\/api\/approval-requests\/([^/]+)\/decisions$/,
    );
    if (request.method === "POST" && decisionRequestId) {
      const body = await readJson(request);
      const approvalRequest = await dependencies.workflow.decide(decisionRequestId, {
        reviewer: String(body.reviewer ?? ""),
        team: String(body.team ?? ""),
        decision: decision(body.decision),
        ...(body.reason ? { reason: String(body.reason) } : {}),
      });
      sendJson(response, 200, { approvalRequest });
      return true;
    }

    const promotionRequestId = routeParameter(
      url.pathname,
      /^\/api\/approval-requests\/([^/]+)\/promote$/,
    );
    if (request.method === "POST" && promotionRequestId) {
      const body = await readJson(request);
      const release = await dependencies.workflow.promote(
        promotionRequestId,
        String(body.actor ?? ""),
      );
      sendJson(response, 200, { release });
      return true;
    }

    const auditReleaseId = routeParameter(
      url.pathname,
      /^\/api\/releases\/([^/]+)\/audit$/,
    );
    if (request.method === "GET" && auditReleaseId) {
      const events = await dependencies.audit.listForRelease(auditReleaseId);
      sendJson(response, 200, { events });
      return true;
    }

    return false;
  };
}

