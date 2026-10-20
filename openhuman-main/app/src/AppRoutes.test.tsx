import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./lib/platform', () => ({ getIsMobile: () => false }));
vi.mock('./components/DefaultRedirect', () => ({ default: () => <div>default-redirect</div> }));
vi.mock('./components/ProtectedRoute', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('./components/PublicRoute', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('./AppRoutesIOS', () => ({ default: () => <div>mobile-routes</div> }));
vi.mock('./features/human/HumanPage', () => ({ default: () => <div>human-page</div> }));
vi.mock('./pages/Accounts', () => ({ default: () => <div>accounts-page</div> }));
vi.mock('./pages/Home', () => ({ default: () => <div>home-page</div> }));
vi.mock('./pages/Intelligence', () => ({ default: () => <div>intelligence-page</div> }));
vi.mock('./pages/Invites', () => ({ default: () => <div>invites-page</div> }));
vi.mock('./pages/Notifications', () => ({ default: () => <div>notifications-page</div> }));
vi.mock('./pages/Projects', () => ({
  default: () => <div data-testid="projects-page">projects-page</div>,
}));
vi.mock('./pages/Rewards', () => ({ default: () => <div>rewards-page</div> }));
vi.mock('./pages/Routines', () => ({ default: () => <div>routines-page</div> }));
vi.mock('./pages/Settings', () => ({ default: () => <div>settings-page</div> }));
vi.mock('./pages/Skills', () => ({ default: () => <div>skills-page</div> }));
vi.mock('./pages/WebCallbackPage', () => ({ default: () => <div>callback-page</div> }));
vi.mock('./pages/Welcome', () => ({ default: () => <div>welcome-page</div> }));
vi.mock('./pages/onboarding/Onboarding', () => ({ default: () => <div>onboarding-page</div> }));
vi.mock('./pages/PttOverlayPage', () => ({ PttOverlayPage: () => <div>ptt-overlay-page</div> }));
vi.mock('./pages/WorkflowNew', () => ({ default: () => <div>workflow-new-page</div> }));
vi.mock('./pages/WorkflowsRun', () => ({ default: () => <div>workflows-run-page</div> }));
vi.mock('./pages/Channels', () => ({ default: () => <div>channels-page</div> }));

const AppRoutes = (await import('./AppRoutes')).default;

describe('AppRoutes', () => {
  it('renders Projects on the desktop protected route', () => {
    render(
      <MemoryRouter initialEntries={['/projects']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(screen.getByTestId('projects-page')).toBeInTheDocument();
    expect(screen.queryByText('mobile-routes')).not.toBeInTheDocument();
  });

  it('keeps the desktop route tree out of the mobile shell', () => {
    render(
      <MemoryRouter initialEntries={['/projects']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(screen.getByTestId('projects-page')).toBeInTheDocument();
    expect(screen.queryByText('mobile-routes')).not.toBeInTheDocument();
  });
});
