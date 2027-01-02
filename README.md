# GEO & AI-Search Visibility Auditor (`geo-ai-visibility-auditor`)

Zero-dependency **Generative Engine Optimization (GEO) & AI-Search Citation Readiness** suite shipped simultaneously as:
1. **Node 18+ CLI (`geo-audit-cli`)** for CI/CD gates and local HTML/URL audits.
2. **Stateless `stdio` MCP Server (`geo-audit-mcp`)** for Claude Desktop, Cursor, Antigravity, Smithery, and Glama agents.
3. **Chrome & Firefox MV3 Browser Extension (`extension/` & `dist/`)** for 1-click on-page inspection, `/llms.txt` generation, and offline ECDSA P-256 Agency Pro client report exports.

## Open-Core (MIT Free) vs. GeoSignal Studio Pro (`$19` One-Time Instant ZIP)

| Edition & Capability | Open-Core MIT (This Repo — `$0`) | [GeoSignal Studio Pro (`$19` One-Time ZIP)](https://ko-fi.com/s/f65b5c8e92) |
| --- | --- | --- |
| Single-page 100-point AI citation readiness CLI (`geo-audit-cli`), stateless `stdio` MCP server (`geo-audit-mcp`) & unpacked MV3 inspector | Included (`MIT`) | Included (`MIT`) |
| Offline Single-File HTML5 GeoSignal Studio (`connect-src 'none'`, RFC 9309 12-crawler search-vs-training matrix, `llmstxt.org` compiler, CSR `#root`/`#app` hydration-trap detector & `Offer`/`FAQPage` JSON-LD client report pack) + Chrome/Firefox MV3 | — | **Included in Instant `.ZIP`** |
| Checkout & Terms | Free (`npx` / `git clone`) | **[1-Click `$19` Instant Download](https://ko-fi.com/s/f65b5c8e92)** (Card, Apple Pay & PayPal · No Subscription) |

> **Direct `$19` Instant Checkout:** **[Download GeoSignal Studio Pro (`$19` One-Time `.ZIP`)](https://ko-fi.com/s/f65b5c8e92)** — Offline HTML5 AI-Search & `llms.txt` Studio + Chrome/Firefox MV3 · All `$19` bundles: **[ko-fi.com/1tanany/shop](https://ko-fi.com/1tanany/shop)**

## 100-Point Deterministic Rubric

| Pillar | Weight | Signals Verified |
| --- | --- | --- |
| **AI Crawler Access** | 30 pts | RFC 9309 `/robots.txt` longest-match evaluation across 9 AI bots (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`, `ClaudeBot`, `GPTBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`) + `<meta name="robots">`. |
| **`/llms.txt` Manifest** | 25 pts | Detects SPA HTML soft-404 fallbacks; validates `# Brand` H1, `> Factual Summary` blockquote, `## Section` grouping, and `>=3` canonical URLs. |
| **Entity & Offer JSON-LD** | 25 pts | Validates `SoftwareApplication`/`Product`/`Service`/`LocalBusiness` `@graph`, explicit `offers.price` & `priceCurrency`, and `FAQPage` Q&A schema. |
| **BLUF & Fact-Table Density** | 20 pts | Verifies canonical tag, `>=180` SSR words, numeric/fact-bearing opening paragraph, and semantic `<table>`/`<dl>` spec matrices. |

## Quick Start (CLI & MCP)

```bash
# Run deterministic built-in sample audit
node bin/geo-audit-cli.mjs --sample

# Generate compliant /llms.txt for a live URL
node bin/geo-audit-cli.mjs --url https://mt940viewer.com --emit-llms-txt
```

### Claude Desktop / Cursor MCP Config

```json
{
  "mcpServers": {
    "geo-ai-visibility-auditor": {
      "command": "npx",
      "args": ["-y", "github:any1tan/geo-ai-visibility-auditor"]
    }
  }
}
```

## Pro Agency Batch & Ecosystem

- **Free Open-Core**: Unlimited single-page CLI, MCP agent calls, MV3 popup audits, and 1-click `/llms.txt` + `Offer` JSON-LD generation.
- **Agency Pro ($19 one-time)**: Multi-domain batch crawl & white-label Markdown/PDF client deliverables at [mcp.any1tan.com](https://mcp.any1tan.com/?ref=github_oss).

## Privacy Policy

GEO & AI-Search Visibility Auditor operates 100% locally inside your browser, CLI, or local MCP runtime:

- **No Personal Data Collected**: We do not collect, transmit, store, or sell browsing history, page contents, credentials, IP addresses, or usage telemetry.
- **On-Demand Active Tab Inspection Only**: The browser extension reads the active tab's DOM, `/robots.txt`, and `/llms.txt` strictly when you click the extension icon to run an audit.
- **Local Storage Only**: `chrome.storage.local` / `browser.storage.local` stores only your last local audit snapshot and optional offline ECDSA P-256 license key on-device.
- **Contact**: For privacy inquiries, email `support@any1tan.com`.
