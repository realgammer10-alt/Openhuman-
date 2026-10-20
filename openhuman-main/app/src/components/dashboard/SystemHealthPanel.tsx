import { useT } from '../../lib/i18n/I18nContext';
import { useAppSelector } from '../../store/hooks';

const SystemHealthPanel = () => {
  const { t } = useT();
  const health = useAppSelector(state => state.connectivity.apiHealth);
  const status = health?.status ?? 'unknown';
  const statusText = {
    unknown: t('home.systemHealth.checking', 'Checking'),
    healthy: t('home.systemHealth.healthy', 'Available'),
    unhealthy: t('home.systemHealth.unhealthy', 'Unavailable'),
  }[status];
  const statusColor = {
    unknown: 'bg-stone-400',
    healthy: 'bg-sage-500',
    unhealthy: 'bg-coral-500',
  }[status];
  const checkedAt = health?.checkedAt
    ? new Date(health.checkedAt).toLocaleTimeString()
    : t('home.systemHealth.notChecked', 'Not checked yet');
  const detail =
    status === 'healthy'
      ? [
          health?.latencyMs != null ? `${health.latencyMs} ms` : null,
          health?.httpStatus != null ? `HTTP ${health.httpStatus}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : status === 'unhealthy'
        ? (health?.failureReason ?? t('home.systemHealth.probeFailed', 'Health check failed'))
        : t('home.systemHealth.awaitingFirstCheck', 'Waiting for the first health check');

  return (
    <section
      aria-labelledby="system-health-heading"
      className="mb-6 rounded-xl border border-stone-200 bg-white p-4 text-left dark:border-neutral-800 dark:bg-neutral-900">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2
          id="system-health-heading"
          className="text-sm font-semibold text-stone-800 dark:text-neutral-100">
          {t('home.systemHealth.title', 'System health')}
        </h2>
        <span className="text-xs text-stone-500 dark:text-neutral-400">
          {t('home.systemHealth.checked', 'Checked')} {checkedAt}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3" aria-live="polite">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusColor}`} aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-stone-800 dark:text-neutral-100">
              {t('home.systemHealth.api', 'Backend API')}
            </p>
            <p className="text-xs text-stone-500 dark:text-neutral-400">GET /health · {detail}</p>
          </div>
        </div>
        <span
          className={`shrink-0 text-sm font-medium ${
            status === 'healthy'
              ? 'text-sage-600 dark:text-sage-400'
              : status === 'unhealthy'
                ? 'text-coral-600 dark:text-coral-400'
                : 'text-stone-500 dark:text-neutral-400'
          }`}>
          {statusText}
        </span>
      </div>
    </section>
  );
};

export default SystemHealthPanel;
