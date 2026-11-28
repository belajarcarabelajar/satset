import { api } from "./client";

/**
 * Community API — achievement system.
 * Triggers server-side achievement evaluation for the current user
 * and returns newly unlocked achievements.
 */
export const communityApi = {
  async checkMyAchievements() {
    return await api.rpc('check_my_achievements');
  }
};
