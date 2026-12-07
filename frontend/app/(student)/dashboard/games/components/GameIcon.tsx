import {
  Crown,
  GraduationCap,
  MapPinned,
  Medal,
  Sigma,
  SpellCheck,
  Star,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { GameIconKey, LeaderboardBadge } from "@/types/games";

// One consistent line-icon set (SVG, 1.75 stroke) replaces the emoji: it renders the same on every
// device and takes the game's accent colour instead of a fixed cartoon palette.
const GAME_ICONS: Record<GameIconKey, LucideIcon> = {
  scholar: GraduationCap,
  geography: MapPinned,
  word: SpellCheck,
  algebra: Sigma,
};

const BADGE_ICONS: Record<LeaderboardBadge, { Icon: LucideIcon; className: string }> = {
  crown: { Icon: Crown, className: "text-amber-400" },
  trophy: { Icon: Trophy, className: "text-amber-300" },
  medal: { Icon: Medal, className: "text-orange-400" },
  star: { Icon: Star, className: "text-yellow-300" },
  target: { Icon: Target, className: "text-rose-400" },
  letters: { Icon: SpellCheck, className: "text-sky-400" },
};

export function GameIcon({ icon, size = 22, color, className }: { icon: GameIconKey; size?: number; color?: string; className?: string }) {
  const Icon = GAME_ICONS[icon];
  return <Icon size={size} strokeWidth={1.75} color={color} className={className} aria-hidden="true" />;
}

export function BadgeIcon({ badge, size = 18 }: { badge: LeaderboardBadge; size?: number }) {
  const { Icon, className } = BADGE_ICONS[badge];
  return <Icon size={size} strokeWidth={1.75} className={className} aria-hidden="true" />;
}
