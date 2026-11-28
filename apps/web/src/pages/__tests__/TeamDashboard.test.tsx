import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TeamDashboard from '../TeamDashboard';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import { toast } from 'sonner';

expect.extend(matchers);

vi.setConfig({ testTimeout: 60000 });

// Mock react-router hooks
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock Recharts
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="recharts-container">{children}</div>,
  };
});

// Mock Sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Setup mocks for custom hooks
const mockUseSubscription = vi.fn();
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => mockUseSubscription(),
}));

const mockUsePlanStatus = vi.fn();
vi.mock('@/hooks/usePlanStatus', () => ({
  usePlanStatus: () => mockUsePlanStatus(),
}));

const mockUseSupabaseAuth = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => mockUseSupabaseAuth(),
}));

const mockUseTeam = vi.fn();
const mockUseTeamAnalytics = vi.fn();
const mockUseTeamActivity = vi.fn();
const mockUseTeamContributors = vi.fn();
const mockUseUpdateTeamRole = vi.fn();
const mockUseTransferTeamOwnership = vi.fn();
const mockUseTeamAuditLogs = vi.fn();

vi.mock('@/hooks/useTeam', () => ({
  useTeam: (opts: unknown) => mockUseTeam(opts),
  useTeamAnalytics: (id: unknown) => mockUseTeamAnalytics(id),
  useTeamActivity: (id: unknown) => mockUseTeamActivity(id),
  useTeamContributors: (id: unknown) => mockUseTeamContributors(id),
  useUpdateTeamRole: () => mockUseUpdateTeamRole(),
  useTransferTeamOwnership: () => mockUseTransferTeamOwnership(),
  useTeamAuditLogs: (id: unknown, page: unknown) => mockUseTeamAuditLogs(id, page),
}));

describe('TeamDashboard Page — TDD Test Suite', () => {
  const createTeamMock = vi.fn();
  const removeMemberMock = vi.fn();
  const inviteMemberMock = vi.fn();
  const leaveTeamMock = vi.fn();

  const mutateAsyncUpdateRole = vi.fn();
  const mutateAsyncTransferOwnership = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    // Default Subscription State: Team subscriber
    mockUseSubscription.mockReturnValue({
      isTeam: true,
      isLoading: false,
      subscription: {
        id: 'sub-123',
        metadata: { units: '5' },
      },
      isCreatorBypass: false,
    });

    mockUsePlanStatus.mockReturnValue({ creator: false, creatorTeamIds: [], tier: 'team', isLoading: false });

    // Default Auth State: Authenticated
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'owner-id', email: 'owner@example.com' },
      isLoading: false,
    });

    // Default Team State
    mockUseTeam.mockReturnValue({
      team: { id: 'team-123', name: 'Alpha Team Workspace', owner_id: 'owner-id' },
      members: [
        {
          id: 'member-1',
          user_id: 'owner-id',
          role: 'owner',
          profiles: { display_name: 'Owner User', avatar_url: '' },
        },
        {
          id: 'member-2',
          user_id: 'admin-id',
          role: 'admin',
          profiles: { display_name: 'Admin User', avatar_url: '' },
        },
        {
          id: 'member-3',
          user_id: 'member-id',
          role: 'member',
          profiles: { display_name: 'Member User', avatar_url: '' },
        },
      ],
      isLoading: false,
      isOwnerOrAdmin: true,
      createTeam: createTeamMock,
      isCreatingTeam: false,
      removeMember: removeMemberMock,
      isRemovingMember: false,
      inviteMember: inviteMemberMock,
      isInviting: false,
      currentUserRole: 'owner',
      leaveTeam: leaveTeamMock,
      isLeavingTeam: false,
    });

    // Default Analytics State
    mockUseTeamAnalytics.mockReturnValue({
      data: {
        purchasedSeats: 5,
        activeNotes: 42,
        storageBytes: 15 * 1024 * 1024, // 15 MB
      },
      isLoading: false,
    });

    // Default Activity State
    mockUseTeamActivity.mockReturnValue({
      data: [
        { date: '2026-05-15', notesCount: 4 },
        { date: '2026-05-16', notesCount: 8 },
      ],
      isLoading: false,
    });

    // Default Contributors State
    mockUseTeamContributors.mockReturnValue({
      data: [
        { user_id: 'owner-id', display_name: 'Owner User', avatar_url: '', notesCount: 30 },
        { user_id: 'admin-id', display_name: 'Admin User', avatar_url: '', notesCount: 12 },
      ],
    });

    // Default Mutations
    mockUseUpdateTeamRole.mockReturnValue({
      mutateAsync: mutateAsyncUpdateRole,
      isPending: false,
    });

    mockUseTransferTeamOwnership.mockReturnValue({
      mutateAsync: mutateAsyncTransferOwnership,
      isPending: false,
    });

    // Default Audit Logs
    mockUseTeamAuditLogs.mockReturnValue({
      data: {
        logs: [
          {
            id: 'log-1',
            action: 'add_member',
            actor_id: 'owner-id',
            target_user_id: 'admin-id',
            created_at: '2026-05-22T12:00:00Z',
            details: {},
          },
        ],
        hasMore: false,
        total: 1,
      },
      isLoading: false,
    });
  });

  const renderTeamDashboard = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <TeamDashboard />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render the loading spinner when loading sub or team status', () => {
    // Case 1: Subscription is loading
    mockUseSubscription.mockReturnValue({
      isTeam: false,
      isLoading: true,
      subscription: null,
      isCreatorBypass: false,
    });
    const { unmount } = renderTeamDashboard();
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
    unmount();

    // Case 2: Team is loading
    mockUseSubscription.mockReturnValue({
      isTeam: true,
      isLoading: false,
      subscription: { id: 'sub-123' },
      isCreatorBypass: false,
    });
    mockUseTeam.mockReturnValue({
      team: null,
      members: [],
      isLoading: true,
      isOwnerOrAdmin: false,
      createTeam: createTeamMock,
      isCreatingTeam: false,
      removeMember: removeMemberMock,
      isRemovingMember: false,
      inviteMember: inviteMemberMock,
      isInviting: false,
      currentUserRole: undefined,
      leaveTeam: leaveTeamMock,
      isLeavingTeam: false,
    });
    renderTeamDashboard();
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('should render upgrade panel if user is not a Team subscriber and not a team member', () => {
    mockUseSubscription.mockReturnValue({
      isTeam: false,
      isLoading: false,
      subscription: null,
      isCreatorBypass: false,
    });
    mockUseTeam.mockReturnValue({
      team: null,
      members: [],
      isLoading: false,
      isOwnerOrAdmin: false,
      createTeam: createTeamMock,
      isCreatingTeam: false,
      removeMember: removeMemberMock,
      isRemovingMember: false,
      inviteMember: inviteMemberMock,
      isInviting: false,
      currentUserRole: undefined,
      leaveTeam: leaveTeamMock,
      isLeavingTeam: false,
    });

    renderTeamDashboard();
    expect(screen.getByText('Upgrade to Team')).toBeInTheDocument();
    expect(screen.getByText('You need an active Team subscription to access this page.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Pricing' })).toHaveAttribute('href', '/pricing');
  });

  it('should render welcome setup team panel when user has subscription but no team is created yet', async () => {
    mockUseTeam.mockReturnValue({
      team: null,
      members: [],
      isLoading: false,
      isOwnerOrAdmin: false,
      createTeam: createTeamMock,
      isCreatingTeam: false,
      removeMember: removeMemberMock,
      isRemovingMember: false,
      inviteMember: inviteMemberMock,
      isInviting: false,
      currentUserRole: undefined,
      leaveTeam: leaveTeamMock,
      isLeavingTeam: false,
    });

    renderTeamDashboard();
    expect(screen.getByText('Welcome to your Team')).toBeInTheDocument();
    expect(screen.getByText('Create a team workspace to start inviting members and collaborating.')).toBeInTheDocument();

    const setupBtn = screen.getByRole('button', { name: 'Set Up Team' });
    expect(setupBtn).toBeInTheDocument();

    // Click setup - success
    createTeamMock.mockResolvedValueOnce({});
    fireEvent.click(setupBtn);
    expect(createTeamMock).toHaveBeenCalledWith('My Team Workspace');
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Team created successfully!');
    });

    // Click setup - failure
    createTeamMock.mockRejectedValueOnce(new Error('Network Error'));
    fireEvent.click(setupBtn);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to create team: Network Error');
    });
  });

  it('should render main dashboard layout with correct headers, seats, estimated storage, and active notes', async () => {
    // To check "3 / 5" rendering, the current user role must be non-owner so they aren't marked as Unlimited.
    mockUseTeam.mockReturnValue({
      team: { id: 'team-123', name: 'Alpha Team Workspace', owner_id: 'owner-id' },
      members: [
        {
          id: 'member-1',
          user_id: 'owner-id',
          role: 'owner',
          profiles: { display_name: 'Owner User', avatar_url: '' },
        },
        {
          id: 'member-2',
          user_id: 'admin-id',
          role: 'admin',
          profiles: { display_name: 'Admin User', avatar_url: '' },
        },
        {
          id: 'member-3',
          user_id: 'member-id',
          role: 'member',
          profiles: { display_name: 'Member User', avatar_url: '' },
        },
      ],
      isLoading: false,
      isOwnerOrAdmin: true,
      createTeam: createTeamMock,
      isCreatingTeam: false,
      removeMember: removeMemberMock,
      isRemovingMember: false,
      inviteMember: inviteMemberMock,
      isInviting: false,
      currentUserRole: 'admin', // non-owner to display explicit seat count
      leaveTeam: leaveTeamMock,
      isLeavingTeam: false,
    });

    renderTeamDashboard();

    // Verify workspace name header
    expect(screen.getByRole('heading', { name: 'Alpha Team Workspace' })).toBeInTheDocument();
    expect(screen.getByText('Manage your team members, roles, and organization analytics.')).toBeInTheDocument();

    // Verify seat usage, active notes, and storage cards
    expect(screen.getByText('Seat Usage')).toBeInTheDocument();
    expect(screen.getByText(/3\s*\/\s*5/)).toBeInTheDocument(); // members.length = 3, purchasedSeats = 5

    expect(screen.getByText('Active Notes')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();

    expect(screen.getByText('Storage Used')).toBeInTheDocument();
    expect(screen.getByText('15.00 MB')).toBeInTheDocument();

    // Check top contributors rendering
    expect(screen.getByText('Top Contributors')).toBeInTheDocument();
    expect(screen.getAllByText('Owner User').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Admin User').length).toBeGreaterThan(0);
    expect(screen.getByText((_, el) => el?.textContent === '30 notes')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.textContent === '12 notes')).toBeInTheDocument();

    // Check members list
    expect(screen.getByText('Team Members')).toBeInTheDocument();
    expect(screen.getByText('Member User')).toBeInTheDocument();
  });

  it('should handle back navigation successfully', () => {
    renderTeamDashboard();
    const backBtn = screen.getByRole('button', { name: /Go Back/i });
    fireEvent.click(backBtn);
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('should show unlimited seats badge if creator team or creator bypass is active', () => {
    // Creator bypass
    mockUseSubscription.mockReturnValue({
      isTeam: true,
      isLoading: false,
      subscription: null,
      isCreatorBypass: true,
    });
    const { unmount } = renderTeamDashboard();
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
    unmount();

    // Creator team (plan-status says the team belongs to the creator)
    mockUseSubscription.mockReturnValue({
      isTeam: true,
      isLoading: false,
      subscription: null,
      isCreatorBypass: false,
    });
    mockUseTeam.mockReturnValue({
      team: { id: 'team-123', name: 'Alpha Team Workspace', owner_id: 'owner-id' },
      members: [],
      isLoading: false,
      isOwnerOrAdmin: false,
      createTeam: createTeamMock,
      // A plain member, so only the creator-team flag can make the seats unlimited.
      currentUserRole: 'member',
    });
    const outside = renderTeamDashboard();
    expect(screen.queryByText('Unlimited')).not.toBeInTheDocument();
    outside.unmount();

    mockUsePlanStatus.mockReturnValue({ creator: false, creatorTeamIds: ['team-123'], tier: 'team', isLoading: false });
    renderTeamDashboard();
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
  });

  it('does not give unlimited seats to a member of creator team A who is viewing team B', () => {
    mockUseSubscription.mockReturnValue({
      isTeam: true,
      isLoading: false,
      subscription: null,
      isCreatorBypass: false,
    });
    mockUseTeam.mockReturnValue({
      team: { id: 'team-b', name: 'Bravo Team Workspace', owner_id: 'someone-else' },
      members: [],
      isLoading: false,
      isOwnerOrAdmin: false,
      createTeam: createTeamMock,
      currentUserRole: 'member',
    });
    mockUsePlanStatus.mockReturnValue({ creator: false, creatorTeamIds: ['team-a'], tier: 'team', isLoading: false });

    renderTeamDashboard();

    expect(screen.queryByText('Unlimited')).not.toBeInTheDocument();
  });

  it('should render seats full warning in invite member dialog when limit is reached', async () => {
    // Team with 3 members and 3 purchased seats (seats are full)
    mockUseTeam.mockReturnValue({
      team: { id: 'team-123', name: 'Alpha Team Workspace', owner_id: 'owner-id' },
      members: [
        { id: '1', user_id: 'owner', role: 'owner', profiles: { display_name: 'O' } },
        { id: '2', user_id: 'admin', role: 'admin', profiles: { display_name: 'A' } },
        { id: '3', user_id: 'member', role: 'member', profiles: { display_name: 'M' } },
      ],
      isLoading: false,
      isOwnerOrAdmin: true,
      createTeam: createTeamMock,
      inviteMember: inviteMemberMock,
      currentUserRole: 'admin', // non-owner so they aren't marked as Unlimited
    });
    mockUseTeamAnalytics.mockReturnValue({
      data: { purchasedSeats: 3, activeNotes: 10, storageBytes: 100 },
      isLoading: false,
    });

    renderTeamDashboard();

    const inviteBtn = screen.getByRole('button', { name: 'Invite Member' });
    fireEvent.click(inviteBtn);

    // Verify warning is visible
    expect(await screen.findByText(/All seats are in use/i)).toBeInTheDocument();
    expect(screen.getAllByText(/3\s*\/\s*3/).length).toBeGreaterThan(0);

    // Verify send button is disabled when seats are full
    const sendBtn = screen.getByRole('button', { name: 'Send Invite' });
    expect(sendBtn).toBeDisabled();
  });

  it('should successfully invite a member when seats are available', async () => {
    renderTeamDashboard();

    const inviteBtn = screen.getByRole('button', { name: 'Invite Member' });
    fireEvent.click(inviteBtn);

    const emailInput = screen.getByPlaceholderText('colleague@example.com');
    fireEvent.change(emailInput, { target: { value: 'new-colleague@example.com' } });

    const sendBtn = screen.getByRole('button', { name: 'Send Invite' });
    expect(sendBtn).not.toBeDisabled();

    // Success flow
    inviteMemberMock.mockResolvedValueOnce({});
    fireEvent.click(sendBtn);

    expect(inviteMemberMock).toHaveBeenCalledWith({ teamId: 'team-123', email: 'new-colleague@example.com' });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Successfully invited new-colleague@example.com');
    });

    // Reopen dialog for error flow
    fireEvent.click(inviteBtn);
    
    // We must query the newly mounted input element
    const newEmailInput = screen.getByPlaceholderText('colleague@example.com');
    fireEvent.change(newEmailInput, { target: { value: 'error-colleague@example.com' } });
    
    inviteMemberMock.mockRejectedValueOnce(new Error('User not found'));
    
    const newSendBtn = screen.getByRole('button', { name: 'Send Invite' });
    fireEvent.click(newSendBtn);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('User not found');
    });
  });

  it('should render settings matrix and audit logs list, supporting tab toggles and audit pagination', async () => {
    renderTeamDashboard();

    const settingsBtn = screen.getByRole('button', { name: 'Team Settings' });
    fireEvent.click(settingsBtn);

    // Dialog opens showing settings
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Permission Matrix')).toBeInTheDocument();
    expect(screen.getByText('Create and edit personal notes')).toBeInTheDocument();

    // Switch to Audit Logs tab
    const auditTabBtn = screen.getByRole('button', { name: 'Audit Logs' });
    fireEvent.click(auditTabBtn);

    // Audit logs render
    expect(screen.getByText('Activity Logs')).toBeInTheDocument();
    expect(screen.getAllByText(/Owner User/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/invited Admin User to the team/i)).toBeInTheDocument();

    // Verify pagination controls
    const nextBtn = screen.getByRole('button', { name: 'Next' });
    expect(nextBtn).toBeDisabled(); // hasMore = false

    const prevBtn = screen.getByRole('button', { name: 'Previous' });
    expect(prevBtn).toBeDisabled(); // page = 0
  });

  it('should support pagination audit logs fetch calls when hasMore is true', async () => {
    mockUseTeamAuditLogs.mockReturnValue({
      data: {
        logs: [
          { id: 'log-1', action: 'add_member', actor_id: 'owner-id', target_user_id: 'admin-id', created_at: '2026-05-22T12:00:00Z' }
        ],
        hasMore: true,
        total: 10,
      },
      isLoading: false,
    });

    renderTeamDashboard();

    const settingsBtn = screen.getByRole('button', { name: 'Team Settings' });
    fireEvent.click(settingsBtn);

    const auditTabBtn = screen.getByRole('button', { name: 'Audit Logs' });
    fireEvent.click(auditTabBtn);

    const nextBtn = screen.getByRole('button', { name: 'Next' });
    expect(nextBtn).not.toBeDisabled();

    // Click next
    fireEvent.click(nextBtn);
    expect(mockUseTeamAuditLogs).toHaveBeenLastCalledWith('team-123', 1);
  });

  it('should update role of a member when select role dropdown is clicked and changed', async () => {
    renderTeamDashboard();

    const roleDropdown = screen.getByDisplayValue('ADMIN');
    expect(roleDropdown).toBeInTheDocument();

    // Success flow
    mutateAsyncUpdateRole.mockResolvedValueOnce({});
    fireEvent.change(roleDropdown, { target: { value: 'member' } });

    expect(mutateAsyncUpdateRole).toHaveBeenCalledWith({
      teamId: 'team-123',
      userId: 'admin-id',
      newRole: 'member',
    });

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Member role updated');
    });

    // Failure flow
    mutateAsyncUpdateRole.mockRejectedValueOnce(new Error('Permission denied'));
    fireEvent.change(roleDropdown, { target: { value: 'admin' } });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to update role: Permission denied');
    });
  });

  it('should successfully remove a team team member via confirmation dialog', async () => {
    renderTeamDashboard();

    const trashBtn = document.querySelectorAll('button .lucide-trash-2')[0].closest('button');
    expect(trashBtn).toBeInTheDocument();

    if (trashBtn) {
      fireEvent.click(trashBtn);
    }

    // Alert dialog opens
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/Remove team member\?/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Admin User/i).length).toBeGreaterThan(0);

    const confirmBtn = screen.getByRole('button', { name: 'Remove Member' });

    // Success removal flow
    removeMemberMock.mockResolvedValueOnce({});
    fireEvent.click(confirmBtn);

    expect(removeMemberMock).toHaveBeenCalledWith({ teamId: 'team-123', userId: 'admin-id' });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Member removed successfully.');
    });
  });

  it('should support ownership transfer via confirmation dialog', async () => {
    renderTeamDashboard();

    // Find Make Owner buttons (crown icons)
    const makeOwnerBtns = screen.getAllByRole('button', { name: /Make Owner/i });
    expect(makeOwnerBtns.length).toBeGreaterThan(0);

    fireEvent.click(makeOwnerBtns[0]);

    // Warning dialog shows up
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/Transfer team ownership\?/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Admin User/i).length).toBeGreaterThan(0);

    const confirmBtn = screen.getByRole('button', { name: 'Transfer Ownership' });

    // Success transfer flow
    mutateAsyncTransferOwnership.mockResolvedValueOnce({});
    fireEvent.click(confirmBtn);

    expect(mutateAsyncTransferOwnership).toHaveBeenCalledWith({ teamId: 'team-123', newOwnerId: 'admin-id' });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Ownership transferred successfully.');
    });
  });

  it('should support leaving team for non-owner members', async () => {
    // Current user is an admin (non-owner)
    mockUseTeam.mockReturnValue({
      team: { id: 'team-123', name: 'Alpha Team Workspace', owner_id: 'owner-id' },
      members: [
        { id: '1', user_id: 'owner-id', role: 'owner', profiles: { display_name: 'Owner User' } },
        { id: '2', user_id: 'admin-id', role: 'admin', profiles: { display_name: 'Admin User' } },
      ],
      isLoading: false,
      isOwnerOrAdmin: true,
      currentUserRole: 'admin',
      leaveTeam: leaveTeamMock,
      isLeavingTeam: false,
    });
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'admin-id', email: 'admin@example.com' },
      isLoading: false,
    });

    renderTeamDashboard();

    const leaveBtn = screen.getByRole('button', { name: /Leave Team/i });
    expect(leaveBtn).toBeInTheDocument();

    fireEvent.click(leaveBtn);

    // Alert dialog pops up
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/Leave this team\?/i)).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: 'Leave Team' });

    // Success flow
    leaveTeamMock.mockResolvedValueOnce({});
    fireEvent.click(confirmBtn);

    expect(leaveTeamMock).toHaveBeenCalledWith('team-123');
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('You have left the team.');
    });
  });
});
