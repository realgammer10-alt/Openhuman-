import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Projects from './Projects';

const mocks = vi.hoisted(() => ({
  createProject: vi.fn(),
  listProjects: vi.fn(),
  revealPath: vi.fn(),
  isTauri: vi.fn(),
}));

vi.mock('../lib/i18n/I18nContext', () => ({ useT: () => ({ t: (key: string) => key }) }));
vi.mock('../services/projectsApi', async () => {
  const actual = await vi.importActual<typeof import('../services/projectsApi')>('../services/projectsApi');
  return {
    ...actual,
    createProject: mocks.createProject,
    listProjects: mocks.listProjects,
  };
});
vi.mock('../utils/openUrl', () => ({ revealPath: mocks.revealPath }));
vi.mock('../utils/tauriCommands/common', () => ({ isTauri: mocks.isTauri }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <Projects />
    </MemoryRouter>
  );

describe('Projects page', () => {
  beforeEach(() => {
    mocks.createProject.mockReset();
    mocks.listProjects.mockReset();
    mocks.revealPath.mockReset();
    mocks.isTauri.mockReset().mockReturnValue(true);
    mocks.listProjects.mockResolvedValue([]);
  });

  it('loads projects and displays the empty state', async () => {
    renderPage();

    expect(await screen.findByText('projects.empty')).toBeInTheDocument();
    expect(mocks.listProjects).toHaveBeenCalledOnce();
  });

  it('surfaces errors when the initial project list fails', async () => {
    mocks.listProjects.mockRejectedValue(new Error('projects directory unavailable'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('projects directory unavailable');
    expect(screen.queryByText('projects.empty')).not.toBeInTheDocument();
  });

  it('recovers from a failed initial load when refreshed', async () => {
    mocks.listProjects
      .mockRejectedValueOnce(new Error('projects directory unavailable'))
      .mockResolvedValueOnce([{ name: 'Recovered project', path: 'C:\\Projects\\Recovered' }]);
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('projects directory unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'projects.refresh' }));

    expect(await screen.findByText('Recovered project')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables project creation until the initial project list has loaded', async () => {
    let finishLoading!: (projects: { name: string; path: string }[]) => void;
    mocks.listProjects.mockReturnValueOnce(
      new Promise(resolve => {
        finishLoading = resolve;
      })
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('projects.nameLabel'), {
      target: { value: 'Pending project' },
    });
    const createButton = screen.getByRole('button', { name: 'projects.create' });
    expect(createButton).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('projects.loading');
    expect(screen.getByRole('region', { name: 'projects.listTitle' })).toHaveAttribute(
      'aria-busy',
      'true'
    );

    finishLoading([]);
    await waitFor(() => expect(createButton).toBeEnabled());
    expect(screen.getByRole('region', { name: 'projects.listTitle' })).toHaveAttribute(
      'aria-busy',
      'false'
    );
  });

  it('limits project names by Unicode characters rather than UTF-16 code units', async () => {
    renderPage();
    await screen.findByText('projects.empty');

    const nameInput = screen.getByLabelText('projects.nameLabel');
    fireEvent.change(nameInput, { target: { value: '😀'.repeat(101) } });

    expect(nameInput).toHaveValue('😀'.repeat(100));
  });

  it('disables project creation when the project name is invalid', async () => {
    renderPage();
    await screen.findByText('projects.empty');

    const nameInput = screen.getByLabelText('projects.nameLabel');
    fireEvent.change(nameInput, { target: { value: 'bad/name' } });

    expect(nameInput).toHaveAttribute('maxlength', '100');
    expect(screen.getByRole('button', { name: 'projects.create' })).toBeDisabled();
    expect(screen.getByLabelText('projects.nameLabel')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Project name contains characters that are not allowed in directory names')).toBeInTheDocument();
  });

  it('refreshes the project list', async () => {
    mocks.listProjects
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { name: 'New project', path: 'C:\\OpenHuman\\projects\\New project' },
      ]);
    renderPage();

    await screen.findByText('projects.empty');
    fireEvent.click(screen.getByRole('button', { name: 'projects.refresh' }));

    expect(await screen.findByText('New project')).toBeInTheDocument();
    expect(mocks.listProjects).toHaveBeenCalledTimes(2);
  });

  it('keeps the current list visible while refreshing', async () => {
    let finishRefresh!: (projects: { name: string; path: string }[]) => void;
    mocks.listProjects
      .mockResolvedValueOnce([{ name: 'Existing project', path: 'C:\\Projects\\Existing' }])
      .mockReturnValueOnce(
        new Promise(resolve => {
          finishRefresh = resolve;
        })
      );
    renderPage();

    expect(await screen.findByText('Existing project')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'projects.refresh' }));

    expect(screen.getByText('Existing project')).toBeInTheDocument();
    expect(screen.queryByText('projects.loading')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'projects.listTitle' })).toHaveAttribute(
      'aria-busy',
      'true'
    );

    finishRefresh([{ name: 'Updated project', path: 'C:\\Projects\\Updated' }]);
    expect(await screen.findByText('Updated project')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'projects.listTitle' })).toHaveAttribute(
      'aria-busy',
      'false'
    );
  });

  it('disables folder actions while the list is refreshing', async () => {
    let finishRefresh!: (projects: { name: string; path: string }[]) => void;
    mocks.listProjects
      .mockResolvedValueOnce([{ name: 'Existing project', path: 'C:\\Projects\\Existing' }])
      .mockReturnValueOnce(
        new Promise(resolve => {
          finishRefresh = resolve;
        })
      );
    renderPage();

    expect(await screen.findByText('Existing project')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'projects.refresh' }));

    expect(screen.getByRole('button', { name: 'projects.open Existing project' })).toBeDisabled();
    finishRefresh([{ name: 'Existing project', path: 'C:\\Projects\\Updated' }]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'projects.open Existing project' })).toBeEnabled()
    );
  });

  it('keeps the current list visible when refreshing fails', async () => {
    mocks.listProjects
      .mockResolvedValueOnce([{ name: 'Existing project', path: 'C:\\Projects\\Existing' }])
      .mockRejectedValueOnce(new Error('refresh failed'));
    renderPage();

    expect(await screen.findByText('Existing project')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'projects.refresh' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('refresh failed');
    expect(screen.getByText('Existing project')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'projects.listTitle' })).toHaveAttribute(
      'aria-busy',
      'false'
    );
  });

  it('creates a project and adds it to the list', async () => {
    mocks.createProject.mockResolvedValue({
      name: 'OpenHuman Demo',
      path: 'C:\\OpenHuman\\projects\\OpenHuman Demo',
    });
    renderPage();

    await screen.findByText('projects.empty');
    fireEvent.change(screen.getByLabelText('projects.nameLabel'), {
      target: { value: 'OpenHuman Demo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'projects.create' }));

    expect(await screen.findByText('OpenHuman Demo')).toBeInTheDocument();
    expect(mocks.createProject).toHaveBeenCalledWith('OpenHuman Demo');
    expect(screen.queryByText('projects.empty')).not.toBeInTheDocument();
  });

  it('sorts newly created projects consistently when names differ only by case', async () => {
    mocks.listProjects.mockResolvedValue([
      { name: 'Alpha', path: 'C:\\Projects\\Alpha' },
      { name: 'zeta', path: 'C:\\Projects\\zeta' },
    ]);
    mocks.createProject.mockResolvedValue({ name: 'alpha', path: 'C:\\Projects\\alpha' });
    renderPage();

    await screen.findByText('Alpha');
    fireEvent.change(screen.getByLabelText('projects.nameLabel'), { target: { value: 'alpha' } });
    fireEvent.click(screen.getByRole('button', { name: 'projects.create' }));

    await screen.findByRole('heading', { level: 3, name: 'alpha' });
    const projectNames = screen
      .getAllByRole('heading', { level: 3 })
      .map(heading => heading.textContent);
    expect(projectNames).toEqual(['Alpha', 'alpha', 'zeta']);
  });

  it('locks the project name while a create request is pending', async () => {
    let finishCreate!: (project: { name: string; path: string }) => void;
    mocks.createProject.mockReturnValueOnce(
      new Promise(resolve => {
        finishCreate = resolve;
      })
    );
    mocks.listProjects.mockResolvedValue([
      { name: 'Existing project', path: 'C:\\Projects\\Existing' },
    ]);
    renderPage();

    await screen.findByText('Existing project');
    const nameInput = screen.getByLabelText('projects.nameLabel');
    fireEvent.change(nameInput, { target: { value: 'Pending project' } });
    fireEvent.click(screen.getByRole('button', { name: 'projects.create' }));

    expect(nameInput).toBeDisabled();
    expect(screen.getByRole('button', { name: 'projects.refresh' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'projects.open Existing project' })).toBeDisabled();
    finishCreate({ name: 'Pending project', path: 'C:\\OpenHuman\\projects\\Pending project' });
    await screen.findByText('Pending project');
  });

  it('ignores repeated form submissions while creation is pending', async () => {
    let finishCreate!: (project: { name: string; path: string }) => void;
    mocks.createProject.mockReturnValueOnce(
      new Promise(resolve => {
        finishCreate = resolve;
      })
    );
    renderPage();

    await screen.findByText('projects.empty');
    fireEvent.change(screen.getByLabelText('projects.nameLabel'), {
      target: { value: 'Single request' },
    });
    const form = screen.getByLabelText('projects.nameLabel').closest('form');
    if (!form) throw new Error('project name input is missing its form');

    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(mocks.createProject).toHaveBeenCalledOnce();
    finishCreate({ name: 'Single request', path: 'C:\\OpenHuman\\projects\\Single request' });
    await screen.findByText('Single request');
  });

  it('opens the selected project in the system file manager', async () => {
    mocks.listProjects.mockResolvedValue([{ name: 'Demo', path: 'C:\\OpenHuman\\projects\\Demo' }]);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'projects.open Demo' }));

    await waitFor(() =>
      expect(mocks.revealPath).toHaveBeenCalledWith('C:\\OpenHuman\\projects\\Demo')
    );
  });

  it('prevents opening another project while a folder reveal is pending', async () => {
    let finishReveal!: (value: void | PromiseLike<void>) => void;
    mocks.listProjects.mockResolvedValue([
      { name: 'First', path: 'C:\\Projects\\First' },
      { name: 'Second', path: 'C:\\Projects\\Second' },
    ]);
    mocks.revealPath.mockReturnValueOnce(
      new Promise(resolve => {
        finishReveal = resolve;
      })
    );
    renderPage();

    const openButton = await screen.findByRole('button', { name: 'projects.open First' });
    act(() => {
      fireEvent.click(openButton);
      fireEvent.click(openButton);
    });

    expect(screen.getByRole('button', { name: 'projects.opening First' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'projects.open Second' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'projects.refresh' })).toBeDisabled();
    expect(screen.getByLabelText('projects.nameLabel')).toBeDisabled();
    expect(mocks.revealPath).toHaveBeenCalledOnce();

    finishReveal();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'projects.open First' })).toBeEnabled()
    );
  });

  it('does not offer the native folder action outside Tauri', async () => {
    mocks.isTauri.mockReturnValue(false);
    mocks.listProjects.mockResolvedValue([
      { name: 'Demo', path: '/home/user/OpenHuman/projects/Demo' },
    ]);
    renderPage();

    await screen.findByText('Demo');

    expect(screen.queryByRole('button', { name: 'projects.open Demo' })).not.toBeInTheDocument();
  });

  it('surfaces errors when opening a project folder fails', async () => {
    mocks.listProjects.mockResolvedValue([{ name: 'Demo', path: 'C:\\OpenHuman\\projects\\Demo' }]);
    mocks.revealPath.mockRejectedValue(new Error('file manager unavailable'));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'projects.open Demo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('file manager unavailable');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'projects.open Demo' })).toBeEnabled()
    );
  });

  it('surfaces project creation errors', async () => {
    mocks.createProject
      .mockRejectedValueOnce(new Error('project already exists'))
      .mockResolvedValueOnce({ name: 'Duplicate', path: 'C:\\Projects\\Duplicate' });
    mocks.listProjects.mockResolvedValue([
      { name: 'Existing project', path: 'C:\\Projects\\Existing' },
    ]);
    renderPage();

    expect(await screen.findByText('Existing project')).toBeInTheDocument();
    const nameInput = screen.getByLabelText('projects.nameLabel');
    fireEvent.change(nameInput, { target: { value: 'Duplicate' } });
    fireEvent.click(screen.getByRole('button', { name: 'projects.create' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('project already exists');
    expect(screen.getByText('Existing project')).toBeInTheDocument();
    expect(nameInput).toBeEnabled();
    expect(nameInput).toHaveValue('Duplicate');

    fireEvent.click(screen.getByRole('button', { name: 'projects.create' }));
    expect(await screen.findByText('Duplicate')).toBeInTheDocument();
    expect(mocks.createProject).toHaveBeenCalledTimes(2);
  });
});
