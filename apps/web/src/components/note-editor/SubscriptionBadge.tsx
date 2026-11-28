/**
 * @file SubscriptionBadge.tsx
 * @description Compact subscription-tier badge displayed in the note editor
 * toolbar. Shows the user's current plan (Free, Pro, Team, Creator) with a
 * gradient icon and tier-appropriate colours.
 *
 * On hover, upgradeable tiers (Free → Pro, Pro → Team) display an "Upgrade" /
 * "To Team" CTA. Clicking the badge navigates to `/pricing` for upgradeable
 * tiers; non-upgradeable tiers (Team, Creator) render as a `role="status"`
 * element instead of a button.
 *
 * @module components/note-editor
 */

import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useSubscription } from '@/hooks/useSubscription';
import { cn } from '@/lib/utils';
import { Sparkles, Zap, Users, Crown, Rocket } from 'lucide-react';

/**
 * SubscriptionBadge renders a gradient pill showing the user's current
 * subscription tier. Upgradeable tiers show an interactive upgrade CTA on
 * hover and navigate to `/pricing` when clicked.
 *
 * @param className - Optional extra Tailwind classes for the outer element.
 */
export const SubscriptionBadge = ({ className }: { className?: string }) => {
    const { currentTier, isCreatorBypass } = useSubscription();
    const navigate = useNavigate();
    const [isHovered, setIsHovered] = useState(false);

    const displayTier = isCreatorBypass ? 'creator' : currentTier;

    // Only allow upgrade interactions for "free" and "pro"
    const isUpgradeable = displayTier === 'free' || displayTier === 'pro';

    const handleBadgeClick = () => {
        if (isUpgradeable) {
            navigate('/pricing');
        }
    };

    const getBadgeContent = () => {
        // Show Upgrade CTA when hovered on upgradeable tiers
        if (isHovered && isUpgradeable) {
            if (displayTier === 'free') {
                return {
                    label: 'Upgrade',
                    icon: <Zap className="w-3.5 h-3.5 mr-1 fill-amber-400 text-amber-500" />,
                    classes: 'from-amber-400/90 to-orange-500/90 border-amber-300/80 text-white shadow-[0_0_12px_rgba(245,158,11,0.5)] cursor-pointer'
                };
            }
            if (displayTier === 'pro') {
                return {
                    label: 'To Team',
                    icon: <Rocket className="w-3.5 h-3.5 mr-1 text-blue-100" />,
                    classes: 'from-blue-500/90 to-indigo-600/90 border-blue-400/80 text-white shadow-[0_0_12px_rgba(59,130,246,0.5)] cursor-pointer'
                };
            }
        }

        // Default tier badges
        switch (displayTier) {
            case 'creator':
                return {
                    label: 'Creator',
                    icon: <Crown className="w-3.5 h-3.5 mr-1" />,
                    classes: 'from-fuchsia-500 to-purple-600 border-fuchsia-400/80 text-white shadow-[0_0_12px_rgba(217,70,239,0.5)] cursor-default'
                };
            case 'team':
                return {
                    label: 'Team',
                    icon: <Users className="w-3.5 h-3.5 mr-1" />,
                    classes: 'from-blue-500 to-indigo-600 border-blue-400/80 text-white shadow-[0_0_12px_rgba(59,130,246,0.5)] cursor-default'
                };
            case 'pro':
                return {
                    label: 'Pro',
                    icon: <Zap className="w-3.5 h-3.5 mr-1 fill-white" />,
                    classes: 'from-amber-400 to-orange-500 border-amber-300/80 text-white shadow-[0_0_12px_rgba(245,158,11,0.5)] cursor-pointer'
                };
            case 'free':
            default:
                return {
                    label: 'Free',
                    icon: <Sparkles className="w-3.5 h-3.5 mr-1" />,
                    classes: 'from-gray-100 to-gray-200 border-gray-300 text-gray-700 dark:from-zinc-800 dark:to-zinc-900 dark:border-zinc-600 dark:text-zinc-300 shadow-xs cursor-pointer'
                };
        }
    };

    const { label, icon, classes } = getBadgeContent();

    return (
        <div
            className={cn(
                "flex items-center justify-center px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider rounded-md border-[1.5px] bg-linear-to-br hover:scale-[1.03] transition-all duration-300 ease-out",
                classes,
                className
            )}
            title={isUpgradeable ? (isHovered ? "View Pricing Plans" : `Current Plan: ${label}`) : `${label} Plan`}
            onClick={handleBadgeClick}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            role={isUpgradeable ? "button" : "status"}
            tabIndex={isUpgradeable ? 0 : undefined}
            onKeyDown={(e) => {
                if (isUpgradeable && (e.key === 'Enter' || e.key === ' ')) {
                    handleBadgeClick();
                }
            }}
        >
            <div className="flex items-center min-w-[50px] justify-center transition-opacity duration-200">
                {icon}
                <span>{label}</span>
            </div>
        </div>
    );
};
