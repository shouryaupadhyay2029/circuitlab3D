import { isAnyBoardId, type ArduinoBoardType } from '../components-sdk/boards/arduinoFamily';
import type { BreadboardPart, UniversalWire } from '../sim/circuitSolver';
import { DEFAULT_LAB_ENVIRONMENT, type LabEnvironmentState } from '../sim/environment';

export interface CircuitLabProject {
  version: 1;
  app: 'circuitlab-3d';
  id: string;
  name: string;
  savedAt: string;
  activeBoard: ArduinoBoardType | null;
  hasBreadboard: boolean;
  parts: BreadboardPart[];
  wires: UniversalWire[];
  code: string;
  envState: LabEnvironmentState;
}

const PROJECTS_STORAGE_KEY = 'circuitlab3d.projects.v1';
const AUTOSAVE_STORAGE_KEY = 'circuitlab3d.autosave.v1';
const MAX_SAVED_PROJECTS = 25;

export function listSavedProjects(): CircuitLabProject[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeProject(item))
      .filter((p): p is CircuitLabProject => p !== null)
      .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  } catch {
    return [];
  }
}

export function saveNamedProject(project: CircuitLabProject): CircuitLabProject[] {
  const existing = listSavedProjects().filter((p) => p.id !== project.id);
  const next = [project, ...existing].slice(0, MAX_SAVED_PROJECTS);
  try {
    window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return next;
}

export function deleteSavedProject(id: string): CircuitLabProject[] {
  const next = listSavedProjects().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function saveAutosaveDraft(project: CircuitLabProject): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Ignore
  }
}

export function loadAutosaveDraft(): CircuitLabProject | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeProject(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function slugifyProjectName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'circuitlab-project';
}

export function downloadProjectJson(project: CircuitLabProject): void {
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugifyProjectName(project.name)}.circuitlab.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeProject(raw: unknown): CircuitLabProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (!Array.isArray(obj.parts) || !Array.isArray(obj.wires)) {
    return null;
  }

  let activeBoard: ArduinoBoardType | null = null;
  if (typeof obj.activeBoard === 'string' && isAnyBoardId(obj.activeBoard)) {
    activeBoard = obj.activeBoard;
  } else if (obj.activeBoard !== null && obj.activeBoard !== undefined) {
    return null;
  }

  const rawEnv = (obj.envState && typeof obj.envState === 'object'
    ? obj.envState
    : {}) as Partial<LabEnvironmentState>;

  const envState: LabEnvironmentState = {
    lightPct:
      typeof rawEnv.lightPct === 'number'
        ? Math.max(0, Math.min(100, rawEnv.lightPct))
        : DEFAULT_LAB_ENVIRONMENT.lightPct,
    temperatureC:
      typeof rawEnv.temperatureC === 'number'
        ? Math.max(-10, Math.min(60, rawEnv.temperatureC))
        : DEFAULT_LAB_ENVIRONMENT.temperatureC,
    humidityPct:
      typeof rawEnv.humidityPct === 'number'
        ? Math.max(10, Math.min(95, rawEnv.humidityPct))
        : DEFAULT_LAB_ENVIRONMENT.humidityPct,
    gasPpm:
      typeof rawEnv.gasPpm === 'number'
        ? Math.max(0, Math.min(1000, rawEnv.gasPpm))
        : DEFAULT_LAB_ENVIRONMENT.gasPpm,
    soundDb:
      typeof rawEnv.soundDb === 'number'
        ? Math.max(30, Math.min(110, rawEnv.soundDb))
        : DEFAULT_LAB_ENVIRONMENT.soundDb,
    soilMoisturePct:
      typeof rawEnv.soilMoisturePct === 'number'
        ? Math.max(0, Math.min(100, rawEnv.soilMoisturePct))
        : DEFAULT_LAB_ENVIRONMENT.soilMoisturePct,
    activePresetId:
      typeof rawEnv.activePresetId === 'string' || rawEnv.activePresetId === null
        ? (rawEnv.activePresetId as LabEnvironmentState['activePresetId'])
        : null,
  };

  return {
    version: 1,
    app: 'circuitlab-3d',
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `proj-${Date.now()}`,
    name:
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 64)
        : 'Imported Circuit',
    savedAt:
      typeof obj.savedAt === 'string' && !Number.isNaN(Date.parse(obj.savedAt))
        ? obj.savedAt
        : new Date().toISOString(),
    activeBoard,
    hasBreadboard: Boolean(obj.hasBreadboard),
    parts: obj.parts as BreadboardPart[],
    wires: obj.wires as UniversalWire[],
    code: typeof obj.code === 'string' ? obj.code : '',
    envState,
  };
}

export function parseProjectJson(
  text: string,
): { ok: true; project: CircuitLabProject } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text);
    const project = sanitizeProject(parsed);
    if (!project) {
      return {
        ok: false,
        error: 'Invalid CircuitLab project JSON (missing valid board, parts, or wires).',
      };
    }
    return { ok: true, project };
  } catch (err) {
    return {
      ok: false,
      error: `Could not parse JSON: ${err instanceof Error ? err.message : 'Invalid syntax'}`,
    };
  }
}
