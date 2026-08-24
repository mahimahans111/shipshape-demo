import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { InMemoryReleaseRepository } from "./repositories/release-repository.ts";
import { InMemoryApprovalRepository } from "./repositories/approval-repository.ts";
import { InMemoryAuditRepository } from "./repositories/audit-repository.ts";
import { ConsoleApprovalNotifier } from "./services/approval-notifier.ts";
import { ApprovalWorkflowService } from "./services/approval-workflow-service.ts";
import { ReleaseService } from "./services/release-service.ts";
import { createRouter } from "./http/router.ts";

const seedTime = new Date().toISOString();
const repository = new InMemoryReleaseRepository([
  {
    id: "rel_checkout_128",
    service: "checkout-api",
    version: "2.8.0",
    owner: "Payments",
    environment: "staging",
    status: "healthy",
    createdAt: seedTime,
    updatedAt: seedTime,
  },
]);
const releases = new ReleaseService(repository);
const approvalRepository = new InMemoryApprovalRepository();
const auditRepository = new InMemoryAuditRepository();
const approvalWorkflow = new ApprovalWorkflowService(
  repository,
  approvalRepository,
  auditRepository,
  new ConsoleApprovalNotifier(),
);
const api = createRouter({
  releaseService: releases,
  releaseRepository: repository,
  approvalWorkflow,
  auditRepository,
});
const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    await api(request, response);
    return;
  }

  const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  try {
    const contents = await readFile(`${publicDirectory}${file}`);
    const contentType = file.endsWith(".css") ? "text/css" : file.endsWith(".js") ? "text/javascript" : "text/html";
    response.writeHead(200, { "content-type": `${contentType}; charset=utf-8` });
    response.end(contents);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`Shipshape is running at http://localhost:${port}`));
