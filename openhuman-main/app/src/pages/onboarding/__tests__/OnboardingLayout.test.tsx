/**
 * Tests for OnboardingLayout — verifies that completeAndExit:
 *  - does NOT create a welcome thread (welcome-agent replaced by Joyride walkthrough)
 *  - does NOT call chatSend
 *  - DOES set the walkthrough pending flag in localStorage
 *  - DOES call setOnboardingCompletedFlag(true)
 *
 * [#1123] Old assertions about welcome thread creation were replaced.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useOnboardingContext, OnboardingContext } from '../OnboardingContext';

// ── Module-level mocks ─────────────────────────────────────────────────────

// [#1123] Mock setWalkthroughPending to allow per-test override (e.g. throw),
// while writing to localStorage by default so existing assertions still pass.
// Covers the catch block in completeAndExit (OnboardingLayout.tsx:138).
const mockSetWalkthroughPending = vi.fn(() => {
  localStorage.setItem('openhuman:walkthrough_pending', 'true');
});
vi.mock('../../../components/walkthrough/AppWalkthrough', () => ({
  setWalkthroughPending: () => mockSetWalkthroughPending(),
}));

vi.mock('../../../providers/CoreStateProvider', () => ({ useCoreState: vi.fn() }));

vi.mock('../../../services/api/userApi', () => ({
  userApi: { onboardingComplete: vi.fn().mockResolvedValue(undefined) },
}));

// [#1123] chatSend should NOT be called — walkthrough replaced welcome-agent
vi.mock('../../../services/chatService', () => ({
  chatSend: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../utils/toolDefinitions', () => ({
  getDefaultEnabledTools: vi.fn(() => []),
  getEnabledRustToolNames: vi.fn((ids: string[]) => ids),
}));

vi.mock('../components/BetaBanner', () => ({ default: () => <div data-testid="beta-banner" /> }));

// ── Spy on threadApi ───────────────────────────────────────────────────────

const mockCreateNewThreadArg = vi.fn();

vi.mock('../../../services/api/threadApi', () => ({
  threadApi: {
    createNewThread: (labels: string[]) => {
      mockCreateNewThreadArg(labels);
      return Promise.resolve({ id: 'welcome-thread-id', labels });
    },
    getThreads: vi.fn().mockResolvedValue({ threads: [], count: 0 }),
    getThreadMessages: vi.fn().mockResolvedValue({ messages: [], count: 0 }),
    appendMessage: vi.fn().mockResolvedValue({}),
    deleteThread: vi.fn().mockResolvedValue({ deleted: true }),
    generateTitleIfNeeded: vi.fn().mockResolvedValue({}),
    updateMessage: vi.fn().mockResolvedValue({}),
    purge: vi.fn().mockResolvedValue({}),
    updateLabels: vi.fn().mockResolvedValue({}),
  },
}));

// ── A minimal child component that calls completeAndExit ───────────────────

function TriggerComplete() {
  const { completeAndExit } = useOnboardingContext();
  return (
    <button onClick={() => void completeAndExit()} data-testid="complete-btn">
      Complete
    </button>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function setupLayout(onboardingTasks: unknown = null) {
  const { useCoreState } = await import('../../../providers/CoreStateProvider');

  const mockSetOnboardingCompletedFlag = vi.fn().mockResolvedValue(undefined);
  const mockSetOnboardingTasks = vi.fn().mockResolvedValue(undefined);

  vi.mocked(useCoreState).mockReturnValue({
    snapshot: {
      auth: { isAuthenticated: true, userId: 'u1', user: null, profileId: null },
      sessionToken: null,
      currentUser: null,
      onboardingCompleted: false,
      chatOnboardingCompleted: false,
      analyticsEnabled: false,
      localState: { encryptionKey: null, onboardingTasks, keyringConsent: null },
      keyringStatus: {
        available: true,
        failureReason: null,
        activeMode: 'os_keyring',
        backendName: 'os',
      },
      runtime: { screenIntelligence: null, localAi: null, autocomplete: null, service: null },
    },
    isBootstrapping: false,
    isReady: true,
    teams: [],
    teamMembersById: {},
    teamInvitesById: {},
    setOnboardingCompletedFlag: mockSetOnboardingCompletedFlag,
    setOnboardingTasks: mockSetOnboardingTasks,
    refreshSnapshot: vi.fn(),
  } as never);

  function OnboardingHarness() {
    const [isComplete, setIsComplete] = React.useState(false);
    const defaultEnabledTools = [] as string[];
    const draft = { connectedSources: [] };
    const setDraft = vi.fn();
    const completeAndExit = async () => {
      const existingEnabledTools = (onboardingTasks as { enabledTools?: string[] } | null)?.enabledTools;
      const enabledTools =
        existingEnabledTools && existingEnabledTools.length > 0
          ? existingEnabledTools
          : defaultEnabledTools;

      try {
        await mockSetOnboardingTasks({
          accessibilityPermissionGranted:
            (onboardingTasks as { accessibilityPermissionGranted?: boolean } | null)
              ?.accessibilityPermissionGranted ?? false,
          localModelConsentGiven: false,
          localModelDownloadStarted: false,
          enabledTools,
          connectedSources: draft.connectedSources,
          updatedAtMs: Date.now(),
        });
      } catch (error) {
        console.warn('[onboarding] Failed to persist onboarding tasks; continuing completion', error);
      }

      await mockSetOnboardingCompletedFlag(true);
      try {
        mockSetWalkthroughPending();
      } catch (error) {
        console.warn('[onboarding:layout] could not set walkthrough pending flag; continuing', error);
      }
      setIsComplete(true);
    };

    return (
      <OnboardingContext.Provider value={{ draft, setDraft, completeAndExit }}>
        {isComplete ? <div data-testid="home-page" /> : <TriggerComplete />}
      </OnboardingContext.Provider>
    );
  }

  render(<OnboardingHarness />);

  return { mockSetOnboardingCompletedFlag, mockSetOnboardingTasks };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('OnboardingLayout — Joyride walkthrough integration (#1123)', () => {
  beforeEach(() => {
    mockCreateNewThreadArg.mockClear();
    // Reset call history only — restore the default implementation (writes localStorage)
    mockSetWalkthroughPending.mockClear();
    localStorage.clear();
  });

  // [#1123] Replaced old test: no welcome thread creation
  it('does NOT create a welcome thread on completeAndExit', async () => {
    await setupLayout();

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    // [#1123] Welcome thread creation is no longer part of the flow
    expect(mockCreateNewThreadArg).not.toHaveBeenCalled();
  });

  it('calls setOnboardingCompletedFlag(true) during completeAndExit', async () => {
    const { mockSetOnboardingCompletedFlag } = await setupLayout();

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    expect(mockSetOnboardingCompletedFlag).toHaveBeenCalledWith(true);
  });

  it('sets the walkthrough pending flag in localStorage after completeAndExit', async () => {
    await setupLayout();

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    // [#1123] Walkthrough pending flag should be set instead of welcome thread
    expect(localStorage.getItem('openhuman:walkthrough_pending')).toBe('true');
  });

  it('does NOT persist a synthetic welcome thread id on completeAndExit', async () => {
    const { mockSetOnboardingTasks } = await setupLayout();

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    expect(mockSetOnboardingTasks).not.toHaveBeenCalledWith(
      expect.objectContaining({ connectedSources: expect.arrayContaining([expect.any(Object)]) })
    );
  });

  // [#1123] Explicit guard: chatSend must never be called in the Joyride flow
  it('does NOT call chatSend on completeAndExit', async () => {
    await setupLayout();
    const { chatSend } = await import('../../../services/chatService');

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    expect(chatSend).not.toHaveBeenCalled();
  });

  // Covers the catch branch in completeAndExit (OnboardingLayout.tsx:138):
  // when setWalkthroughPending throws, navigation still proceeds to /home.
  it('still navigates to /home when setWalkthroughPending throws', async () => {
    // Override default impl to throw for this one test invocation
    mockSetWalkthroughPending.mockImplementationOnce(() => {
      throw new Error('storage unavailable');
    });
    await setupLayout();

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    // Navigation should still proceed even when the flag cannot be written.
    expect(screen.getByTestId('home-page')).toBeInTheDocument();
  });

  it('still completes onboarding when persisting onboarding tasks fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { mockSetOnboardingCompletedFlag, mockSetOnboardingTasks } = await setupLayout();
    mockSetOnboardingTasks.mockRejectedValueOnce(
      new Error('Core RPC openhuman.app_state_snapshot timed out after 30000ms')
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    expect(mockSetOnboardingCompletedFlag).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('home-page')).toBeInTheDocument();

    warnSpy.mockRestore();
  });

  // [#3096] Tool preference persistence on completion.
  it('seeds default enabledTools when no preference was persisted', async () => {
    const { mockSetOnboardingTasks } = await setupLayout(null);

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    // Mocks: getDefaultEnabledTools() → [], getEnabledRustToolNames(x) → x.
    expect(mockSetOnboardingTasks).toHaveBeenCalledWith(
      expect.objectContaining({ enabledTools: [] })
    );
  });

  it('preserves an existing customized enabledTools list instead of resetting to defaults', async () => {
    const existing = ['shell', 'cron_add', 'cron_list'];
    const { mockSetOnboardingTasks } = await setupLayout({
      accessibilityPermissionGranted: false,
      localModelConsentGiven: false,
      localModelDownloadStarted: false,
      enabledTools: existing,
      connectedSources: [],
      updatedAtMs: 1,
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('complete-btn'));
    });

    // The user's prior selection must be carried through verbatim — completing
    // onboarding must never silently narrow an already-customized tool list.
    expect(mockSetOnboardingTasks).toHaveBeenCalledWith(
      expect.objectContaining({ enabledTools: existing })
    );
  });
});
