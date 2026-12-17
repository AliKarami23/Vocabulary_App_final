import type { ThemePreference } from '../core/types';

export interface ThemePalette {
  isDark: boolean;
  bgCanvas: string;
  bgCanvasSecondary: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  borderElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentCyan: string;
  accentIndigo: string;
  accentViolet: string;
  accentAmber: string;
  accentEmerald: string;
  accentRose: string;
}

export const DARK_PALETTE: ThemePalette = {
  isDark: true,
  bgCanvas: '#090E1C',
  bgCanvasSecondary: '#0D1529',
  surface: 'rgba(22, 31, 58, 0.78)',
  surfaceElevated: 'rgba(32, 44, 78, 0.88)',
  border: 'rgba(255, 255, 255, 0.09)',
  borderElevated: 'rgba(255, 255, 255, 0.16)',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#64748B',
  accentCyan: '#38BDF8',
  accentIndigo: '#5A6AF8',
  accentViolet: '#805AF9',
  accentAmber: '#F59E0B',
  accentEmerald: '#10B981',
  accentRose: '#EF4444',
};

export const LIGHT_PALETTE: ThemePalette = {
  isDark: false,
  bgCanvas: '#F4F7FB',
  bgCanvasSecondary: '#EDF2F9',
  surface: 'rgba(255, 255, 255, 0.90)',
  surfaceElevated: '#FFFFFF',
  border: 'rgba(15, 23, 42, 0.08)',
  borderElevated: 'rgba(15, 23, 42, 0.12)',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  accentCyan: '#0284C7',
  accentIndigo: '#4F46E5',
  accentViolet: '#7C3AED',
  accentAmber: '#D97706',
  accentEmerald: '#059669',
  accentRose: '#DC2626',
};

export function resolvePalette(pref: ThemePreference, systemDark: boolean): ThemePalette {
  const dark = pref === 'dark' || (pref === 'system' && systemDark);
  return dark ? DARK_PALETTE : LIGHT_PALETTE;
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const RADII = {
  md: 14,
  lg: 20,
  xl: 24,
  full: 999,
};
