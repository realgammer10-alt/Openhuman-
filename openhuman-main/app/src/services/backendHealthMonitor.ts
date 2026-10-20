/**
 * Periodically probes the hosted API health endpoint and publishes the latest
 * result to connectivity state. Healthy services are checked less frequently;
 * failures retry sooner to detect recovery promptly.
 */
import { setApiHealth } from '../store/connectivitySlice';
import { store } from '../store/index';
import { checkBackendHealthy } from './backendHealth';

const HEALTHY_INTERVAL_MS = 30_000;
const DEGRADED_INTERVAL_MS = 5_000;

let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
let generation = 0;

async function probe(runGeneration: number): Promise<void> {
  let healthy = false;
  try {
    const result = await checkBackendHealthy();
    if (runGeneration !== generation || !started) return;

    healthy = result.healthy;
    store.dispatch(
      setApiHealth({
        status: result.healthy ? 'healthy' : 'unhealthy',
        checkedAt: new Date().toISOString(),
        latencyMs: Number.isFinite(result.latencyMs) ? Math.max(0, result.latencyMs) : null,
        httpStatus: result.status ?? null,
        failureReason: result.healthy ? null : result.reason,
      })
    );
  } catch (error) {
    if (runGeneration !== generation || !started) return;
    console.error('[backend-health-monitor] Unexpected health probe failure:', error);
    store.dispatch(
      setApiHealth({
        status: 'unhealthy',
        checkedAt: new Date().toISOString(),
        latencyMs: null,
        httpStatus: null,
        failureReason: 'network',
      })
    );
  } finally {
    if (started && runGeneration === generation) {
      timer = setTimeout(
        () => void probe(runGeneration),
        healthy ? HEALTHY_INTERVAL_MS : DEGRADED_INTERVAL_MS
      );
    }
  }
}

export function startBackendHealthMonitor(): void {
  if (started) return;
  started = true;
  generation += 1;
  void probe(generation);
}

export function stopBackendHealthMonitor(): void {
  if (!started) return;
  started = false;
  generation += 1;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}
