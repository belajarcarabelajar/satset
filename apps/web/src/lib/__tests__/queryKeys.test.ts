import { describe, it, expect } from 'vitest';
import { queryKeys } from '../queryKeys';

describe('queryKeys', () => {
  it('should produce consistent subscription keys', () => {
    expect(queryKeys.subscription('live')).toEqual(['subscription', 'live']);
    expect(queryKeys.subscription('test')).toEqual(['subscription', 'test']);
  });

  it('should produce consistent team keys', () => {
    expect(queryKeys.team.all).toEqual(['team']);
    expect(queryKeys.team.detail('user-1')).toEqual(['team', 'user-1']);
    expect(queryKeys.team.members('team-1')).toEqual(['team_members', 'team-1']);
    expect(queryKeys.team.analytics('team-1')).toEqual(['team_analytics', 'team-1']);
    expect(queryKeys.team.activity('team-1')).toEqual(['team_activity', 'team-1']);
    expect(queryKeys.team.contributors('team-1')).toEqual(['team_contributors', 'team-1']);
    expect(queryKeys.team.auditLogs('team-1', 0)).toEqual(['team_audit_logs', 'team-1', 0]);
  });

  it('should produce consistent notification keys', () => {
    expect(queryKeys.notifications('user-1')).toEqual(['notifications', 'user-1']);
  });
});
