import type { DeviceRegistryEntry, HassEntity, HomeAssistant } from "./types";

export const DOMAIN = "pflanzenmonitor_plus";

/** Measurements in the order Pflanzenmonitor Plus uses for its status attributes. */
export const MEASUREMENTS = [
  "moisture",
  "conductivity",
  "temperature",
  "humidity",
  "co2",
  "soil_temperature",
  "illuminance",
  "dli",
  "vpd",
] as const;
export type Measurement = (typeof MEASUREMENTS)[number];

export const ICONS: Record<Measurement, string> = {
  moisture: "mdi:water",
  conductivity: "mdi:spa-outline",
  temperature: "mdi:thermometer",
  humidity: "mdi:water-percent",
  co2: "mdi:molecule-co2",
  soil_temperature: "mdi:thermometer-lines",
  illuminance: "mdi:white-balance-sunny",
  dli: "mdi:counter",
  vpd: "mdi:water-thermometer-outline",
};

export type MeasurementStatus = "Low" | "High" | "ok" | undefined;

export interface Reading {
  key: Measurement;
  entity: HassEntity;
  /** Value the integration checks against the limits (DLI: yesterday's sum). */
  value: number | null;
  /** True when `value` is yesterday's DLI instead of the current state. */
  yesterday: boolean;
  min: number | null;
  max: number | null;
  status: MeasurementStatus;
}

export interface Forecast {
  waterIn?: HassEntity;
  due?: HassEntity;
  lastWatered?: HassEntity;
  learning?: HassEntity;
}

export interface Plant {
  deviceId: string;
  name: string;
  status?: HassEntity;
  readings: Reading[];
  forecast: Forecast;
  /** Every entity id the card depends on, to skip re-renders on unrelated changes. */
  entityIds: string[];
}

const num = (s: HassEntity | undefined): number | null => {
  if (!s) return null;
  const v = Number.parseFloat(s.state);
  return Number.isFinite(v) ? v : null;
};

/** Display name of a device, preferring the user's rename. */
export const deviceName = (d: DeviceRegistryEntry | undefined): string => d?.name_by_user || d?.name || "";

/** All Pflanzenmonitor Plus devices (one per plant). */
export function plantDevices(hass: HomeAssistant): string[] {
  const ids = new Set<string>();
  for (const e of Object.values(hass.entities ?? {})) {
    if (e.platform === DOMAIN && e.device_id && e.translation_key === "status") ids.add(e.device_id);
  }
  return [...ids];
}

/** translation_key -> entity_id for one plant device. Only depends on the entity registry. */
export type EntityMap = ReadonlyMap<string, string>;

export function deviceEntityMap(hass: HomeAssistant, deviceId: string): EntityMap {
  const map = new Map<string, string>();
  for (const e of Object.values(hass.entities ?? {})) {
    // Readings and forecast are sensors, limits are numbers; keys never collide across them.
    if (e.platform === DOMAIN && e.device_id === deviceId && e.translation_key) map.set(e.translation_key, e.entity_id);
  }
  return map;
}

/** Builds the plant from its registry map and the current states. */
export function resolvePlant(hass: HomeAssistant, deviceId: string, entityMap: EntityMap, only?: string[]): Plant {
  const get = (key: string): HassEntity | undefined => {
    const id = entityMap.get(key);
    return id ? hass.states[id] : undefined;
  };

  const status = get("status");
  const order = (only?.length ? only : MEASUREMENTS).filter((m): m is Measurement =>
    (MEASUREMENTS as readonly string[]).includes(m),
  );

  const readings: Reading[] = [];
  for (const key of order) {
    const entity = get(key);
    if (!entity) continue;
    const lastPeriod = key === "dli" ? Number.parseFloat(entity.attributes.last_period) : NaN;
    const yesterday = Number.isFinite(lastPeriod);
    readings.push({
      key,
      entity,
      value: yesterday ? lastPeriod : num(entity),
      yesterday,
      min: num(get(`min_${key}`)),
      max: num(get(`max_${key}`)),
      status: status?.attributes[`${key}_status`],
    });
  }

  return {
    deviceId,
    name: deviceName(hass.devices?.[deviceId]) || status?.attributes.friendly_name || "Plant",
    status,
    readings,
    forecast: {
      waterIn: get("next_watering"),
      due: get("next_watering_due"),
      lastWatered: get("last_watered"),
      learning: get("learning"),
    },
    // From the registry, not the states: an entity whose state shows up later must still trigger a render.
    entityIds: [...entityMap.values()],
  };
}
