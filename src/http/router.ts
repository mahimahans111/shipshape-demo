import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuditRepository } from "../repositories/audit-repository.ts";
import type { ReleaseRepository } from "../repositories/release-repository.ts";
import type { ApprovalWorkflowService } from "../services/approval-workflow-service.ts";
import type { ReleaseService } from "../services/release-service.ts";
import { ReleaseError } from "../services/release-service.ts";
import { createApprovalRoutes } from "./approval-routes.ts";
import { readJson, sendJson } from "./http-utils.ts";

type RouterDependencies = {
  releaseService: ReleaseService;
  releaseRepository: ReleaseRepository;
  approvalWorkflow: ApprovalWorkflowService;
  auditRepository: AuditRepository;
};

export function createRouter(dependencies: RouterDependencies) {
  const approvalRoutes = createApprovalRoutes({
    workflow: dependencies.approvalWorkflow,
    releases: dependencies.releaseRepository,
    audit: dependencies.auditRepository,
  });

  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");

      if (request.method === "GET" && url.pathname === "/api/releases") {
        sendJson(response, 200, { releases: await dependencies.releaseService.list() });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/releases") {
        const body = await readJson(request);
        const release = await dependencies.releaseService.create({
          service: String(body.service ?? ""),
          version: String(body.version ?? ""),
          owner: String(body.owner ?? ""),
        });
        sendJson(response, 201, { release });
        return;
      }

      if (await approvalRoutes(request, response, url)) return;

      sendJson(response, 404, { error: "Not found" });
    } catch (error) {
      if (error instanceof ReleaseError) {
        const status = error.code === "NOT_FOUND" ? 404 : error.code === "CONFLICT" ? 409 : 400;
        sendJson(response, status, { error: error.message });
        return;
      }
      if (error instanceof SyntaxError || error instanceof TypeError) {
        sendJson(response, 400, { error: error.message });
        return;
      }
      console.error(error);
      sendJson(response, 500, { error: "Unexpected error" });
    }
  };
}
