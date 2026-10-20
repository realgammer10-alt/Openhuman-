import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const dispatchMock = vi.fn();
vi.mock('../../store/index', () => ({ store: { dispatch: dispatchMock } }));

const setApiHealthMock = vi.fn((payload: unknown) => ({
  type: 'connectivity/setApiHealth',
  payload,
}));
vi.mock('../../store/connectivitySlice', () => ({
  setApiHealth: (payload: unknown) => setApiHealthMock(payload),
}));

const checkBackendHealthyMock = vi.fn();
vi.mock('../backendHealth', () => ({ checkBackendHealthy: () => checkBackendHealthyMock() }));

async function flushPromises(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('backendHealthMonitor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    dispatchMock.mockClear();
    setApiHealthMock.mockClear();
    checkBackendHealthyMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('checks immediately and schedules a slower poll while healthy', async () => {
    checkBackendHealthyMock.mockResolvedValue({
      healthy: true,
      status: 200,
      latencyMs: 21,
      backendUrl: 'https://backend.test',
    });
    const { startBackendHealthMonitor, stopBackendHealthMonitor } =
      await import('../backendHealthMonitor');

    startBackendHealthMonitor();
    await flushPromises();

    expect(checkBackendHealthyMock).toHaveBeenCalledTimes(1);
    expect(setApiHealthMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'healthy', httpStatus: 200, latencyMs: 21 })
    );

    vi.advanceTimersByTime(30_000);
    await flushPromises();
    expect(checkBackendHealthyMock).toHaveBeenCalledTimes(2);
    stopBackendHealthMonitor();
  });

  it('retries failures sooner and publishes the failure reason', async () => {
    checkBackendHealthyMock
      .mockResolvedValueOnce({ healthy: false, reason: 'http-5xx', status: 503, latencyMs: 40 })
      .mockResolvedValue({
        healthy: true,
        status: 200,
        latencyMs: 15,
        backendUrl: 'https://backend.test',
      });
    const { startBackendHealthMonitor, stopBackendHealthMonitor } =
      await import('../backendHealthMonitor');

    startBackendHealthMonitor();
    await flushPromises();
    expect(setApiHealthMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'unhealthy', failureReason: 'http-5xx', httpStatus: 503 })
    );

    vi.advanceTimersByTime(5_000);
    await flushPromises();
    expect(checkBackendHealthyMock).toHaveBeenCalledTimes(2);
    stopBackendHealthMonitor();
  });

  it('does not publish a late response or keep polling after stop', async () => {
    let resolveProbe: ((value: unknown) => void) | undefined;
    checkBackendHealthyMock.mockReturnValue(
      new Promise(resolve => {
        resolveProbe = resolve;
      })
    );
    const { startBackendHealthMonitor, stopBackendHealthMonitor } =
      await import('../backendHealthMonitor');

    startBackendHealthMonitor();
    stopBackendHealthMonitor();
    resolveProbe?.({
      healthy: true,
      status: 200,
      latencyMs: 10,
      backendUrl: 'https://backend.test',
    });
    await flushPromises();

    expect(dispatchMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(checkBackendHealthyMock).toHaveBeenCalledTimes(1);
  });
});
