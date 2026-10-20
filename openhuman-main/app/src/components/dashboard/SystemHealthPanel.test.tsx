import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SystemHealthPanel from './SystemHealthPanel';

const healthState = vi.hoisted(() => ({
  status: 'unknown' as 'unknown' | 'healthy' | 'unhealthy',
  checkedAt: null as string | null,
  latencyMs: null as number | null,
  httpStatus: null as number | null,
  failureReason: null as string | null,
}));

vi.mock('../../store/hooks', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) =>
    selector({ connectivity: { apiHealth: healthState } }),
}));
vi.mock('../../lib/i18n/I18nContext', () => ({
  useT: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

describe('SystemHealthPanel', () => {
  beforeEach(() => {
    healthState.status = 'unknown';
    healthState.checkedAt = null;
    healthState.latencyMs = null;
    healthState.httpStatus = null;
    healthState.failureReason = null;
  });

  it('shows an initial checking state before the first probe', () => {
    render(<SystemHealthPanel />);

    expect(screen.getByText('System health')).toBeInTheDocument();
    expect(screen.getByText('Checking')).toBeInTheDocument();
    expect(
      screen.getByText(/GET \/health · Waiting for the first health check/)
    ).toBeInTheDocument();
  });

  it('shows API availability, latency, response code, and the last check time', () => {
    healthState.status = 'healthy';
    healthState.checkedAt = '2026-10-20T00:00:00.000Z';
    healthState.latencyMs = 42;
    healthState.httpStatus = 200;

    render(<SystemHealthPanel />);

    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText(/GET \/health · 42 ms · HTTP 200/)).toBeInTheDocument();
    expect(screen.getByText(/Checked/)).toBeInTheDocument();
  });

  it('shows an explicit reason when the API health check fails', () => {
    healthState.status = 'unhealthy';
    healthState.failureReason = 'http-5xx';

    render(<SystemHealthPanel />);

    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText(/GET \/health · http-5xx/)).toBeInTheDocument();
  });
});
