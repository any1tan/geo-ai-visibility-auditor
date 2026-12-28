import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseRobotsTxt,
  evaluateBotAccess,
  auditLlmsTxt,
  runGeoAudit,
} from "../src/geo-audit-core.mjs";
import { verifyProLicenseToken, bytesToBase64Url } from "../src/license-ecdsa.mjs";
import { isPrivateIpAddress, SAMPLE_FIXTURE } from "../bin/geo-audit-cli.mjs";

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("parseRobotsTxt and evaluateBotAccess respect RFC 9309 specific-agent and longest-match precedence", () => {
  const robots = parseRobotsTxt(`
    User-agent: *
    Disallow: /private
    Allow: /

    User-agent: PerplexityBot
    Disallow: /
    Allow: /docs/public

    User-agent: OAI-SearchBot
    Allow: /
  `);

  assert.equal(evaluateBotAccess(robots, "OAI-SearchBot", "/pricing").allowed, true);
  assert.equal(evaluateBotAccess(robots, "PerplexityBot", "/pricing").allowed, false);
  assert.equal(evaluateBotAccess(robots, "PerplexityBot", "/docs/public/api").allowed, true);
  assert.equal(evaluateBotAccess(robots, "ClaudeBot", "/private/admin").allowed, false);
  assert.equal(evaluateBotAccess(robots, "ClaudeBot", "/tools").allowed, true);
});

test("auditLlmsTxt rejects SPA HTML soft-404 and scores valid llmstxt.org Markdown 25/25", () => {
  const soft404 = auditLlmsTxt("<!DOCTYPE html><html><body>Not Found</body></html>");
  assert.equal(soft404.present, false);
  assert.equal(soft404.isHtml404Fallback, true);
  assert.equal(soft404.score25, 0);

  const valid = auditLlmsTxt(`# Acme Vector Studio

> Offline SVG compression & batch CLI ($19 lifetime Pro).

## Core Resources
- [Web Workbench](https://acme.example/): Zero-upload browser compressor
- [Pricing](https://acme.example/pricing): Free vs $19 Pro CLI comparison
- [Documentation](https://acme.example/docs): CLI flags and exit codes
`);
  assert.equal(valid.present, true);
  assert.equal(valid.score25, 25);
  assert.equal(valid.issues.length, 0);
});

test("runGeoAudit computes deterministic score, flags blocked PerplexityBot, and generates compliant starter /llms.txt", () => {
  const report = runGeoAudit(SAMPLE_FIXTURE);
  assert.ok(report.total_score >= 50 && report.total_score <= 75);
  const perplexity = report.ai_bot_matrix.find((b) => b.agent === "PerplexityBot");
  assert.equal(perplexity.allowed, false);
  assert.equal(report.json_ld.has_primary_entity, true);
  assert.equal(report.json_ld.has_explicit_price, true);

  // Generated starter llms.txt must itself score >= 23/25
  const reAudit = auditLlmsTxt(report.starter_artifacts.llms_txt);
  assert.ok(reAudit.score25 >= 23);
});

test("SSRF IP guard blocks loopback, RFC1918, and IPv6 ULA/link-local addresses", () => {
  assert.equal(isPrivateIpAddress("127.0.0.1"), true);
  assert.equal(isPrivateIpAddress("10.0.0.8"), true);
  assert.equal(isPrivateIpAddress("172.20.1.4"), true);
  assert.equal(isPrivateIpAddress("192.168.1.1"), true);
  assert.equal(isPrivateIpAddress("169.254.169.254"), true);
  assert.equal(isPrivateIpAddress("::1"), true);
  assert.equal(isPrivateIpAddress("fe80::1"), true);
  assert.equal(isPrivateIpAddress("93.184.216.34"), false);
});

test("ECDSA P-256 offline license verifier accepts valid WebCrypto signature and rejects tampered or expired tokens", async () => {
  const { publicKey, privateKey } = await globalThis.crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const pubJwk = await globalThis.crypto.subtle.exportKey("jwk", publicKey);

  const payloadB64 = bytesToBase64Url(
    new TextEncoder().encode(
      JSON.stringify({ sku: "geo-auditor-pro", sub: "agency@client.io", tier: "agency_pro", exp: 2000000000 })
    )
  );
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    new TextEncoder().encode(`GEO1.${payloadB64}`)
  );
  const token = `GEO1.${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;

  const ok = await verifyProLicenseToken(token, { publicJwk: pubJwk, nowMs: 1800000000000 });
  assert.equal(ok.valid, true);
  assert.equal(ok.licensed_to, "agency@client.io");

  const expired = await verifyProLicenseToken(token, { publicJwk: pubJwk, nowMs: 2100000000000 });
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, "license_expired");

  const tampered = `GEO1.${payloadB64}.` + "A".repeat(86);
  const bad = await verifyProLicenseToken(tampered, { publicJwk: pubJwk });
  assert.equal(bad.valid, false);
});

test("CLI --sample --json and MCP stdio server (newline & Content-Length framing) execute cleanly", async () => {
  const cliOut = execFileSync(process.execPath, [path.join(PKG_ROOT, "bin/geo-audit-cli.mjs"), "--sample", "--json"], {
    encoding: "utf8",
  });
  const parsedCli = JSON.parse(cliOut);
  assert.equal(parsedCli.audited_url, "https://acmetool.example/pricing");

  // Test MCP server over stdio
  const proc = spawn(process.execPath, [path.join(PKG_ROOT, "bin/geo-audit-mcp.mjs")], {
    stdio: ["pipe", "pipe", "pipe"],
  });

  const replies = [];
  let stdoutBuf = "";
  proc.stdout.setEncoding("utf8");
  proc.stdout.on("data", (chunk) => {
    stdoutBuf += chunk;
    const lines = stdoutBuf.split("\n");
    stdoutBuf = lines.pop();
    for (const line of lines) {
      if (line.trim().startsWith("{")) replies.push(JSON.parse(line));
    }
  });

  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }) + "\n");
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");
  proc.stdin.write(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "audit_html_and_crawl_rules", arguments: { html: "SAMPLE" } },
    }) + "\n"
  );
  proc.stdin.end();

  await new Promise((resolve) => proc.on("close", resolve));
  assert.equal(replies.length, 3);
  assert.equal(replies[0].result.serverInfo.name, "geo-ai-visibility-auditor");
  assert.equal(replies[1].result.tools.length, 3);
  assert.equal(replies[2].result.structuredContent.audited_url, "https://acmetool.example/pricing");

  // Verify MV3 manifest & packaged zip exist
  const manifest = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, "extension/manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting", "storage"]);
  assert.equal(fs.existsSync(path.join(PKG_ROOT, "dist/geo-ai-visibility-auditor-mv3-v1.0.0.zip")), true);
});
