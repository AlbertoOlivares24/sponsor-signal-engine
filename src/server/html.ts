import type { ImpactMetrics, RankedCompany } from "../domain/types.js";

export function renderDashboard(companies: RankedCompany[], query: string, metrics: ImpactMetrics): string {
  const rows = companies.map(renderCompanyRow).join("");
  const safeQuery = escapeHtml(query);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sponsor Signals</title>
  <style>
    :root {
      color-scheme: light;
      --bg: oklch(0.975 0.006 105);
      --panel: oklch(0.993 0.004 105);
      --ink: oklch(0.21 0.018 115);
      --muted: oklch(0.48 0.018 115);
      --line: oklch(0.88 0.012 115);
      --accent: oklch(0.55 0.13 152);
      --accent-soft: oklch(0.92 0.045 152);
      --warn: oklch(0.58 0.13 58);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font: 15px/1.5 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    header {
      padding: 28px 32px 18px;
      border-bottom: 1px solid var(--line);
      background: var(--panel);
    }
    main { padding: 22px 32px 40px; }
    h1 { margin: 0 0 10px; font-size: 28px; line-height: 1.1; letter-spacing: 0; }
    .meta { color: var(--muted); max-width: 72ch; }
    form { display: flex; gap: 10px; margin-top: 18px; max-width: 760px; }
    input {
      flex: 1;
      min-width: 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: oklch(0.998 0.004 105);
      color: var(--ink);
      padding: 11px 12px;
      font: inherit;
    }
    button {
      border: 0;
      border-radius: 8px;
      background: var(--accent);
      color: oklch(0.99 0.004 152);
      padding: 0 16px;
      font: inherit;
      font-weight: 650;
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
    }
    .metrics {
      display: grid;
      grid-template-columns: repeat(6, minmax(120px, 1fr));
      gap: 10px;
      margin: 0 0 18px;
    }
    .metric {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
      padding: 12px;
    }
    .metric-value { font-size: 22px; line-height: 1; font-weight: 760; }
    .metric-label { margin-top: 5px; color: var(--muted); font-size: 12px; }
    table { width: 100%; border-collapse: collapse; min-width: 920px; }
    th, td { padding: 13px 14px; border-bottom: 1px solid var(--line); vertical-align: top; text-align: left; }
    th { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
    tr:last-child td { border-bottom: 0; }
    .company { font-weight: 720; }
    .domain { color: var(--muted); font-size: 13px; }
    .tier {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 28px;
      border-radius: 8px;
      background: var(--accent-soft);
      color: oklch(0.33 0.09 152);
      font-weight: 750;
    }
    .score { font-variant-numeric: tabular-nums; font-weight: 700; }
    .reasons { margin: 0; padding-left: 18px; color: var(--muted); }
    .note { max-width: 44ch; white-space: pre-wrap; color: var(--ink); }
    .signals { color: var(--muted); max-width: 34ch; }
    .status { text-transform: capitalize; color: var(--muted); font-weight: 650; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
    .actions form { display: inline; margin: 0; }
    .actions button {
      min-height: 30px;
      padding: 0 10px;
      border: 1px solid var(--line);
      background: oklch(0.99 0.004 105);
      color: var(--ink);
      font-size: 13px;
      font-weight: 650;
    }
    a { color: oklch(0.42 0.14 242); text-decoration: none; }
    a:hover { text-decoration: underline; }
    @media (max-width: 720px) {
      header, main { padding-left: 18px; padding-right: 18px; }
      form { flex-direction: column; }
      button { min-height: 42px; }
      .metrics { grid-template-columns: repeat(2, minmax(120px, 1fr)); }
    }
  </style>
</head>
<body>
  <header>
    <h1>Sponsor Signals</h1>
    <div class="meta">${companies.length} ranked companies. Search by company, domain, industry, or region.</div>
    <form method="get" action="/">
      <input name="q" value="${safeQuery}" placeholder="Search sponsors, industries, signals">
      <button type="submit">Search</button>
    </form>
  </header>
  <main>
    ${renderMetrics(metrics)}
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Company</th>
            <th>Fit</th>
            <th>Angle</th>
            <th>Reasons</th>
            <th>Top Signal</th>
            <th>Note</th>
            <th>Review</th>
          </tr>
        </thead>
        <tbody>${rows || renderEmptyRow()}</tbody>
      </table>
    </div>
  </main>
</body>
</html>`;
}

function renderMetrics(metrics: ImpactMetrics): string {
  return `<section class="metrics" aria-label="Workflow impact">
    ${renderMetric("Companies", metrics.companiesTracked)}
    ${renderMetric("Researched", metrics.companiesResearched)}
    ${renderMetric("Signals", metrics.signalsCaptured)}
    ${renderMetric("Dupes Skipped", metrics.duplicateSignalsSkipped)}
    ${renderMetric("Approved", metrics.approvedNotes)}
    ${renderMetric("Minutes Saved", metrics.estimatedResearchMinutesSaved)}
  </section>`;
}

function renderMetric(label: string, value: number): string {
  return `<div class="metric"><div class="metric-value">${value}</div><div class="metric-label">${escapeHtml(label)}</div></div>`;
}

function renderCompanyRow(ranked: RankedCompany): string {
  const signal = ranked.topSignals[0];
  const signalText = signal
    ? `${escapeHtml(signal.title)}<br>${signal.url ? `<a href="${escapeAttr(signal.url)}">${escapeHtml(signal.source)}</a>` : escapeHtml(signal.source)}`
    : "No signal captured";
  const reasons = ranked.score.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("");
  const notePreview = ranked.note.split("\n").slice(0, 8).join("\n");
  const reviewStatus = ranked.reviewNote?.status ?? "draft";

  return `<tr>
    <td><div class="company">${escapeHtml(ranked.company.name)}</div><div class="domain">${escapeHtml(ranked.company.domain)}</div></td>
    <td><span class="tier">${ranked.score.tier}</span><div class="score">${ranked.score.score}/100</div></td>
    <td>${escapeHtml(ranked.score.recommendedAngle)}</td>
    <td><ul class="reasons">${reasons}</ul></td>
    <td class="signals">${signalText}</td>
    <td class="note">${escapeHtml(notePreview)}</td>
    <td>
      <div class="status">${escapeHtml(reviewStatus)}</div>
      <div class="actions">
        <form method="post" action="/review">
          <input type="hidden" name="domain" value="${escapeAttr(ranked.company.domain)}">
          <input type="hidden" name="status" value="approved">
          <button type="submit">Approve</button>
        </form>
        <form method="post" action="/review">
          <input type="hidden" name="domain" value="${escapeAttr(ranked.company.domain)}">
          <input type="hidden" name="status" value="rejected">
          <button type="submit">Reject</button>
        </form>
      </div>
    </td>
  </tr>`;
}

function renderEmptyRow(): string {
  return `<tr><td colspan="7">No companies match this search.</td></tr>`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/`/g, "&#96;");
}
