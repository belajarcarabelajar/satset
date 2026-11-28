

// Gamification Constants
export const RANK_TITLES = [
    { minLevel: 1, title: "Pencatat Pemula", icon: "📝" },
    { minLevel: 6, title: "Penulis Rajin", icon: "✍️" },
    { minLevel: 11, title: "Pengarang Handal", icon: "📖" },
    { minLevel: 21, title: "Maestro Kata", icon: "🏆" },
    { minLevel: 36, title: "Virtuoso Vokal", icon: "🎤" },
    { minLevel: 51, title: "Pujangga Abadi", icon: "📜" },
    { minLevel: 76, title: "Dewa Kata", icon: "🌟" },
];

export const XP_SOURCES = [
    { action: "Buat catatan baru", xp: "+10 XP", icon: "📝" },
    { action: "Setiap 100 karakter ditulis", xp: "+1 XP", icon: "⌨️" },
    { action: "Login harian", xp: "+5 XP", icon: "📅" },
    { action: "Streak 7 hari", xp: "+17 XP bonus", icon: "🔥" },
    { action: "Unlock achievement", xp: "25-200 XP", icon: "🏅" },
    { action: "Selesaikan challenge", xp: "50-500 XP", icon: "🎯" },
    { action: "Buat thread forum", xp: "+15 XP (maks 3/hari)", icon: "💬" },
    { action: "Reply di thread", xp: "+5 XP (maks 10/hari)", icon: "💭" },
    { action: "Thread kamu dapat 5 reply", xp: "+10 XP bonus", icon: "🎉" },
];

export function getLevel(totalXp: number) {
    // Guard clause for invalid XP
    if (typeof totalXp !== 'number' || totalXp < 0 || isNaN(totalXp)) {
        return {
            level: 1,
            progress: 0,
            xpInLevel: 0,
            xpNeeded: 100,
        };
    }

    const BASE = 100;
    const GROWTH = 1.2; // Reduced from 1.5 to make it more achievable
    let level = 1;
    let accumulated = 0;

    // Prevent infinite loop with a reasonable max level cap (e.g. 100)
    const MAX_LEVEL = 100;

    while (level <= MAX_LEVEL) {
        const needed = Math.floor(BASE * Math.pow(GROWTH, level - 1));
        if (accumulated + needed > totalXp) {
            return {
                level,
                progress: ((totalXp - accumulated) / needed) * 100,
                xpInLevel: totalXp - accumulated,
                xpNeeded: needed,
            };
        }
        accumulated += needed;
        level++;
    }

    // Cap at MAX_LEVEL
    return {
        level: MAX_LEVEL,
        progress: 100,
        xpInLevel: 0,
        xpNeeded: 0,
    };
}

export function getRankTitle(level: number) {
    return [...RANK_TITLES].reverse().find((r) => level >= r.minLevel) || RANK_TITLES[0];
}

export function formatValue(val: number): string {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
    return val.toString();
}
