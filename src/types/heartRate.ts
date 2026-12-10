export type ZoneId = 1 | 2 | 3 | 4 | 5;
export type TargetZone = ZoneId | null;

export interface ZoneBounds {
  z1Max: number;
  z2Max: number;
  z3Max: number;
  z4Max: number;
  z5Max: number; // Also serves as Max HR ceiling for visual bar
}

export interface HeartRateSettings {
  maxHr: number;
  bounds: ZoneBounds;
  soundEnabled: boolean;
  alertIntervalSec: number;
}

export interface ZoneMeta {
  id: ZoneId;
  shortLabel: string;
  name: string;
  description: string;
  color: string;
  bgTint: string;
  textOnAccent: string;
}

export const ZONE_META: Record<ZoneId, ZoneMeta> = {
  1: {
    id: 1,
    shortLabel: 'ALUE 1',
    name: 'PALAUTTAVA',
    description: 'Kevyt palauttava ajo',
    color: '#D4D4D8',
    bgTint: 'rgba(212, 212, 216, 0.14)',
    textOnAccent: '#000000',
  },
  2: {
    id: 2,
    shortLabel: 'ALUE 2',
    name: 'PK1 · PERUSKESTÄVYYS',
    description: 'Kevyt peruskestävyys',
    color: '#00B4FF',
    bgTint: 'rgba(0, 180, 255, 0.16)',
    textOnAccent: '#000000',
  },
  3: {
    id: 3,
    shortLabel: 'ALUE 3',
    name: 'PK2 · AEROBINEN',
    description: 'Tehokas peruskestävyys',
    color: '#00E676',
    bgTint: 'rgba(0, 230, 118, 0.16)',
    textOnAccent: '#000000',
  },
  4: {
    id: 4,
    shortLabel: 'ALUE 4',
    name: 'VK · VAUHTIKESTÄVYYS',
    description: 'Kynnys- ja tempoajo',
    color: '#FFB800',
    bgTint: 'rgba(255, 184, 0, 0.18)',
    textOnAccent: '#000000',
  },
  5: {
    id: 5,
    shortLabel: 'ALUE 5',
    name: 'MK · MAKSIMIKESTÄVYYS',
    description: 'Huipputeho ja intervallit',
    color: '#FF453A',
    bgTint: 'rgba(255, 69, 58, 0.2)',
    textOnAccent: '#000000',
  },
};

export function calculateBoundsFromMaxHr(maxHr: number): ZoneBounds {
  const clamped = Math.max(120, Math.min(230, Math.round(maxHr)));
  return {
    z1Max: Math.round(clamped * 0.6),
    z2Max: Math.round(clamped * 0.7),
    z3Max: Math.round(clamped * 0.8),
    z4Max: Math.round(clamped * 0.9),
    z5Max: clamped,
  };
}

export const DEFAULT_MAX_HR = 190;

export const DEFAULT_SETTINGS: HeartRateSettings = {
  maxHr: DEFAULT_MAX_HR,
  bounds: calculateBoundsFromMaxHr(DEFAULT_MAX_HR),
  soundEnabled: true,
  alertIntervalSec: 4,
};

const STORAGE_KEY = 'sykeajo_settings_v1';
const TARGET_STORAGE_KEY = 'sykeajo_target_zone_v1';

export function loadSettings(): HeartRateSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<HeartRateSettings>;
    if (!parsed.bounds) return DEFAULT_SETTINGS;
    const { z1Max, z2Max, z3Max, z4Max, z5Max } = parsed.bounds;
    if (
      typeof z1Max !== 'number' ||
      typeof z2Max !== 'number' ||
      typeof z3Max !== 'number' ||
      typeof z4Max !== 'number' ||
      typeof z5Max !== 'number'
    ) {
      return DEFAULT_SETTINGS;
    }
    if (!(z1Max < z2Max && z2Max < z3Max && z3Max < z4Max && z4Max < z5Max)) {
      return DEFAULT_SETTINGS;
    }
    return {
      maxHr: typeof parsed.maxHr === 'number' ? parsed.maxHr : z5Max,
      bounds: { z1Max, z2Max, z3Max, z4Max, z5Max },
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      alertIntervalSec:
        typeof parsed.alertIntervalSec === 'number' && parsed.alertIntervalSec >= 2
          ? parsed.alertIntervalSec
          : 4,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: HeartRateSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTargetZone(): TargetZone {
  try {
    const raw = localStorage.getItem(TARGET_STORAGE_KEY);
    if (!raw) return null;
    const num = Number(raw);
    if (num >= 1 && num <= 5) return num as ZoneId;
    return null;
  } catch {
    return null;
  }
}

export function saveTargetZone(target: TargetZone): void {
  try {
    if (target === null) {
      localStorage.removeItem(TARGET_STORAGE_KEY);
    } else {
      localStorage.setItem(TARGET_STORAGE_KEY, String(target));
    }
  } catch {
    // Ignore
  }
}

export interface ZoneRange {
  id: ZoneId;
  min: number;
  max: number;
}

export function getZoneRange(zone: ZoneId, bounds: ZoneBounds): ZoneRange {
  switch (zone) {
    case 1:
      return { id: 1, min: Math.max(40, Math.round(bounds.z5Max * 0.4)), max: bounds.z1Max };
    case 2:
      return { id: 2, min: bounds.z1Max + 1, max: bounds.z2Max };
    case 3:
      return { id: 3, min: bounds.z2Max + 1, max: bounds.z3Max };
    case 4:
      return { id: 4, min: bounds.z3Max + 1, max: bounds.z4Max };
    case 5:
      return { id: 5, min: bounds.z4Max + 1, max: bounds.z5Max };
  }
}

export function getActiveZone(bpm: number, bounds: ZoneBounds): ZoneId {
  if (bpm <= bounds.z1Max) return 1;
  if (bpm <= bounds.z2Max) return 2;
  if (bpm <= bounds.z3Max) return 3;
  if (bpm <= bounds.z4Max) return 4;
  return 5;
}

export function getZoneProgressPercent(bpm: number, zone: ZoneId, bounds: ZoneBounds): number {
  const range = getZoneRange(zone, bounds);
  const span = Math.max(1, range.max - range.min);
  const raw = ((bpm - range.min) / span) * 100;
  return Math.max(0, Math.min(100, raw));
}

export type TargetStatus =
  | { state: 'none' }
  | { state: 'in_zone'; range: ZoneRange }
  | { state: 'too_low'; diff: number; range: ZoneRange }
  | { state: 'too_high'; diff: number; range: ZoneRange };

export function evaluateTargetZone(
  bpm: number | null,
  targetZone: TargetZone,
  bounds: ZoneBounds
): TargetStatus {
  if (targetZone === null || bpm === null) {
    return { state: 'none' };
  }
  const range = getZoneRange(targetZone, bounds);
  if (targetZone === 1) {
    // Zone 1 has no hard lower warning unless below resting/35, mostly upper limit matters
    if (bpm > range.max) {
      return { state: 'too_high', diff: bpm - range.max, range };
    }
    return { state: 'in_zone', range };
  }
  if (bpm < range.min) {
    return { state: 'too_low', diff: range.min - bpm, range };
  }
  if (targetZone < 5 && bpm > range.max) {
    return { state: 'too_high', diff: bpm - range.max, range };
  }
  if (targetZone === 5 && bpm > range.max) {
    // In Zone 5, exceeding z5Max is still Zone 5 unless we want an upper limit, keep in zone
    return { state: 'in_zone', range };
  }
  return { state: 'in_zone', range };
}
