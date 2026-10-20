import { callCoreRpc } from './coreRpcClient';
import { CORE_RPC_METHODS } from './rpcMethods';

export interface ProjectSummary {
  name: string;
  path: string;
}

const MAX_PROJECT_NAME_CHARS = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || path.startsWith('\\\\') || /^[A-Za-z]:[\\/]/.test(path);
}

function normalizeWindowsDeviceName(name: string): string {
  return name
    .trim()
    .replace(/^[. ]+/, '')
    .replace(/[ .]+$/g, '')
    .split('.')[0]?.trim() ?? '';
}

function isReservedWindowsDeviceName(name: string): boolean {
  const normalizedName = normalizeWindowsDeviceName(name);
  const upperName = normalizedName.toUpperCase();
  const reservedDeviceNames = new Set(['CON', 'PRN', 'AUX', 'NUL', 'CONIN$', 'CONOUT$']);

  if (reservedDeviceNames.has(upperName)) {
    return true;
  }

  for (const prefix of ['COM', 'LPT']) {
    if (!upperName.startsWith(prefix)) {
      continue;
    }

    const suffix = upperName.slice(prefix.length);
    if (suffix && /^[0-9¹²³]+$/.test(suffix)) {
      return true;
    }
  }

  return false;
}

function containsInvalidDirectoryCharacter(name: string): boolean {
  return Array.from(name).some(character => {
    const codePoint = character.codePointAt(0) ?? 0;
    return (
      codePoint <= 0x1f ||
      (codePoint >= 0x7f && codePoint <= 0x9f) ||
      /[<>:"/\\|?*]/.test(character)
    );
  });
}

export function validateProjectName(name: string): string | null {
  const trimmed = name.trim();

  if (!trimmed) {
    return 'Project name cannot be empty';
  }

  if (Array.from(trimmed).length > MAX_PROJECT_NAME_CHARS) {
    return `Project name cannot exceed ${MAX_PROJECT_NAME_CHARS} characters`;
  }

  if (isReservedWindowsDeviceName(trimmed)) {
    return 'Project name is reserved by the operating system';
  }

  if (trimmed === '.' || trimmed === '..' || trimmed.endsWith('.')) {
    return 'Project name is not a valid directory name';
  }

  if (containsInvalidDirectoryCharacter(trimmed)) {
    return 'Project name contains characters that are not allowed in directory names';
  }

  return null;
}

function isProjectSummary(value: unknown): value is ProjectSummary {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.path === 'string' &&
    value.path.trim().length > 0 &&
    isAbsolutePath(value.path)
  );
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const response: unknown = await callCoreRpc<unknown>({
    method: CORE_RPC_METHODS.workspaceProjectsList,
  });
  if (
    !isRecord(response) ||
    !Array.isArray(response.projects) ||
    !response.projects.every(isProjectSummary)
  ) {
    throw new Error('Invalid project list response from core RPC');
  }
  return response.projects;
}

export async function createProject(name: string): Promise<ProjectSummary> {
  const normalizedName = name.trim();
  const validationError = validateProjectName(normalizedName);
  if (validationError) {
    throw new Error(validationError);
  }

  const response: unknown = await callCoreRpc<unknown>({
    method: CORE_RPC_METHODS.workspaceProjectsCreate,
    params: { name: normalizedName },
  });
  if (!isProjectSummary(response)) {
    throw new Error('Invalid project creation response from core RPC');
  }
  return response;
}
