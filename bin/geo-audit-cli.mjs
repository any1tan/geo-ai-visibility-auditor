#!/usr/bin/env node
/**
 * geo-audit-cli.mjs — Zero-dependency GEO & AI-Search Visibility CLI.
 *
 * Usage:
 *   geo-audit-cli --sample
 *   geo-audit-cli --url https://example.com [--emit-llms-txt]
 *   geo-audit-cli --html ./index.html [--robots ./robots.txt] [--llms ./llms.txt]
 */

import fs from "node:fs";
import dns from "node:dns/promises";
import net from "node:net";
import { runGeoAudit } from "../src/geo-audit-core.mjs";

export const SAMPLE_FIXTURE = {
  url: "https://acmetool.example/pricing",
  robotsTxt: [
    "User-agent: *",
    "Allow: /",
    "User-agent: GPTBot",
    "Disallow: /",
    "User-agent: PerplexityBot",
    "Disallow: /",
    "Sitemap: https://acmetool.example/sitemap.xml",
  ].join("\n"),
  llmsTxt: "",
  html: `<!doctype html>
<html lang="en">
<head>
  <title>Acme SVG Optimizer — Instant Lossless Vector Compression</title>
  <meta name="description" content="Compress SVG files up to 78% locally in your browser with zero server upload. Free single-file tier, $19 Pro batch CLI.">
  <link rel="canonical" href="https://acmetool.example/pricing">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "Acme SVG Optimizer",
    "offers": { "@type": "Offer", "price": "19.00", "priceCurrency": "USD" }
  }
  </script>
</head>
<body>
  <h1>Acme SVG Optimizer</h1>
  <p>Acme SVG Optimizer reduces vector bundle size by 45% to 78% in under 50 ms using deterministic AST path merging, 100% offline with zero server upload and a $19 lifetime batch CLI.</p>
  <table>
    <thead><tr><th>Tier</th><th>Batch Limit</th><th>Price</th></tr></thead>
    <tbody>
      <tr><td>Free Web</td><td>10 SVGs / run</td><td>$0</td></tr>
      <tr><td>Pro CLI &amp; Mac</td><td>Unlimited folders</td><td>$19 one-time</td></tr>
    </tbody>
  </table>
  <p>${"Deterministic AST precision ensures viewBox coordinates, gradients, and accessibility ARIA titles remain intact across modern React, Vue, and SwiftUI asset pipelines. ".repeat(8)}</p>
</body>
</html>`,
};

export function isPrivateIpAddress(ip) {
  if (!net.isIP(ip)) return true;
  if (ip === "127.0.0.1" || ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.") || ip.startsWith("127.")) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(ip);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  const lower = ip.toLowerCase();
  if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:") || lower.startsWith("::ffff:127.")) {
    return true;
  }
  return false;
}

export async function assertPublicHttpsUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("ONLY_HTTP_HTTPS_SUPPORTED");
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("PRIVATE_HOST_BLOCKED");
  }
  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) throw new Error("PRIVATE_IP_BLOCKED");
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIpAddress(r.address))) {
    throw new Error("PRIVATE_DNS_RESOLUTION_BLOCKED");
  }
  return parsed;
}

export async function fetchLiveGeoInputs(targetUrl, timeoutMs = 8000) {
  const parsed = await assertPublicHttpsUrl(targetUrl);
  const origin = parsed.origin;
  const headers = { "User-Agent": "Any1TanGeoAuditor/1.0 (+https://mcp.any1tan.com)" };

  const fetchText = async (u) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(u, { headers, signal: ctrl.signal, redirect: "follow" });
      if (!res.ok) return "";
      const txt = await res.text();
      return txt.slice(0, 1024 * 1024);
    } catch {
      return "";
    } finally {
      clearTimeout(timer);
    }
  };

  const [html, robotsTxt, llmsTxt] = await Promise.all([
    fetchText(parsed.href),
    fetchText(`${origin}/robots.txt`),
    fetchText(`${origin}/llms.txt`),
  ]);
  if (!html) {
    throw new Error("TARGET_HTML_UNREACHABLE");
  }
  return { url: parsed.href, html, robotsTxt, llmsTxt };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.length === 0) {
    console.log(
      [
        "geo-audit-cli v1.0.0 — GEO & AI-Search Visibility Auditor",
        "",
        "Options:",
        "  --sample                Run deterministic audit on built-in sample fixture",
        "  --url <https://...>     Fetch live URL + /robots.txt + /llms.txt and audit",
        "  --html <file>           Audit local HTML file",
        "  --robots <file>         Optional local robots.txt file",
        "  --llms <file>           Optional local llms.txt file",
        "  --emit-llms-txt         Print only the generated /llms.txt manifest",
        "  --json                  Output full structured JSON report",
      ].join("\n")
    );
    process.exit(0);
  }

  const getFlag = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
  };

  let inputs;
  if (args.includes("--sample")) {
    inputs = SAMPLE_FIXTURE;
  } else if (getFlag("--url")) {
    inputs = await fetchLiveGeoInputs(getFlag("--url"));
  } else if (getFlag("--html")) {
    const htmlPath = getFlag("--html");
    const robotsPath = getFlag("--robots");
    const llmsPath = getFlag("--llms");
    inputs = {
      url: getFlag("--origin") || "https://local.audit/",
      html: fs.readFileSync(htmlPath, "utf8"),
      robotsTxt: robotsPath && fs.existsSync(robotsPath) ? fs.readFileSync(robotsPath, "utf8") : "",
      llmsTxt: llmsPath && fs.existsSync(llmsPath) ? fs.readFileSync(llmsPath, "utf8") : "",
    };
  } else {
    console.error("Error: specify --sample, --url <https://...>, or --html <path>");
    process.exit(2);
  }

  const report = runGeoAudit(inputs);
  if (args.includes("--emit-llms-txt")) {
    process.stdout.write(report.starter_artifacts.llms_txt + "\n");
    return;
  }
  if (args.includes("--json")) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    return;
  }

  console.log(`GEO Citation Readiness: ${report.total_score}/100 (Grade ${report.grade}) — ${report.audited_url}`);
  console.log(
    `  AI Crawlers: ${report.breakdown.ai_crawler_access_30}/30 | /llms.txt: ${report.breakdown.llms_txt_manifest_25}/25 | JSON-LD: ${report.breakdown.entity_offer_jsonld_25}/25 | BLUF & Tables: ${report.breakdown.bluf_fact_density_20}/20`
  );
  for (const fix of report.prioritized_fixes) {
    console.log(`  [${fix.priority} +${fix.impact_pts}pts] ${fix.action}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`geo-audit-cli error: ${err.message}`);
    process.exit(1);
  });
}
