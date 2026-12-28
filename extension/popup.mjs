import { runGeoAudit } from "./vendor/geo-audit-core.mjs";
import { verifyProLicenseToken } from "./vendor/license-ecdsa.mjs";

let latestReport = null;
let proLicense = { valid: false };

function collectTabGeoPayload() {
  const fetchWithTimeout = async (path) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    try {
      const r = await fetch(new URL(path, location.origin).href, { signal: ctrl.signal, credentials: "omit" });
      if (!r.ok) return "";
      const txt = await r.text();
      return txt.slice(0, 262144);
    } catch {
      return "";
    } finally {
      clearTimeout(timer);
    }
  };

  return Promise.all([fetchWithTimeout("/robots.txt"), fetchWithTimeout("/llms.txt")]).then(([robotsTxt, llmsTxt]) => ({
    url: location.href,
    html: document.documentElement.outerHTML.slice(0, 750000),
    robotsTxt,
    llmsTxt,
  }));
}

function setStatus(msg) {
  const el = document.getElementById("statusMsg");
  if (el) el.textContent = msg;
}

function renderReport(report) {
  latestReport = report;
  try {
    document.getElementById("pageHost").textContent = new URL(report.audited_url).host;
  } catch {
    document.getElementById("pageHost").textContent = report.audited_url;
  }
  document.getElementById("scoreValue").textContent = String(report.total_score);
  document.getElementById("gradeText").textContent = `GRADE ${report.grade}`;

  const b = report.breakdown;
  document.getElementById("pCrawlers").textContent = `${b.ai_crawler_access_30}/30`;
  document.getElementById("barCrawlers").style.width = `${Math.round((b.ai_crawler_access_30 / 30) * 100)}%`;

  document.getElementById("pLlms").textContent = `${b.llms_txt_manifest_25}/25`;
  document.getElementById("barLlms").style.width = `${Math.round((b.llms_txt_manifest_25 / 25) * 100)}%`;

  document.getElementById("pSchema").textContent = `${b.entity_offer_jsonld_25}/25`;
  document.getElementById("barSchema").style.width = `${Math.round((b.entity_offer_jsonld_25 / 25) * 100)}%`;

  document.getElementById("pBluf").textContent = `${b.bluf_fact_density_20}/20`;
  document.getElementById("barBluf").style.width = `${Math.round((b.bluf_fact_density_20 / 20) * 100)}%`;

  const fixesUl = document.getElementById("fixesList");
  fixesUl.textContent = "";
  const topFixes = report.prioritized_fixes.slice(0, 3);
  if (topFixes.length === 0) {
    const li = document.createElement("li");
    li.textContent = "All 4 GEO pillars pass — ready for ChatGPT, Perplexity & Claude citations.";
    fixesUl.appendChild(li);
  } else {
    for (const f of topFixes) {
      const li = document.createElement("li");
      li.textContent = `[${f.priority} +${f.impact_pts}] ${f.action}`;
      fixesUl.appendChild(li);
    }
  }

  const pills = document.getElementById("botPills");
  pills.textContent = "";
  for (const bot of report.ai_bot_matrix) {
    const span = document.createElement("span");
    span.className = bot.allowed ? "bot-pill" : "bot-pill blocked";
    span.textContent = `${bot.agent}: ${bot.allowed ? "ALLOW" : "BLOCK"}`;
    pills.appendChild(span);
  }
}

async function initLicenseState() {
  if (!globalThis.chrome?.storage?.local) return;
  const stored = await chrome.storage.local.get(["geoProToken"]);
  if (stored?.geoProToken) {
    const res = await verifyProLicenseToken(stored.geoProToken);
    if (res.valid) {
      proLicense = res;
      const badge = document.getElementById("tierBadge");
      badge.textContent = "PRO";
      badge.classList.add("pro");
    }
  }
}

async function inspectCurrentTab() {
  if (!globalThis.chrome?.tabs || !globalThis.chrome?.scripting) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    document.getElementById("pageHost").textContent = "Open an https:// page";
    return;
  }
  try {
    const injected = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: collectTabGeoPayload,
    });
    const payload = injected?.[0]?.result;
    if (payload) {
      renderReport(runGeoAudit(payload));
    }
  } catch {
    document.getElementById("pageHost").textContent = "Restricted browser page";
  }
}

document.getElementById("btnCopyLlms")?.addEventListener("click", async () => {
  if (!latestReport) return;
  await navigator.clipboard.writeText(latestReport.starter_artifacts.llms_txt);
  setStatus("Copied starter /llms.txt to clipboard.");
});

document.getElementById("btnCopySchema")?.addEventListener("click", async () => {
  if (!latestReport) return;
  await navigator.clipboard.writeText(latestReport.starter_artifacts.json_ld_snippet);
  setStatus("Copied SoftwareApplication Offer JSON-LD.");
});

document.getElementById("btnActivateKey")?.addEventListener("click", async () => {
  const token = document.getElementById("licenseInput").value.trim();
  const res = await verifyProLicenseToken(token);
  if (!res.valid) {
    setStatus(`Invalid key (${res.reason}).`);
    return;
  }
  proLicense = res;
  if (globalThis.chrome?.storage?.local) {
    await chrome.storage.local.set({ geoProToken: token });
  }
  const badge = document.getElementById("tierBadge");
  badge.textContent = "PRO";
  badge.classList.add("pro");
  setStatus(`Agency Pro unlocked (${res.licensed_to}).`);
});

document.getElementById("btnExportReport")?.addEventListener("click", () => {
  if (!latestReport) return;
  if (!proLicense.valid) {
    document.getElementById("proDrawer").open = true;
    setStatus("Unlock Agency Pro ($19) to export white-label client Markdown reports.");
    return;
  }
  const md = [
    `# GEO & AI-Search Visibility Audit — ${latestReport.audited_url}`,
    "",
    `- **Overall Score**: ${latestReport.total_score}/100 (Grade ${latestReport.grade})`,
    `- **AI Retrieval Bots**: ${latestReport.breakdown.ai_crawler_access_30}/30`,
    `- **/llms.txt Manifest**: ${latestReport.breakdown.llms_txt_manifest_25}/25`,
    `- **Entity & Offer JSON-LD**: ${latestReport.breakdown.entity_offer_jsonld_25}/25`,
    `- **BLUF & Fact Tables**: ${latestReport.breakdown.bluf_fact_density_20}/20`,
    "",
    "## Prioritized Fixes",
    ...latestReport.prioritized_fixes.map((f) => `- **[${f.priority} +${f.impact_pts} pts]** ${f.action}`),
    "",
    "## Starter /llms.txt",
    "```markdown",
    latestReport.starter_artifacts.llms_txt,
    "```",
  ].join("\n");

  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "geo-visibility-client-audit.md";
  a.click();
  setStatus("Downloaded white-label client report.");
});

initLicenseState().then(inspectCurrentTab);
