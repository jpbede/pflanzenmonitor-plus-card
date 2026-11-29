import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { renderBar } from "./bar";
import { ICONS, deviceEntityMap, plantDevices, resolvePlant, type EntityMap, type Plant, type Reading } from "./entities";
import { localize, type StringKey } from "./localize";
import type { HassEntity, HomeAssistant, PlantCardConfig } from "./types";
import "./editor";
import "./strategy";

const CARD = "pflanzenmonitor-plus-card";
declare const __VERSION__: string;
const VERSION = __VERSION__;
/** How often relative times ("3 hours ago") are refreshed without a state change. */
const TICK_MS = 60_000;

class PflanzenmonitorPlusCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: PlantCardConfig;
  private _plant?: Plant;
  private _entityMap?: { entities: HomeAssistant["entities"]; deviceId: string; map: EntityMap };
  private _timer?: number;

  static getConfigElement(): HTMLElement {
    return document.createElement(`${CARD}-editor`);
  }

  static getStubConfig(hass: HomeAssistant): Partial<PlantCardConfig> {
    return { device: plantDevices(hass)[0] ?? "" };
  }

  setConfig(config: PlantCardConfig): void {
    if (!config) throw new Error("Invalid configuration");
    this._config = { show_forecast: true, ...config };
  }

  getCardSize(): number {
    const readings = this._plant?.readings ?? [];
    if (this._config?.layout === "simple") return 1;
    const fc = this._config?.show_forecast !== false ? 1 : 0;
    if (this._config?.compact) return 1 + fc + Math.ceil(readings.length / 3);
    const bad = readings.filter(isBad).length;
    return 2 + fc + bad + Math.ceil((readings.length - bad) / 3);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  connectedCallback(): void {
    super.connectedCallback();
    // Keep "last watered 5 minutes ago" current on plants whose sensors rarely change.
    this._timer = window.setInterval(() => {
      if (this._plant && this._config?.show_forecast !== false) this.requestUpdate();
    }, TICK_MS);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
    this._timer = undefined;
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    // No changed properties: a plain requestUpdate() from the refresh timer.
    if (changed.size === 0 || changed.has("_config")) return true;
    const old = changed.get("hass") as HomeAssistant | undefined;
    if (!old || !this._plant || !this.hass) return true;
    if (
      old.entities !== this.hass.entities ||
      old.devices !== this.hass.devices ||
      old.areas !== this.hass.areas ||
      old.locale !== this.hass.locale
    )
      return true;
    return this._plant.entityIds.some((id) => old.states[id] !== this.hass!.states[id]);
  }

  protected willUpdate(): void {
    const deviceId = this._config?.device;
    if (!this.hass || !deviceId) {
      this._plant = undefined;
      return;
    }
    // The registry scan is the expensive part; redo it only when the registry or device changes.
    const cache = this._entityMap;
    if (!cache || cache.entities !== this.hass.entities || cache.deviceId !== deviceId) {
      this._entityMap = { entities: this.hass.entities, deviceId, map: deviceEntityMap(this.hass, deviceId) };
    }
    this._plant = resolvePlant(this.hass, deviceId, this._entityMap!.map, this._config!.measurements);
  }

  private _t(key: StringKey, vars?: Record<string, string | number>): string {
    return localize(this.hass, key, vars);
  }

  private _moreInfo(entity?: HassEntity): void {
    if (!entity) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { detail: { entityId: entity.entity_id }, bubbles: true, composed: true }),
    );
  }

  /** Keyboard counterpart of the click handlers: Enter/Space on a focused tile opens more-info. */
  private _onKey(ev: KeyboardEvent, entity?: HassEntity): void {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    ev.preventDefault();
    this._moreInfo(entity);
  }

  protected render(): TemplateResult {
    if (!this._config || !this.hass) return html``;
    if (!this._config.device) return html`<ha-card><div class="empty">${this._t("no_device")}</div></ha-card>`;
    const plant = this._plant;
    if (!plant?.status) return html`<ha-card><div class="empty">${this._t("not_found")}</div></ha-card>`;

    const forecast = this._config.show_forecast !== false;
    const problems = plant.readings.filter(isBad);
    if (this._config.layout === "simple") return this._renderSimple(plant, problems, forecast);

    const compact = !!this._config.compact;
    // Out-of-range readings lead; in compact mode they are red chips at the front of the grid.
    const rest = plant.readings.filter((r) => !isBad(r));
    const chips = compact ? [...problems, ...rest] : rest;
    return html`
      <ha-card class=${compact ? "compact" : ""}>
        ${this._renderHeader(plant, problems, compact)}
        ${forecast ? this._renderForecastLine(plant) : nothing}
        ${!compact && problems.length
          ? html`<div class="section problems">${problems.map((r) => this._renderProblem(r))}</div>`
          : nothing}
        ${chips.length ? html`<div class="section chips">${chips.map((r) => this._renderChip(r))}</div>` : nothing}
      </ha-card>
    `;
  }

  /** Configured name: plain text, or tile-card name parts (device, area, ...) resolved like Home Assistant does. */
  private _name(plant: Plant): string {
    const name = this._config!.name;
    if (!name) return plant.name;
    if (typeof name === "string") return name;
    const hass = this.hass!;
    if (hass.formatEntityName && plant.status) return hass.formatEntityName(plant.status, name) || plant.name;
    // Fallback for frontends without formatEntityName: resolve the parts the card knows about.
    const areaId = hass.devices?.[plant.deviceId]?.area_id;
    const parts = (Array.isArray(name) ? name : [name]).map((item) => {
      switch (item.type) {
        case "text":
          return item.text;
        case "device":
          return plant.name;
        case "area":
          return areaId ? hass.areas?.[areaId]?.name : undefined;
        case "entity":
          return plant.status?.attributes.friendly_name;
        default:
          return undefined;
      }
    });
    return parts.filter(Boolean).join(" ") || plant.name;
  }

  private _renderPicture(status: HassEntity): TemplateResult {
    const picture = status.attributes.entity_picture as string | undefined;
    return picture
      ? html`<img class="picture" src=${picture} alt="" />`
      : html`<div class="picture placeholder"><ha-icon icon="mdi:flower"></ha-icon></div>`;
  }

  private _stateClass(status: HassEntity): "ok" | "problem" | "unknown" {
    return status.state === "ok" ? "ok" : status.state === "problem" ? "problem" : "unknown";
  }

  private _issueText(r: Reading): string {
    return `${this._t(r.key)} ${this._t(r.status === "Low" ? "low" : "high")}`;
  }

  /** Tile-style card: picture, name, one status line and a watering pill. */
  private _renderSimple(plant: Plant, problems: Reading[], forecast: boolean): TemplateResult {
    const status = plant.status!;
    const state = this._stateClass(status);
    const line = problems.length
      ? problems.map((r) => this._issueText(r)).join(" · ")
      : this._t(state === "ok" ? "all_good" : state);
    const f = forecast && plant.forecast.waterIn ? this._forecastData(plant) : null;
    const waterTip = f
      ? [
          `${this._t("next_watering")}: ${f.inText}`,
          f.dueText ? `${this._t("due")}: ${f.dueText}` : "",
          `${this._t("last_watered")}: ${f.lastText}`,
          f.hint ?? "",
        ]
          .filter(Boolean)
          .join("\n")
      : "";
    return html`
      <ha-card class="simple" @click=${() => this._moreInfo(status)}>
        <div
          class="tile ${state}"
          role="button"
          tabindex="0"
          title=${line}
          @keydown=${(e: KeyboardEvent) => this._onKey(e, status)}
        >
          ${this._renderPicture(status)}
          <div class="title">
            <div class="name">${this._name(plant)}</div>
            <div class="status ${state}">${line}</div>
          </div>
        </div>
        ${f
          ? html`<div
              class="water ${f.urgent ? "urgent" : ""}"
              role="button"
              tabindex="0"
              title=${waterTip}
              aria-label=${waterTip}
              @click=${(e: Event) => {
                e.stopPropagation();
                this._moreInfo(f.waterIn);
              }}
              @keydown=${(e: KeyboardEvent) => this._onKey(e, f.waterIn)}
            >
              <ha-icon icon="mdi:watering-can-outline"></ha-icon>
              <span>${f.inText}</span>
            </div>`
          : nothing}
      </ha-card>
    `;
  }

  private _renderHeader(plant: Plant, problems: Reading[], compact = false): TemplateResult {
    const status = plant.status!;
    const species = status.attributes.species as string | undefined;
    const state = this._stateClass(status);
    const n = problems.length;
    const issues = problems.map((r) => this._issueText(r));
    const badge =
      state === "problem" && n
        ? n === 1
          ? this._t("issues_one")
          : this._t("issues", { n })
        : compact && state === "problem"
          ? this._t("problem_short")
          : this._t(state);
    const tip = [this._t(state), ...issues].join(" · ");

    return html`
      <div
        class="header"
        role="button"
        tabindex="0"
        @click=${() => this._moreInfo(status)}
        @keydown=${(e: KeyboardEvent) => this._onKey(e, status)}
      >
        ${this._renderPicture(status)}
        <div class="title">
          <div class="top">
            <div class="name">${this._name(plant)}</div>
            <div class="badge ${state}" title=${tip}>${badge}</div>
          </div>
          ${species && !compact ? html`<div class="species">${species}</div>` : nothing}
        </div>
      </div>
    `;
  }

  private _value(r: Reading, short = false): string {
    if (r.yesterday && r.value !== null) {
      const unit = r.entity.attributes.unit_of_measurement ?? "";
      const v = `${r.value.toLocaleString(this.hass!.locale?.language, { maximumFractionDigits: 1 })} ${unit}`;
      return short ? v : `${v} (${this._t("yesterday")})`;
    }
    if (this.hass!.formatEntityState) return this.hass!.formatEntityState(r.entity);
    if (r.value === null) return this._t("unknown");
    return `${r.entity.state} ${r.entity.attributes.unit_of_measurement ?? ""}`.trim();
  }

  private _renderChip(r: Reading): TemplateResult {
    const bad = r.status === "Low" || r.status === "High";
    const tip = `${this._t(r.key)}: ${this._value(r)}${bad ? ` (${this._t(r.status === "Low" ? "low" : "high")})` : ""}`;
    return html`
      <div
        class="chip ${bad ? "bad" : ""}"
        title=${tip}
        role="button"
        tabindex="0"
        aria-label=${tip}
        @click=${() => this._moreInfo(r.entity)}
        @keydown=${(e: KeyboardEvent) => this._onKey(e, r.entity)}
      >
        <div class="chip-top">
          <ha-icon icon=${ICONS[r.key]}></ha-icon>
          <span class="chip-value">${this._value(r, true)}</span>
        </div>
        ${renderBar(r)}
      </div>
    `;
  }

  private _num(v: number, r: Reading): string {
    const unit = r.entity.attributes.unit_of_measurement ?? "";
    return `${v.toLocaleString(this.hass!.locale?.language, { maximumFractionDigits: 2 })} ${unit}`.trim();
  }

  /** "6 % below min" / "0.22 kPa above max"; falls back to "too low"/"too high" without a limit. */
  private _delta(r: Reading): string {
    const low = r.status === "Low";
    const limit = low ? r.min : r.max;
    if (r.value === null || limit === null) return this._t(low ? "low" : "high");
    return this._t(low ? "below_min" : "above_max", { d: this._num(Math.abs(r.value - limit), r) });
  }

  private _limits(r: Reading): string {
    const unit = r.entity.attributes.unit_of_measurement ?? "";
    const f = (v: number) => v.toLocaleString(this.hass!.locale?.language, { maximumFractionDigits: 2 });
    if (r.min !== null && r.max !== null) return `${f(r.min)} – ${f(r.max)} ${unit}`.trim();
    if (r.min !== null) return `≥ ${this._num(r.min, r)}`;
    if (r.max !== null) return `≤ ${this._num(r.max, r)}`;
    return "";
  }

  private _renderProblem(r: Reading): TemplateResult {
    return html`
      <div
        class="problem-row"
        role="button"
        tabindex="0"
        @click=${() => this._moreInfo(r.entity)}
        @keydown=${(e: KeyboardEvent) => this._onKey(e, r.entity)}
      >
        <ha-icon icon=${ICONS[r.key]}></ha-icon>
        <div class="body">
          <div class="label">
            <span class="name-value">${this._t(r.key)} <span class="value">${this._value(r)}</span></span>
            <span class="delta">${this._delta(r)}</span>
          </div>
          ${renderBar(r)}
          <div class="limits">${this._limits(r)}</div>
        </div>
      </div>
    `;
  }

  private _forecastData(plant: Plant) {
    const { waterIn, due, lastWatered, learning } = plant.forecast;
    const lang = this.hass!.locale?.language ?? this.hass!.language;

    const days = waterIn ? Number.parseFloat(waterIn.state) : NaN;
    let inText = "–";
    if (Number.isFinite(days)) {
      const d = Math.max(0, Math.round(days));
      inText = d === 0 ? this._t("today") : d === 1 ? this._t("tomorrow") : this._t("in_days", { n: d });
    }
    const dueDate = due ? new Date(due.state) : null;
    const dueText =
      dueDate && !Number.isNaN(dueDate.getTime())
        ? dueDate.toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" })
        : null;

    const lastDate = lastWatered ? new Date(lastWatered.state) : null;
    const lastText =
      lastDate && !Number.isNaN(lastDate.getTime()) ? relative(lastDate, lang) : this._t("never");

    const hint =
      learning && (learning.state === "lernt" || learning.state === "keine_daten")
        ? this._t(`learning_${learning.state}` as StringKey)
        : null;
    const urgent = Number.isFinite(days) && days <= 0;
    return { waterIn, due, lastWatered, inText, dueText, lastText, hint, urgent };
  }

  private _renderForecastLine(plant: Plant): TemplateResult | typeof nothing {
    if (!plant.forecast.waterIn && !plant.forecast.lastWatered) return nothing;
    const f = this._forecastData(plant);
    const title = f.dueText ? `${this._t("due")}: ${f.dueText}` : "";
    return html`
      <div
        class="fc-line ${f.urgent ? "urgent" : ""}"
        title=${title}
        role="button"
        tabindex="0"
        @click=${() => this._moreInfo(f.waterIn ?? f.due)}
        @keydown=${(e: KeyboardEvent) => this._onKey(e, f.waterIn ?? f.due)}
      >
        <ha-icon icon="mdi:watering-can-outline"></ha-icon>
        <span class="nowrap"><span class="fc-label">${this._t("next_watering")}:</span> <b>${f.inText}</b></span>
        <span class="fc-sep">·</span>
        <span class="nowrap"><span class="fc-label">${this._t("last_watered")}:</span> ${f.lastText}</span>
        ${f.hint ? html`<span class="fc-label fc-hint">${f.hint}</span>` : nothing}
      </div>
    `;
  }

  static styles = css`
    [role="button"] {
      position: relative;
      border-radius: 6px;
      outline: none;
    }
    /* State layer like the tile card's ripple: 4 % on hover, 12 % while pressed. */
    [role="button"]::before {
      content: "";
      position: absolute;
      inset: var(--pm-hover-inset, -4px -6px);
      border-radius: var(--pm-hover-radius, 8px);
      background: var(--pm-hover-color, var(--primary-text-color));
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms ease-in-out;
    }
    @media (hover: hover) {
      [role="button"]:hover::before {
        opacity: 0.04;
      }
    }
    [role="button"]:active::before {
      opacity: 0.12;
    }
    @media (prefers-reduced-motion: reduce) {
      [role="button"]::before {
        transition: none;
      }
    }
    [role="button"]:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    ha-card.compact {
      padding: 12px;
      gap: 8px;
    }
    .compact .picture {
      width: 40px;
      height: 40px;
    }
    .compact .name {
      font-size: 1em;
    }
    .chips {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(104px, 1fr));
      gap: 6px 10px;
    }
    .chip {
      cursor: pointer;
      min-width: 0;
      --pm-hover-inset: -4px -5px;
    }
    .chip-top {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.85em;
      margin-bottom: 3px;
      white-space: nowrap;
    }
    .chip-top ha-icon {
      --mdc-icon-size: 18px;
      width: 18px;
      height: 18px;
      flex: none;
      color: var(--state-icon-color, var(--secondary-text-color));
    }
    .chip-value {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .chip.bad ha-icon,
    .chip.bad .chip-value {
      color: var(--error-color);
    }
    .chip .track {
      height: 4px;
      border-radius: 2px;
    }
    .chip .marker {
      width: 10px;
      height: 10px;
      border-width: 1.5px;
    }
    .fc-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      font-size: 0.85em;
      cursor: pointer;
    }
    .fc-line ha-icon {
      --mdc-icon-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--state-icon-color, var(--secondary-text-color));
    }
    .fc-line.urgent ha-icon,
    .fc-line.urgent b {
      color: var(--warning-color);
    }
    .nowrap {
      white-space: nowrap;
    }
    .fc-sep {
      color: var(--secondary-text-color);
    }
    ha-card {
      overflow: hidden;
      box-sizing: border-box;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .empty {
      color: var(--secondary-text-color);
    }
    .header {
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
    }
    .picture {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      object-fit: cover;
      flex: none;
    }
    .placeholder {
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.12);
      color: var(--primary-color);
    }
    .title {
      flex: 1;
      min-width: 0;
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 8px;
    }
    .name {
      min-width: 0;
      font-size: 1.15em;
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .species {
      color: var(--secondary-text-color);
      font-style: italic;
      font-size: 0.9em;
    }
    .badge {
      flex: 0 1 auto;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 0.8em;
      font-weight: 500;
    }
    .badge.ok {
      color: var(--success-color);
      background: color-mix(in srgb, var(--success-color) 15%, transparent);
    }
    .badge.problem {
      color: var(--error-color);
      background: color-mix(in srgb, var(--error-color) 15%, transparent);
    }
    .badge.unknown {
      color: var(--secondary-text-color);
      background: var(--secondary-background-color);
    }
    .section {
      border-top: 1px solid var(--divider-color);
      padding-top: 12px;
    }
    .compact .section {
      padding-top: 8px;
    }
    .problems {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .problem-row {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      cursor: pointer;
    }
    .problem-row ha-icon {
      color: var(--error-color);
      flex: none;
    }
    .name-value {
      min-width: 0;
    }
    .delta {
      color: var(--error-color);
      font-weight: 500;
      text-align: end;
    }
    .limits {
      color: var(--secondary-text-color);
      font-size: 0.75em;
      text-align: end;
      margin-top: 4px;
    }
    .body {
      flex: 1;
      min-width: 0;
    }
    .label {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      font-size: 0.9em;
      margin-bottom: 6px;
    }
    .value {
      color: var(--secondary-text-color);
      white-space: nowrap;
    }
    .track {
      position: relative;
      height: 8px;
      border-radius: 4px;
      background: var(--divider-color, rgba(127, 127, 127, 0.25));
    }
    .band {
      position: absolute;
      top: 0;
      bottom: 0;
      border-radius: 4px;
      background: color-mix(in srgb, var(--success-color) 45%, transparent);
    }
    .marker {
      position: absolute;
      top: 50%;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      transform: translate(-50%, -50%);
      border: 2px solid var(--card-background-color, #fff);
      box-sizing: border-box;
    }
    .marker.ok {
      background: var(--success-color);
    }
    .marker.low,
    .marker.high {
      background: var(--error-color);
    }
    .marker.unknown {
      background: var(--secondary-text-color);
    }
    .fc-label {
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
    ha-card.simple {
      position: relative;
      cursor: pointer;
      container-type: inline-size;
      flex-direction: row;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
    }
    /* Half a phone width: the pill keeps only its icon; the text stays in its tooltip/label. */
    @container (max-width: 240px) {
      .water span {
        display: none;
      }
      .water {
        padding: 6px;
      }
      .tile {
        gap: 8px;
      }
      .simple .picture {
        width: 32px;
        height: 32px;
      }
    }
    .tile {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      /* Like the tile card: the whole card is the target, so the layer is positioned
         against ha-card and fills it edge to edge (clipped by its radius). */
      position: static;
      --pm-hover-inset: 0;
      --pm-hover-radius: 0;
    }
    @media (hover: hover) {
      ha-card.simple:hover:not(:has(.water:hover)) .tile::before {
        opacity: 0.04;
      }
    }
    ha-card.simple:active:not(:has(.water:active)) .tile::before {
      opacity: 0.12;
    }
    .tile.ok {
      --pm-hover-color: var(--success-color);
    }
    .tile.problem {
      --pm-hover-color: var(--error-color);
    }
    .simple .picture {
      width: 40px;
      height: 40px;
    }
    .simple .name {
      font-size: 1em;
    }
    .status {
      font-size: 0.85em;
      color: var(--secondary-text-color);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .status.problem {
      color: var(--error-color);
    }
    .water {
      flex: none;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px 4px 8px;
      border-radius: 16px;
      font-size: 0.85em;
      font-weight: 500;
      white-space: nowrap;
      cursor: pointer;
      color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 12%, transparent);
      --pm-hover-inset: 0;
      --pm-hover-radius: 16px;
      --pm-hover-color: currentColor;
    }
    .water.urgent {
      color: var(--warning-color);
      background: color-mix(in srgb, var(--warning-color) 15%, transparent);
    }
    .water ha-icon {
      --mdc-icon-size: 18px;
      width: 18px;
      height: 18px;
    }
    .fc-hint {
      flex-basis: 100%;
      padding-inline-start: 22px;
      font-style: italic;
    }
  `;
}

const isBad = (r: Reading): boolean => r.status === "Low" || r.status === "High";

function relative(date: Date, lang: string): string {
  const diff = (date.getTime() - Date.now()) / 1000;
  const fmt = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, secs] of units) {
    if (Math.abs(diff) >= secs) return fmt.format(Math.round(diff / secs), unit);
  }
  return fmt.format(0, "minute");
}

if (!customElements.get(CARD)) customElements.define(CARD, PflanzenmonitorPlusCard);

window.customCards = window.customCards ?? [];
if (!window.customCards.some((c) => c.type === CARD)) {
  window.customCards.push({
    type: CARD,
    name: "Pflanzenmonitor Plus Card",
    description: "Readings against limits and the watering forecast for a Pflanzenmonitor Plus plant.",
    preview: true,
    documentationURL: "https://github.com/jpbede/pflanzenmonitor-plus-card",
  });
}

console.info(`%c PFLANZENMONITOR-PLUS-CARD %c ${VERSION} `, "color:#fff;background:#2E7D32", "");
