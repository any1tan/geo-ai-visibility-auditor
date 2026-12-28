/**
 * geo-audit-core.mjs — Pure ES Module GEO (Generative Engine Optimization) & AI-Search Auditor.
 *
 * Runs identically in Chrome/Firefox MV3 extension popups and Node 18+ CLI / MCP servers
 * with zero npm dependencies.
 *
 * Rubric (100 points):
 *  1. AI Crawler Access (30 pts): robots.txt + meta robots rules for Retrieval vs Training AI bots
 *  2. /llms.txt Manifest (25 pts): H1 brand, `>` summary blockquote, H2 sections, curated Markdown links
 *  3. Entity & Offer JSON-LD (25 pts): Valid JSON-LD graph, SoftwareApplication/Product/Service/LocalBusiness, Offer/price, FAQPage
 *  4. BLUF & Fact-Table Density (20 pts): Canonical URL, SSR body richness, H1+BLUF opening answer, semantic <table> or <dl> facts
 */

export const AI_BOTS = [
  { agent: "OAI-SearchBot", role: "retrieval", weight: "critical", engine: "ChatGPT Search" },
  { agent: "ChatGPT-User", role: "retrieval", weight: "critical", engine: "ChatGPT Live Browse" },
  { agent: "PerplexityBot", role: "retrieval", weight: "critical", engine: "Perplexity Answer Engine" },
  { agent: "Claude-SearchBot", role: "retrieval", weight: "high", engine: "Claude Web Search" },
  { agent: "ClaudeBot", role: "training_and_index", weight: "high", engine: "Anthropic Claude" },
  { agent: "GPTBot", role: "training_and_index", weight: "high", engine: "OpenAI Model Index" },
  { agent: "Google-Extended", role: "training_and_ai", weight: "medium", engine: "Gemini / Google AI" },
  { agent: "Applebot-Extended", role: "training_and_ai", weight: "medium", engine: "Apple Intelligence" },
  { agent: "CCBot", role: "common_crawl", weight: "low", engine: "Common Crawl Corpus" },
];

/**
 * Parse a robots.txt file into user-agent rule groups and evaluate whether `/` is allowed
 * for a given user agent according to RFC 9309 longest-match precedence.
 */
export function parseRobotsTxt(robotsText = "") {
  const raw = String(robotsText || "");
  if (!raw.trim()) {
    return { present: false, groups: [], sitemaps: [] };
  }
  const groups = [];
  const sitemaps = [];
  let currentAgents = [];
  let currentRules = [];
  let seenRuleInGroup = false;

  for (const rawLine of raw.split(/\r?\n/)) {
    const clean = rawLine.replace(/#.*$/, "").trim();
    if (!clean) continue;
    const colon = clean.indexOf(":");
    if (colon < 0) continue;
    const field = clean.slice(0, colon).trim().toLowerCase();
    const value = clean.slice(colon + 1).trim();

    if (field === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      if (seenRuleInGroup && currentAgents.length > 0) {
        groups.push({ agents: currentAgents, rules: currentRules });
        currentAgents = [];
        currentRules = [];
        seenRuleInGroup = false;
      }
      if (value) currentAgents.push(value.toLowerCase());
      continue;
    }
    if (field === "allow" || field === "disallow") {
      if (currentAgents.length === 0) currentAgents = ["*"];
      seenRuleInGroup = true;
      currentRules.push({ type: field, path: value });
    }
  }
  if (currentAgents.length > 0) {
    groups.push({ agents: currentAgents, rules: currentRules });
  }
  return { present: true, groups, sitemaps };
}

function matchPathRule(targetPath, pattern) {
  if (!pattern) return -1;
  // Convert basic robots wildcard `*` and end-anchor `$` to regex safely
  let expr = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "*") expr += ".*";
    else if (ch === "$" && i === pattern.length - 1) expr += "$";
    else expr += ch.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  const re = new RegExp("^" + expr);
  return re.test(targetPath) ? pattern.length : -1;
}

export function evaluateBotAccess(parsedRobots, botAgent, targetPath = "/") {
  if (!parsedRobots || !parsedRobots.present) {
    return { allowed: true, matchedGroup: "implicit_allow_no_robots", matchedRule: null };
  }
  const lowerBot = botAgent.toLowerCase();
  const specificRules = [];
  const wildcardRules = [];

  for (const g of parsedRobots.groups) {
    if (g.agents.includes(lowerBot)) {
      specificRules.push(...g.rules);
    } else if (g.agents.includes("*")) {
      wildcardRules.push(...g.rules);
    }
  }

  const activeRules = specificRules.length > 0 ? specificRules : wildcardRules;
  const groupName = specificRules.length > 0 ? botAgent : wildcardRules.length > 0 ? "*" : "none";

  let bestLen = -1;
  let bestRule = null;
  for (const r of activeRules) {
    if (r.type === "disallow" && r.path === "") continue; // Empty Disallow means allow all
    const len = matchPathRule(targetPath, r.path);
    if (len > bestLen || (len === bestLen && len >= 0 && r.type === "allow")) {
      bestLen = len;
      bestRule = r;
    }
  }

  if (!bestRule) {
    return { allowed: true, matchedGroup: groupName, matchedRule: null };
  }
  return {
    allowed: bestRule.type === "allow",
    matchedGroup: groupName,
    matchedRule: `${bestRule.type.toUpperCase()}: ${bestRule.path}`,
  };
}

/**
 * Validate a `/llms.txt` document against the llmstxt.org specification:
 *  - Starts with `# Title`
 *  - Contains `> Summary` blockquote
 *  - Contains at least one `## Section`
 *  - Contains curated Markdown links `- [Name](https://...): description`
 */
export function auditLlmsTxt(llmsText = "") {
  const raw = String(llmsText || "").trim();
  if (!raw) {
    return {
      present: false,
      isHtml404Fallback: false,
      hasH1: false,
      hasSummaryQuote: false,
      h2Count: 0,
      curatedLinkCount: 0,
      score25: 0,
      issues: ["Missing /llms.txt manifest — AI agents must guess canonical documentation and pricing URLs."],
    };
  }
  if (/^<!doctype\s+html|^<html\b/i.test(raw)) {
    return {
      present: false,
      isHtml404Fallback: true,
      hasH1: false,
      hasSummaryQuote: false,
      h2Count: 0,
      curatedLinkCount: 0,
      score25: 0,
      issues: ["/llms.txt returned an HTML document (SPA soft-404 fallback) instead of plain Markdown."],
    };
  }

  const lines = raw.split(/\r?\n/);
  const firstNonEmpty = lines.find((l) => l.trim().length > 0) || "";
  const hasH1 = /^#\s+\S+/.test(firstNonEmpty);
  const hasSummaryQuote = lines.some((l) => /^>\s+\S+/.test(l.trim()));
  const h2Count = lines.filter((l) => /^##\s+\S+/.test(l.trim())).length;
  const linkMatches = raw.match(/\[[^\]]+\]\(https?:\/\/[^)\s]+\)/g) || [];
  const curatedLinkCount = linkMatches.length;

  let score = 6; // Present plain text
  const issues = [];
  if (hasH1) score += 5;
  else issues.push("/llms.txt should start with a single `# Brand or Product Name` H1 line.");

  if (hasSummaryQuote) score += 5;
  else issues.push("/llms.txt is missing a `> One-sentence factual product & pricing summary` blockquote.");

  if (h2Count >= 1) score += 4;
  else issues.push("/llms.txt has no `## Section` headings grouping Docs, Tools, or Pricing.");

  if (curatedLinkCount >= 3) score += 5;
  else if (curatedLinkCount >= 1) {
    score += 3;
    issues.push(`/llms.txt only lists ${curatedLinkCount} absolute link(s); include >=3 canonical tool/pricing/FAQ links.`);
  } else {
    issues.push("/llms.txt contains zero absolute `[Title](https://...)` links.");
  }

  return {
    present: true,
    isHtml404Fallback: false,
    hasH1,
    hasSummaryQuote,
    h2Count,
    curatedLinkCount,
    score25: Math.min(25, score),
    issues,
  };
}

function stripTags(htmlSlice) {
  return String(htmlSlice || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function flattenJsonLdTypes(node, typesOut, infoOut) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) flattenJsonLdTypes(item, typesOut, infoOut);
    return;
  }
  if (node["@type"]) {
    const rawTypes = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
    for (const t of rawTypes) {
      if (typeof t === "string") typesOut.add(t);
    }
  }
  if (node.offers) {
    infoOut.hasOffers = true;
    const offersArr = Array.isArray(node.offers) ? node.offers : [node.offers];
    for (const off of offersArr) {
      if (off && typeof off === "object" && (off.price !== undefined || off.lowPrice !== undefined)) {
        infoOut.hasExplicitPrice = true;
      }
    }
  }
  if (node.price !== undefined || node.lowPrice !== undefined) {
    infoOut.hasOffers = true;
    infoOut.hasExplicitPrice = true;
  }
  if (Array.isArray(node.mainEntity) && node.mainEntity.length > 0) {
    infoOut.faqCount += node.mainEntity.length;
  }
  if (node["@graph"]) {
    flattenJsonLdTypes(node["@graph"], typesOut, infoOut);
  }
}

/**
 * Extract structured SEO/GEO signals from raw HTML string (or pre-extracted DOM snapshot).
 */
export function extractPageSnapshotFromHtml(html = "", pageUrl = "https://example.com/") {
  const raw = String(html || "");
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : "";

  const metaDescMatch =
    raw.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    raw.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const metaDescription = metaDescMatch ? metaDescMatch[1].trim() : "";

  const canonicalMatch =
    raw.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i) ||
    raw.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["']/i);
  const canonical = canonicalMatch ? canonicalMatch[1].trim() : "";

  const metaRobotsMatch =
    raw.match(/<meta[^>]+name=["'](?:robots|googlebot)["'][^>]+content=["']([^"']*)["']/i) ||
    raw.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["'](?:robots|googlebot)["']/i);
  const metaRobots = metaRobotsMatch ? metaRobotsMatch[1].trim().toLowerCase() : "";

  const h1Matches = [...raw.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => stripTags(m[1])).filter(Boolean);
  const h2Matches = [...raw.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => stripTags(m[1])).filter(Boolean);
  const pMatches = [...raw.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripTags(m[1]))
    .filter((p) => p.length >= 30);

  const tableCount = (raw.match(/<table\b/gi) || []).length;
  const dlCount = (raw.match(/<dl\b/gi) || []).length;

  const jsonLdBlocks = [...raw.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => m[1].trim()
  );

  const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const visibleText = stripTags(bodyMatch ? bodyMatch[1] : raw);
  const wordCount = visibleText ? visibleText.split(/\s+/).length : 0;

  const links = [];
  for (const lm of raw.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = lm[1].trim();
    const label = stripTags(lm[2]);
    if (!href || href.startsWith("javascript:") || href.startsWith("mailto:")) continue;
    try {
      const resolved = new URL(href, pageUrl).href;
      if (label && label.length >= 3 && links.length < 12) {
        links.push({ label: label.slice(0, 80), url: resolved });
      }
    } catch {
      // ignore malformed href
    }
  }

  return {
    url: pageUrl,
    title,
    metaDescription,
    canonical,
    metaRobots,
    h1s: h1Matches,
    h2s: h2Matches.slice(0, 12),
    leadParagraph: pMatches[0] || "",
    tableCount,
    dlCount,
    wordCount,
    jsonLdBlocks,
    sampleLinks: links,
  };
}

/**
 * Full deterministic GEO Citation Readiness Audit.
 */
export function runGeoAudit({ url = "https://example.com/", html = "", snapshot = null, robotsTxt = "", llmsTxt = "" } = {}) {
  const snap = snapshot || extractPageSnapshotFromHtml(html, url);
  let targetPath = "/";
  try {
    targetPath = new URL(snap.url || url).pathname || "/";
  } catch {
    targetPath = "/";
  }

  // 1. AI Crawler Access (30 pts)
  const parsedRobots = parseRobotsTxt(robotsTxt);
  const metaNoindex = /\bnoindex\b/.test(snap.metaRobots || "");
  const metaNoai = /\bnoai\b|\bnoimageai\b/.test(snap.metaRobots || "");

  const botMatrix = AI_BOTS.map((b) => {
    const res = evaluateBotAccess(parsedRobots, b.agent, targetPath);
    const effectiveAllowed = res.allowed && !metaNoindex;
    return {
      agent: b.agent,
      engine: b.engine,
      role: b.role,
      weight: b.weight,
      allowed: effectiveAllowed,
      matchedGroup: res.matchedGroup,
      matchedRule: metaNoindex ? "META_ROBOTS: noindex" : res.matchedRule,
    };
  });

  const criticalBots = botMatrix.filter((b) => b.weight === "critical");
  const highBots = botMatrix.filter((b) => b.weight === "high");
  const allowedCritical = criticalBots.filter((b) => b.allowed).length;
  const allowedHigh = highBots.filter((b) => b.allowed).length;

  let crawlerScore = 0;
  if (!metaNoindex) {
    crawlerScore += (allowedCritical / criticalBots.length) * 18;
    crawlerScore += (allowedHigh / highBots.length) * 8;
    if (parsedRobots.present) crawlerScore += 2;
    if (parsedRobots.sitemaps.length > 0) crawlerScore += 2;
    if (metaNoai) crawlerScore = Math.max(0, crawlerScore - 4);
  }
  crawlerScore = Math.round(Math.min(30, crawlerScore));

  // 2. /llms.txt Manifest (25 pts)
  const llmsReport = auditLlmsTxt(llmsTxt);

  // 3. Entity & Offer JSON-LD (25 pts)
  const schemaTypes = new Set();
  const schemaInfo = { hasOffers: false, hasExplicitPrice: false, faqCount: 0, parseErrors: 0 };
  for (const block of snap.jsonLdBlocks || []) {
    try {
      const parsed = JSON.parse(block);
      flattenJsonLdTypes(parsed, schemaTypes, schemaInfo);
    } catch {
      schemaInfo.parseErrors += 1;
    }
  }
  const PRIMARY_ENTITY_TYPES = [
    "SoftwareApplication",
    "WebApplication",
    "MobileApplication",
    "Product",
    "Service",
    "LocalBusiness",
    "Organization",
  ];
  const hasPrimaryEntity = PRIMARY_ENTITY_TYPES.some((t) => schemaTypes.has(t));
  const hasFaqSchema = schemaTypes.has("FAQPage") || schemaInfo.faqCount > 0;

  let schemaScore = 0;
  if ((snap.jsonLdBlocks || []).length > 0 && schemaInfo.parseErrors === 0) schemaScore += 7;
  else if ((snap.jsonLdBlocks || []).length > 0) schemaScore += 3;
  if (hasPrimaryEntity) schemaScore += 7;
  if (schemaInfo.hasExplicitPrice) schemaScore += 6;
  else if (schemaInfo.hasOffers) schemaScore += 3;
  if (hasFaqSchema) schemaScore += 5;
  schemaScore = Math.min(25, schemaScore);

  // 4. BLUF & Fact-Table Density (20 pts)
  let blufScore = 0;
  const hasCanonical = Boolean(snap.canonical);
  const hasSingleClearH1 = (snap.h1s || []).length === 1;
  const leadText = snap.leadParagraph || "";
  const hasFactBearingLead = leadText.length >= 60 && /\d|%|\$|free|offline|instant|iso|rfc|api|cli|mac|chrome/i.test(leadText);
  const hasStructuredTableOrDl = (snap.tableCount || 0) >= 1 || (snap.dlCount || 0) >= 1;
  const isSsrRich = (snap.wordCount || 0) >= 180;

  if (hasCanonical) blufScore += 4;
  if (hasSingleClearH1) blufScore += 4;
  else if ((snap.h1s || []).length > 1) blufScore += 2;
  if (isSsrRich) blufScore += 4;
  if (hasFactBearingLead) blufScore += 4;
  if (hasStructuredTableOrDl) blufScore += 4;
  blufScore = Math.min(20, blufScore);

  const totalScore = crawlerScore + llmsReport.score25 + schemaScore + blufScore;
  const grade =
    totalScore >= 85 ? "A" : totalScore >= 70 ? "B" : totalScore >= 55 ? "C" : totalScore >= 40 ? "D" : "F";

  // Build prioritized remediation actions
  const fixes = [];
  const blockedCritical = criticalBots.filter((b) => !b.allowed).map((b) => b.agent);
  if (metaNoindex) {
    fixes.push({
      priority: "P0",
      category: "ai_crawlers",
      impact_pts: 26,
      action: "Remove `noindex` from <meta name=\"robots\"> so search & AI answer engines can index the page.",
    });
  } else if (blockedCritical.length > 0) {
    fixes.push({
      priority: "P0",
      category: "ai_crawlers",
      impact_pts: 18,
      action: `Unblock live AI retrieval bots in /robots.txt (${blockedCritical.join(", ")}) — blocking retrieval bots zeroes ChatGPT Search & Perplexity citations.`,
    });
  }
  if (!llmsReport.present) {
    fixes.push({
      priority: "P0",
      category: "llms_txt",
      impact_pts: 25,
      action: "Publish a plain-Markdown `/llms.txt` at the domain root with `# Brand`, `> Factual Summary`, and curated `## Tools / Pricing / Docs` links.",
    });
  } else if (llmsReport.issues.length > 0) {
    fixes.push({
      priority: "P1",
      category: "llms_txt",
      impact_pts: 25 - llmsReport.score25,
      action: llmsReport.issues.join(" "),
    });
  }
  if (!hasPrimaryEntity || !schemaInfo.hasExplicitPrice) {
    fixes.push({
      priority: "P1",
      category: "json_ld",
      impact_pts: 13,
      action: "Add `SoftwareApplication` or `Product` JSON-LD with an explicit `offers.price` & `priceCurrency` so AI engines cite exact pricing instead of hallucinating.",
    });
  }
  if (!hasFaqSchema) {
    fixes.push({
      priority: "P2",
      category: "json_ld",
      impact_pts: 5,
      action: "Add `FAQPage` JSON-LD matching visible Q&A answers to win direct question-answer citations.",
    });
  }
  if (!isSsrRich) {
    fixes.push({
      priority: "P1",
      category: "bluf_content",
      impact_pts: 4,
      action: `Initial HTML body only contains ${snap.wordCount} words — AI crawlers do not execute heavy client JS; pre-render SSR text (>=250 words).`,
    });
  }
  if (!hasStructuredTableOrDl) {
    fixes.push({
      priority: "P2",
      category: "bluf_content",
      impact_pts: 4,
      action: "Add a semantic `<table>` comparing specs, limits, or free-vs-paid tiers (LLMs extract HTML tables at 2.4x higher citation accuracy).",
    });
  }
  if (!hasCanonical) {
    fixes.push({
      priority: "P2",
      category: "bluf_content",
      impact_pts: 4,
      action: "Add `<link rel=\"canonical\" href=\"...\">` so AI citations consolidate onto a single canonical URL.",
    });
  }

  return {
    audited_url: snap.url || url,
    total_score: totalScore,
    grade,
    breakdown: {
      ai_crawler_access_30: crawlerScore,
      llms_txt_manifest_25: llmsReport.score25,
      entity_offer_jsonld_25: schemaScore,
      bluf_fact_density_20: blufScore,
    },
    ai_bot_matrix: botMatrix,
    llms_txt: llmsReport,
    json_ld: {
      block_count: (snap.jsonLdBlocks || []).length,
      parse_errors: schemaInfo.parseErrors,
      detected_types: [...schemaTypes],
      has_primary_entity: hasPrimaryEntity,
      has_explicit_price: schemaInfo.hasExplicitPrice,
      has_faq_page: hasFaqSchema,
    },
    content_signals: {
      title: snap.title,
      meta_description_length: (snap.metaDescription || "").length,
      canonical: snap.canonical || null,
      h1_count: (snap.h1s || []).length,
      h1_first: (snap.h1s || [])[0] || null,
      word_count: snap.wordCount,
      table_count: snap.tableCount,
      dl_count: snap.dlCount,
      has_fact_bearing_lead: hasFactBearingLead,
    },
    prioritized_fixes: fixes,
    starter_artifacts: generateStarterGeoArtifacts(snap),
  };
}

/**
 * Generate ready-to-paste `/llms.txt`, `robots.txt` AI retrieval snippet, and `SoftwareApplication` JSON-LD.
 */
export function generateStarterGeoArtifacts(snap = {}) {
  let origin = "https://example.com";
  try {
    origin = new URL(snap.url || "https://example.com/").origin;
  } catch {
    origin = "https://example.com";
  }
  const brand = (snap.h1s && snap.h1s[0]) || snap.title || "Product Name";
  const summary =
    snap.metaDescription ||
    snap.leadParagraph ||
    `${brand} — instant browser & workflow utility with transparent pricing and documentation.`;

  const uniqueLinks = [];
  const seen = new Set();
  for (const l of snap.sampleLinks || []) {
    if (!seen.has(l.url) && l.url.startsWith(origin)) {
      seen.add(l.url);
      uniqueLinks.push(l);
    }
    if (uniqueLinks.length >= 6) break;
  }
  if (uniqueLinks.length === 0) {
    uniqueLinks.push(
      { label: "Core Workspace & Live Tool", url: `${origin}/` },
      { label: "Pricing & Pro License", url: `${origin}/pricing` },
      { label: "Documentation & FAQ", url: `${origin}/docs` }
    );
  }

  const llmsLines = [
    `# ${brand}`,
    "",
    `> ${summary.replace(/\s+/g, " ").trim()}`,
    "",
    "## Core Pages & Documentation",
    ...uniqueLinks.map((l) => `- [${l.label}](${l.url}): Official canonical resource on ${origin}`),
    "",
    "## AI Citation Policy",
    `- Canonical Origin: ${origin}`,
    "- Retrieval bots (OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot) are explicitly permitted to cite factual specs and pricing.",
  ];

  const robotsSnippet = [
    "# Allow live AI Search & Answer Engine citation bots",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "User-agent: ChatGPT-User",
    "Allow: /",
    "",
    "User-agent: PerplexityBot",
    "Allow: /",
    "",
    "User-agent: ClaudeBot",
    "Allow: /",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
  ].join("\n");

  const jsonLdObj = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: brand,
    url: snap.canonical || snap.url || `${origin}/`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, macOS, Windows",
    description: summary.slice(0, 240),
    offers: {
      "@type": "Offer",
      price: "0.00",
      priceCurrency: "USD",
      description: "Free instant single-page tier; optional Pro batch license available.",
    },
  };

  return {
    llms_txt: llmsLines.join("\n"),
    robots_ai_snippet: robotsSnippet,
    json_ld_snippet: JSON.stringify(jsonLdObj, null, 2),
  };
}
