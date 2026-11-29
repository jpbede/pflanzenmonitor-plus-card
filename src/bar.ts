import { html, nothing, type TemplateResult } from "lit";
import type { Reading } from "./entities";

/** Light spans several orders of magnitude, so it is drawn on a log scale. */
const LOG_SCALE = new Set(["illuminance"]);

interface Scale {
  pos(v: number): number; // 0..100 (%)
}

function makeScale(r: Reading): Scale | null {
  const log = LOG_SCALE.has(r.key);
  const t = (v: number) => (log ? Math.log10(Math.max(v, 0) + 1) : v);
  const pts = [r.min, r.max, r.value].filter((v): v is number => v !== null).map(t);
  if (!pts.length) return null;
  let lo = Math.min(...pts);
  let hi = Math.max(...pts);
  // Leave room on both sides of the limit band so the marker can sit outside it.
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.35;
  lo -= pad;
  hi += pad;
  if (Math.min(...pts) >= 0 && lo < 0) lo = 0;
  const span = hi - lo || 1;
  return { pos: (v) => Math.min(100, Math.max(0, ((t(v) - lo) / span) * 100)) };
}

export function renderBar(r: Reading): TemplateResult {
  const scale = makeScale(r);
  if (!scale) return html`<div class="track"></div>`;
  const left = r.min !== null ? scale.pos(r.min) : 0;
  const right = r.max !== null ? scale.pos(r.max) : 100;
  const cls = r.status === "Low" ? "low" : r.status === "High" ? "high" : r.status === "ok" ? "ok" : "unknown";
  return html`
    <div class="track">
      <div class="band" style="left:${left}%;width:${Math.max(right - left, 0)}%"></div>
      ${r.value !== null
        ? html`<div class="marker ${cls}" style="left:${scale.pos(r.value)}%"></div>`
        : nothing}
    </div>
  `;
}
