// Minimal subset of Home Assistant's frontend types used by the card.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed: string;
  last_updated: string;
}

export interface EntityRegistryDisplayEntry {
  entity_id: string;
  name?: string | null;
  device_id?: string;
  platform?: string;
  translation_key?: string;
  entity_category?: "config" | "diagnostic";
  hidden?: boolean;
}

export interface DeviceRegistryEntry {
  id: string;
  name: string | null;
  name_by_user: string | null;
  area_id?: string | null;
  config_entries?: string[];
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  entities: Record<string, EntityRegistryDisplayEntry>;
  devices: Record<string, DeviceRegistryEntry>;
  areas?: Record<string, { area_id: string; name: string }>;
  language: string;
  locale?: { language: string };
  formatEntityState?(stateObj: HassEntity, state?: string): string;
  /** Home Assistant's tile-card name formatter (joins name parts with a space). */
  formatEntityName?(stateObj: HassEntity, name?: CardName): string;
  formatEntityAttributeValue?(stateObj: HassEntity, attribute: string, value?: any): string;
}

/** One part of a tile-card-style name, as stored by Home Assistant's `entity_name` selector. */
export type EntityNameItem =
  | { type: "floor" | "area" | "parent_device" | "device" | "entity" }
  | { type: "text"; text: string };
export type CardName = string | EntityNameItem | EntityNameItem[];

export type CardLayout = "default" | "simple";

export interface PlantCardConfig {
  type: string;
  device: string;
  /** Plain text, or name parts like the tile card: e.g. [{ type: "area" }, { type: "device" }]. */
  name?: CardName;
  /** "default": problems first; "simple": one tile-style row with a status line. */
  layout?: CardLayout;
  show_forecast?: boolean;
  compact?: boolean;
  measurements?: string[];
}

export interface LovelaceCardEditor extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(config: PlantCardConfig): void;
}

export interface PlantSectionStrategyConfig {
  type: string;
  title?: string;
  area?: string;
  /** Name for every plant card, like the tile card: e.g. [{ type: "area" }, { type: "device" }]. */
  name?: CardName;
  layout?: CardLayout;
  compact?: boolean;
  show_forecast?: boolean;
}

declare global {
  interface Window {
    customStrategies?: Array<{ type: string; strategyType: "dashboard" | "section"; name?: string; description?: string; documentationURL?: string }>;
    customCards?: Array<{ type: string; name: string; description: string; preview?: boolean; documentationURL?: string }>;
  }
}
