import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';

import { useT } from '../lib/i18n/I18nContext';
import {
  createProject,
  listProjects,
  validateProjectName,
  type ProjectSummary,
} from '../services/projectsApi';
import { revealPath } from '../utils/openUrl';
import { isTauri } from '../utils/tauriCommands/common';

const MAX_PROJECT_NAME_CHARS = 100;

const compareProjectNames = (left: string, right: string): number => {
  const normalizedLeft = left.toLowerCase();
  const normalizedRight = right.toLowerCase();
  if (normalizedLeft !== normalizedRight) {
    return normalizedLeft < normalizedRight ? -1 : 1;
  }
  return left < right ? -1 : left > right ? 1 : 0;
};

const Projects = () => {
  const { t } = useT();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectName, setProjectName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadedProjects, setHasLoadedProjects] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [openingProject, setOpeningProject] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const operationPending = useRef(false);

  const refreshProjects = useCallback(() => listProjects(), []);

  useEffect(() => {
    let cancelled = false;
    void refreshProjects()
      .then(loadedProjects => {
        if (!cancelled) {
          setProjects(loadedProjects);
          setHasLoadedProjects(true);
        }
      })
      .catch(loadError => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshProjects]);

  const handleRefresh = async () => {
    if (operationPending.current || isLoading || isCreating || openingProject !== null) return;

    operationPending.current = true;
    setIsLoading(true);
    setError(null);
    try {
      setProjects(await refreshProjects());
      setHasLoadedProjects(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      operationPending.current = false;
      setIsLoading(false);
    }
  };

  const projectNameValidationError = validateProjectName(projectName);
  const hasProjectNameValidationError = Boolean(projectName) && Boolean(projectNameValidationError);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = projectName.trim();
    const validationError = validateProjectName(name);
    if (!name || validationError) {
      setError(validationError ?? 'Project name cannot be empty');
      return;
    }

    if (operationPending.current || isLoading || isCreating || openingProject !== null) {
      return;
    }

    operationPending.current = true;
    setIsCreating(true);
    setError(null);
    try {
      const project = await createProject(name);
      setProjects(current =>
        [...current.filter(existing => existing.name !== project.name), project].sort((a, b) =>
          compareProjectNames(a.name, b.name)
        )
      );
      setHasLoadedProjects(true);
      setProjectName('');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : String(createError));
    } finally {
      operationPending.current = false;
      setIsCreating(false);
    }
  };

  const handleOpen = async (project: ProjectSummary) => {
    if (operationPending.current || isLoading || isCreating || openingProject !== null) return;

    operationPending.current = true;
    setOpeningProject(project.name);
    setError(null);
    try {
      await revealPath(project.path);
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : String(openError));
    } finally {
      operationPending.current = false;
      setOpeningProject(null);
    }
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8">
      <header className="mb-7">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-sage-600 dark:text-sage-300">
          {t('projects.eyebrow')}
        </p>
        <h1 className="text-3xl font-semibold text-stone-900 dark:text-neutral-100">
          {t('projects.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-stone-600 dark:text-neutral-400">
          {t('projects.description')}
        </p>
      </header>

      <form
        onSubmit={event => void handleCreate(event)}
        className="mb-6 rounded-2xl border border-stone-200 bg-white p-4 shadow-soft dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="project-name">
            {t('projects.nameLabel')}
          </label>
          <input
            id="project-name"
            maxLength={MAX_PROJECT_NAME_CHARS}
            aria-invalid={hasProjectNameValidationError}
            aria-describedby={hasProjectNameValidationError ? 'project-name-validation' : undefined}
            value={projectName}
            onChange={event => {
              setError(null);
              setProjectName(Array.from(event.target.value).slice(0, MAX_PROJECT_NAME_CHARS).join(''));
            }}
            placeholder={t('projects.namePlaceholder')}
            disabled={isLoading || isCreating || openingProject !== null}
            className={`min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-2 text-sm text-stone-900 outline-none focus:border-sage-500 dark:text-neutral-100 ${
              hasProjectNameValidationError
                ? 'border-coral-300 focus:border-coral-500 dark:border-coral-500/60 dark:focus:border-coral-400'
                : 'border-stone-200 dark:border-neutral-700'
            }`}
          />
          <button
            type="submit"
            disabled={
              !projectName.trim() ||
              !!projectNameValidationError ||
              isLoading ||
              isCreating ||
              openingProject !== null
            }
            className="rounded-xl bg-sage-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-50">
            {isCreating ? t('projects.creating') : t('projects.create')}
          </button>
        </div>
        {hasProjectNameValidationError && (
          <p
            id="project-name-validation"
            role="status"
            aria-live="polite"
            className="mt-2 text-xs text-coral-700 dark:text-coral-300">
            {projectNameValidationError}
          </p>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-coral-300 bg-coral-50 px-4 py-3 text-sm text-coral-800 dark:border-coral-500/30 dark:bg-coral-900/20 dark:text-coral-200">
          {error}
        </div>
      )}

      <section aria-labelledby="projects-list-title" aria-busy={isLoading}>
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="projects-list-title"
            className="text-lg font-semibold text-stone-900 dark:text-neutral-100">
            {t('projects.listTitle')}
          </h2>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isLoading || isCreating || openingProject !== null}
            className="rounded-lg px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-50 dark:text-neutral-300 dark:hover:bg-neutral-800">
            {isLoading ? t('projects.refreshing') : t('projects.refresh')}
          </button>
        </div>

        {isLoading && !hasLoadedProjects ? (
          <p
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            {t('projects.loading')}
          </p>
        ) : !hasLoadedProjects ? null : projects.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 p-6 text-sm text-stone-500 dark:border-neutral-700 dark:text-neutral-400">
            {t('projects.empty')}
          </p>
        ) : (
          <ul className="space-y-3">
            {projects.map(project => (
              <li
                key={project.path}
                className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="truncate font-medium text-stone-900 dark:text-neutral-100">
                    {project.name}
                  </h3>
                  <p className="mt-1 truncate text-xs text-stone-500 dark:text-neutral-500">
                    {project.path}
                  </p>
                </div>
                {isTauri() && (
                  <button
                    type="button"
                    onClick={() => void handleOpen(project)}
                    disabled={isLoading || isCreating || openingProject !== null}
                    aria-label={`${openingProject === project.name ? t('projects.opening') : t('projects.open')} ${project.name}`}
                    className="shrink-0 rounded-xl border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800">
                    {openingProject === project.name ? t('projects.opening') : t('projects.open')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
};

export default Projects;
