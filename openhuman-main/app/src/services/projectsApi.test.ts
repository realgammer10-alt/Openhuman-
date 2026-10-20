import { beforeEach, describe, expect, it, vi } from 'vitest';

import { callCoreRpc } from './coreRpcClient';
import { createProject, listProjects, validateProjectName } from './projectsApi';

vi.mock('./coreRpcClient', () => ({ callCoreRpc: vi.fn() }));

describe('projectsApi', () => {
  beforeEach(() => vi.mocked(callCoreRpc).mockReset());

  it('lists project summaries through the workspace RPC', async () => {
    const projects = [{ name: 'Demo', path: 'C:\\OpenHuman\\projects\\Demo' }];
    vi.mocked(callCoreRpc).mockResolvedValue({ projects });

    await expect(listProjects()).resolves.toEqual(projects);
    expect(callCoreRpc).toHaveBeenCalledWith({ method: 'openhuman.workspace_projects_list' });
  });

  it('creates a project through the workspace RPC', async () => {
    const project = { name: 'Demo', path: 'C:\\OpenHuman\\projects\\Demo' };
    vi.mocked(callCoreRpc).mockResolvedValue(project);

    await expect(createProject('  Demo  ')).resolves.toEqual(project);
    expect(callCoreRpc).toHaveBeenCalledWith({
      method: 'openhuman.workspace_projects_create',
      params: { name: 'Demo' },
    });
  });

  it('validates project names before invoking the RPC', () => {
    expect(validateProjectName('Demo')).toBeNull();
    expect(validateProjectName(' Demo ')).toBeNull();
    expect(validateProjectName('')).toBe('Project name cannot be empty');
    expect(validateProjectName('project\u001f')).toBe(
      'Project name contains characters that are not allowed in directory names'
    );
    expect(validateProjectName('project\u0001')).toBe(
      'Project name contains characters that are not allowed in directory names'
    );
    expect(validateProjectName('project\u0085')).toBe(
      'Project name contains characters that are not allowed in directory names'
    );
    expect(validateProjectName('folder/name')).toBe(
      'Project name contains characters that are not allowed in directory names'
    );
    expect(validateProjectName('NUL')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('  NUL  ')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('CONIN$')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('CONOUT$')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('COM0')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('  COM0 .txt  ')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('COM0.txt')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('.COM1')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('..COM1')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('  .COM1  ')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('..CON.')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('  ..CON  ')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName(' NUL .')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('COM1')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('COM10')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('COM100')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('COM²')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('LPT0')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('LPT0.txt')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('LPT99')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('LPT³')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('LPT256')).toBe('Project name is reserved by the operating system');
    expect(validateProjectName('project?')).toBe(
      'Project name contains characters that are not allowed in directory names'
    );
  });

  it('rejects invalid project names before creating the project', async () => {
    await expect(createProject('COM1')).rejects.toThrow('Project name is reserved by the operating system');
    expect(callCoreRpc).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { projects: 'not an array' },
    { projects: [{ name: 'Missing path' }] },
    { projects: [{ name: '   ', path: 'C:\\Projects\\blank-name' }] },
    { projects: [{ name: 'Missing path', path: '  ' }] },
    { projects: [{ name: 'Relative path', path: 'projects\\Relative' }] },
  ])('rejects malformed project list responses (%j)', async response => {
    vi.mocked(callCoreRpc).mockResolvedValue(response);

    await expect(listProjects()).rejects.toThrow('Invalid project list response from core RPC');
  });

  it.each([
    null,
    { name: 'Missing path' },
    { name: '   ', path: 'C:\\Projects\\blank-name' },
    { name: 'Demo', path: '  ' },
    { name: 'Relative path', path: 'projects\\Relative' },
  ])('rejects malformed project creation responses (%j)', async response => {
    vi.mocked(callCoreRpc).mockResolvedValue(response);

    await expect(createProject('Demo')).rejects.toThrow(
      'Invalid project creation response from core RPC'
    );
  });
});
