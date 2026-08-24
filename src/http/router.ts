import type { IncomingMessage, ServerResponse } from "node:http";
import type { ReleaseService } from "../services/release-service.ts";
import { ReleaseError } from "../services/release-service.ts";

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = Buffer.concat(chunks).toString("utf8");
  return body ? JSON.parse(body) : {};
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

export function createRouter(releases: ReleaseService) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");

      if (request.method === "GET" && url.pathname === "/api/releases") {
        sendJson(response, 200, { releases: await releases.list() });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/releases") {
        const body = (await readJson(request)) as Record<string, unknown>;
        const release = await releases.create({
          service: String(body.service ?? ""),
          version: String(body.version ?? ""),
          owner: String(body.owner ?? ""),
        });
        sendJson(response, 201, { release });
        return;
      }

      const promotion = url.pathname.match(/^\/api\/releases\/([^/]+)\/promote$/);
      if (request.method === "POST" && promotion?.[1]) {
        sendJson(response, 200, { release: await releases.promote(promotion[1]) });
        return;
      }

      sendJson(response, 404, { error: "Not found" });
    } catch (error) {
      if (error instanceof ReleaseError) {
        const status = error.code === "NOT_FOUND" ? 404 : error.code === "CONFLICT" ? 409 : 400;
        sendJson(response, status, { error: error.message });
        return;
      }
      sendJson(response, 500, { error: "Unexpected error" });
    }
  };
}

