import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { SponsorRepository } from "../db/repository.js";
import { errorMessage } from "../errorMessage.js";
import { renderDashboard } from "./html.js";

export function createSponsorSignalServer(repository: SponsorRepository): Server {
  return createServer(async (request, response) => {
    try {
      await routeRequest(repository, request, response);
    } catch (error) {
      sendJson(response, 500, { error: errorMessage(error) });
    }
  });
}

async function routeRequest(
  repository: SponsorRepository,
  request: IncomingMessage,
  response: ServerResponse
): Promise<void> {
  const url = new URL(request.url || "/", "http://localhost");

  if (url.pathname === "/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/search") {
    const q = url.searchParams.get("q") || "";
    const companies = await repository.listRankedCompanies(q, 50);
    sendJson(response, 200, { companies });
    return;
  }

  if (url.pathname === "/api/metrics") {
    sendJson(response, 200, await repository.getImpactMetrics());
    return;
  }

  if (url.pathname.startsWith("/api/companies/") && url.pathname.endsWith("/note")) {
    const domain = decodeURIComponent(url.pathname.replace("/api/companies/", "").replace("/note", ""));
    const companies = await repository.listRankedCompanies(domain, 1);
    const match = companies.find((company) => company.company.domain === domain);
    sendJson(response, match ? 200 : 404, match ? { note: match.note } : { error: "Company not found" });
    return;
  }

  if (url.pathname === "/review" && request.method === "POST") {
    const body = new URLSearchParams(await readBody(request));
    const domain = body.get("domain");
    const status = body.get("status");
    if (!domain || (status !== "approved" && status !== "rejected")) {
      sendJson(response, 400, { error: "domain and status are required" });
      return;
    }

    await repository.setReviewNoteStatus(domain, status);
    response.writeHead(303, { location: url.searchParams.get("returnTo") || "/" });
    response.end();
    return;
  }

  if (url.pathname === "/") {
    const q = url.searchParams.get("q") || "";
    const companies = await repository.listRankedCompanies(q, 50);
    const metrics = await repository.getImpactMetrics();
    sendHtml(response, renderDashboard(companies, q, metrics));
    return;
  }

  sendJson(response, 404, { error: "Not found" });
}

function sendHtml(response: ServerResponse, html: string): void {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body, null, 2));
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}
