import { LitElement, html, type TemplateResult } from "lit";
import { DOMAIN, deviceName, plantDevices } from "./entities";
import { localize, type StringKey } from "./localize";
import type { DeviceRegistryEntry, HomeAssistant, PlantSectionStrategyConfig } from "./types";

const NAME = "pflanzenmonitor-plus";
const STRATEGY_TAG = `ll-strategy-section-${NAME}`;
const EDITOR_TAG = `${NAME}-section-strategy-editor`;

/**
 * Section strategy: a heading plus one Pflanzenmonitor Plus card per plant,
 * optionally limited to one area. Regenerates when plants, devices or areas change.
 */
class PflanzenmonitorPlusSectionStrategy extends HTMLElement {
  static registryDependencies = ["entities", "devices", "areas"];

  static async generate(config: PlantSectionStrategyConfig, hass: HomeAssistant) {
    const devices = plantDevices(hass)
      .map((id) => hass.devices[id])
      .filter((d): d is DeviceRegistryEntry => !!d && (!config.area || d.area_id === config.area))
      .sort((a, b) => deviceName(a).localeCompare(deviceName(b), hass.locale?.language ?? hass.language));

    const title = config.title ?? (config.area ? hass.areas?.[config.area]?.name : undefined) ?? localize(hass, "plants");
    const compact = !!config.compact;

    const cards: Record<string, unknown>[] = [{ type: "heading", heading: title, heading_style: "title" }];
    for (const d of devices) {
      cards.push({
        type: "custom:pflanzenmonitor-plus-card",
        device: d.id,
        ...(config.name ? { name: config.name } : {}),
        ...(config.layout === "simple" ? { layout: "simple" } : {}),
        ...(compact ? { compact: true } : {}),
        ...(config.show_forecast === false ? { show_forecast: false } : {}),
        // No grid_options: the card's default (12 columns = one section column) lets wide
        // sections place several plants side by side and narrow ones stack them.
      });
    }
    if (!devices.length) {
      cards.push({ type: "markdown", content: localize(hass, "no_plants") });
    }
    return { type: "grid", cards };
  }

  static getStubConfig(): PlantSectionStrategyConfig {
    return { type: `custom:${NAME}`, compact: true };
  }

  static getConfigElement(): HTMLElement {
    return document.createElement(EDITOR_TAG);
  }
}

class PflanzenmonitorPlusSectionStrategyEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: PlantSectionStrategyConfig;

  setConfig(config: PlantSectionStrategyConfig): void {
    this._config = config;
  }

  /** Cached per language: a new array on every render would make ha-form re-render. */
  private _schemaCache?: { lang: string; schema: unknown[] };

  private _schema() {
    const lang = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    if (this._schemaCache?.lang !== lang)
      this._schemaCache = {
        lang,
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "area", selector: { area: { device: { integration: DOMAIN } } } },
          // No entity here: Home Assistant's name picker then offers every part (area, device, floor, ...).
          { name: "name", selector: { entity_name: { default_name: [{ type: "device" }] } } },
          {
            name: "layout",
            selector: {
              select: {
                mode: "dropdown",
                options: (["default", "simple"] as const).map((l) => ({ value: l, label: localize(this.hass, `layout_${l}`) })),
              },
            },
          },
          { name: "compact", selector: { boolean: {} } },
          { name: "show_forecast", selector: { boolean: {} } },
        ],
      };
    return this._schemaCache.schema;
  }

  private _label = (s: { name: string }) => localize(this.hass, `editor_${s.name}` as StringKey);

  private _changed(ev: CustomEvent): void {
    const config = { ...ev.detail.value } as PlantSectionStrategyConfig;
    for (const key of ["title", "area"] as const) if (!config[key]) delete config[key];
    if (!config.layout || config.layout === "default") delete config.layout;
    if (!config.name || (Array.isArray(config.name) && !config.name.length)) delete config.name;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    if (!this.hass || !this._config) return html``;
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${{ show_forecast: true, layout: "default", ...this._config }}
        .schema=${this._schema()}
        .computeLabel=${this._label}
        @value-changed=${this._changed}
      ></ha-form>
    `;
  }
}

if (!customElements.get(STRATEGY_TAG)) customElements.define(STRATEGY_TAG, PflanzenmonitorPlusSectionStrategy);
if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, PflanzenmonitorPlusSectionStrategyEditor);

window.customStrategies = window.customStrategies ?? [];
if (!window.customStrategies.some((s) => s.type === NAME && s.strategyType === "section")) {
  window.customStrategies.push({
    type: NAME,
    strategyType: "section",
    name: "Plants (Pflanzenmonitor Plus)",
    description: "A card for every Pflanzenmonitor Plus plant, optionally limited to one area.",
    documentationURL: "https://github.com/jpbede/pflanzenmonitor-plus-card",
  });
}
