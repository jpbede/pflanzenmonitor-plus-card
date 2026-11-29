import { LitElement, html, type TemplateResult } from "lit";
import { DOMAIN, MEASUREMENTS } from "./entities";
import { localize, type StringKey } from "./localize";
import type { HomeAssistant, PlantCardConfig } from "./types";

class PflanzenmonitorPlusCardEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: PlantCardConfig;
  /** Schema cached per language and plant: a new array on every render would make ha-form re-render. */
  private _schemaCache?: { key: string; schema: ReturnType<PflanzenmonitorPlusCardEditor["_buildSchema"]> };

  setConfig(config: PlantCardConfig): void {
    this._config = config;
  }

  private _schema() {
    const lang = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    const statusId = this._statusEntity();
    const key = `${lang}|${statusId ?? ""}`;
    if (this._schemaCache?.key !== key) this._schemaCache = { key, schema: this._buildSchema(statusId) };
    return this._schemaCache.schema;
  }

  /** The plant's status entity: the tile-style name picker offers its device, area and floor. */
  private _statusEntity(): string | undefined {
    const device = this._config?.device;
    if (!device || !this.hass) return undefined;
    return Object.values(this.hass.entities ?? {}).find(
      (e) => e.platform === DOMAIN && e.device_id === device && e.translation_key === "status",
    )?.entity_id;
  }

  private _buildSchema(statusId?: string) {
    return [
      { name: "device", required: true, selector: { device: { integration: DOMAIN } } },
      {
        name: "name",
        selector: statusId
          ? { entity_name: { entity_id: statusId, default_name: [{ type: "device" }] } }
          : { text: {} },
      },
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
      {
        name: "measurements",
        selector: {
          select: {
            multiple: true,
            mode: "list",
            options: MEASUREMENTS.map((m) => ({ value: m, label: localize(this.hass, m) })),
          },
        },
      },
    ];
  }

  private _label = (s: { name: string }) => localize(this.hass, `editor_${s.name}` as StringKey);

  private _changed(ev: CustomEvent): void {
    const config = { ...ev.detail.value } as PlantCardConfig;
    if (!config.name || (Array.isArray(config.name) && !config.name.length)) delete config.name;
    if (!config.layout || config.layout === "default") delete config.layout;
    if (!config.measurements?.length) delete config.measurements;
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

if (!customElements.get("pflanzenmonitor-plus-card-editor"))
  customElements.define("pflanzenmonitor-plus-card-editor", PflanzenmonitorPlusCardEditor);
