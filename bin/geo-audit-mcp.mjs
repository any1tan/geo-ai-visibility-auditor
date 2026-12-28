#!/usr/bin/env node
/**
 * geo-audit-mcp.mjs — Stateless Zero-Dependency GEO & AI-Search Visibility MCP Server (stdio).
 *
 * Supports both newline-delimited JSON-RPC 2.0 and `Content-Length` stdio framing.
 */

import { once } from "node:events";
import fs from "node:fs";
import { runGeoAudit, extractPageSnapshotFromHtml, generateStarterGeoArtifacts } from "../src/geo-audit-core.mjs";
import { SAMPLE_FIXTURE, fetchLiveGeoInputs } from "./geo-audit-cli.mjs";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const RESOURCE = {
  uri: "geo://spec/ai-citation-readiness-rubric-2026",
  name: "2026 GEO & AI-Search Citation Readiness Rubric (100-Point Scale)",
  description: "Deterministic scoring rubric covering OAI-SearchBot/PerplexityBot/ClaudeBot robots.txt access, /llms.txt spec, Offer/FAQPage JSON-LD, and BLUF fact tables.",
  mimeType: "text/markdown",
  text: [
    "# 2026 GEO & AI-Search Citation Readiness Rubric",
    "",
    "1. **AI Crawler Access (30 pts)**: Unblock retrieval bots (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`) in `/robots.txt` and avoid `noindex`.",
    "2. **`/llms.txt` Manifest (25 pts)**: Plain Markdown at `/llms.txt` with `# Brand`, `> Factual Summary`, `## Sections`, and >=3 canonical URLs.",
    "3. **Entity & Offer JSON-LD (25 pts)**: Valid `SoftwareApplication`/`Product`/`LocalBusiness` + explicit `offers.price` + `FAQPage`.",
    "4. **BLUF & Fact-Table Density (20 pts)**: Canonical link, >=180 SSR words, numerical/fact-bearing opening paragraph, and semantic `<table>`.",
  ].join("\n"),
};

const TOOLS = [
  {
    name: "audit_html_and_crawl_rules",
    description:
      'Deterministically score HTML + optional robots.txt + optional llms.txt on a 0-100 GEO Citation Readiness scale (ChatGPT Search, Perplexity, Claude, Google AI Overviews) and return prioritized fixes + starter /llms.txt. Pass html="SAMPLE" to test the built-in fixture.',
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Canonical URL of the page being audited (default: https://example.com/)." },
        html: { type: "string", description: 'Raw SSR HTML string, or "SAMPLE" to run the built-in sample fixture.' },
        robots_txt: { type: "string", description: "Optional raw /robots.txt content." },
        llms_txt: { type: "string", description: "Optional raw /llms.txt content." },
      },
      required: ["html"],
      additionalProperties: false,
    },
  },
  {
    name: "audit_live_url",
    description:
      "Fetch a public HTTP/HTTPS URL along with its origin /robots.txt and /llms.txt (SSRF-guarded) and compute the full 0-100 GEO & AI-Search Visibility audit.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Public https:// URL to audit." },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
  {
    name: "generate_llms_txt_and_schema",
    description:
      "Generate a standards-compliant /llms.txt Markdown manifest, AI retrieval robots.txt snippet, and SoftwareApplication Offer JSON-LD from either raw HTML or explicit brand/summary/links.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Canonical site URL, e.g. https://myproduct.com/" },
        html: { type: "string", description: "Optional HTML to extract title, summary, and links from." },
        brand_name: { type: "string", description: "Brand or product H1 title if HTML is not provided." },
        summary: { type: "string", description: "One-sentence factual product & pricing summary." },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
];

function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

async function executeTool(name, args) {
  if (name === "audit_html_and_crawl_rules") {
    if (String(args.html).trim().toUpperCase() === "SAMPLE") {
      return runGeoAudit(SAMPLE_FIXTURE);
    }
    return runGeoAudit({
      url: args.url || "https://example.com/",
      html: String(args.html || ""),
      robotsTxt: String(args.robots_txt || ""),
      llmsTxt: String(args.llms_txt || ""),
    });
  }
  if (name === "audit_live_url") {
    const live = await fetchLiveGeoInputs(String(args.url));
    return runGeoAudit(live);
  }
  if (name === "generate_llms_txt_and_schema") {
    const snap = args.html
      ? extractPageSnapshotFromHtml(String(args.html), String(args.url))
      : {
          url: String(args.url),
          canonical: String(args.url),
          title: String(args.brand_name || "Product"),
          h1s: [String(args.brand_name || "Product")],
          metaDescription: String(args.summary || ""),
          sampleLinks: [],
        };
    return generateStarterGeoArtifacts(snap);
  }
  throw new Error(`UNKNOWN_TOOL:${name}`);
}

async function handleRpcMessage(msg) {
  if (!isObject(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 Request" } };
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return null;
  if (typeof id !== "string" && !Number.isSafeInteger(id) && id !== null) {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request ID" } };
  }
  if (!isObject(params)) {
    return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid method parameters" } };
  }

  if (method === "initialize") {
    const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "2024-11-05";
    const negotiated = SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[0];
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: negotiated,
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: pkg.name, version: pkg.version },
      },
    };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "resources/list") {
    const { text: _omit, ...meta } = RESOURCE;
    return { jsonrpc: "2.0", id, result: { resources: [meta] } };
  }
  if (method === "resources/read") {
    if (params.uri !== RESOURCE.uri) {
      return { jsonrpc: "2.0", id, error: { code: -32002, message: "Resource not found" } };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: { contents: [{ uri: RESOURCE.uri, mimeType: RESOURCE.mimeType, text: RESOURCE.text }] },
    };
  }
  if (method === "tools/call") {
    const toolDef = TOOLS.find((t) => t.name === params.name);
    if (!toolDef) {
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${String(params.name)}` } };
    }
    const toolArgs = params.arguments ?? {};
    if (!isObject(toolArgs) || (toolDef.inputSchema.required || []).some((k) => !Object.hasOwn(toolArgs, k))) {
      return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing required tool arguments" } };
    }
    try {
      const value = await executeTool(params.name, toolArgs);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
          structuredContent: value,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: `GEO audit failed: ${err.message || "INVALID_INPUT"}` }],
        },
      };
    }
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

async function writeReply(message, framed) {
  const json = JSON.stringify(message);
  const wire = framed ? `Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}` : `${json}\n`;
  if (!process.stdout.write(wire)) {
    await once(process.stdout, "drain");
  }
}

async function runStdioLoop() {
  let buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin) {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const nl = buffer.indexOf(10);
      if (nl < 0) {
        if (buffer.length > MAX_BODY_BYTES) return;
        break;
      }
      const isFramed = buffer.subarray(0, 15).toString("ascii").toLowerCase().startsWith("content-length:");
      let length = 0;
      let offset = 0;
      let used = 0;

      if (isFramed) {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) {
          if (buffer.length > 1024) return;
          break;
        }
        const headerMatch = /^Content-Length:[ \t]*(\d+)(?:\r\nContent-Type:[^\r\n]+)?$/i.exec(
          buffer.subarray(0, headerEnd).toString("ascii")
        );
        if (!headerMatch || Number(headerMatch[1]) > MAX_BODY_BYTES) {
          await writeReply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid frame" } }, true);
          return;
        }
        length = Number(headerMatch[1]);
        offset = headerEnd + 4;
        used = offset + length;
        if (buffer.length < used) break;
      } else {
        if (nl > MAX_BODY_BYTES) return;
        length = nl;
        used = nl + 1;
      }

      const bodyBytes = buffer.subarray(offset, offset + length);
      buffer = buffer.subarray(used);
      const rawStr = bodyBytes.toString("utf8").trim();
      if (!isFramed && !rawStr) continue;

      let reply;
      try {
        reply = await handleRpcMessage(JSON.parse(rawStr));
      } catch {
        reply = { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
      }
      if (reply) await writeReply(reply, isFramed);
    }
  }
}

runStdioLoop();
