export const lightColors = {
  primary: '#16324F', secondary: '#FF6B35', danger: '#FF6B35', success: '#287A55',
  warning: '#D97706', warningSurface: '#FEF3C7',
  background: '#F3F6F8', surface: '#FFFFFF', surfaceAlt: '#E7EDF2', text: '#16324F', muted: '#60758A',
  border: '#D7E0E8', white: '#FFFFFF', onPrimary: '#FFFFFF', onDanger: '#16324F', navy: '#16324F',
  navyMuted: '#C6D3E2',
  successSurface: '#E7F2EB', dangerSurface: '#FFF0E9', blueSurface: '#E7EDF2', secondarySurface: '#FFF0E9',
};
export const darkColors = lightColors;
export const spacing = { xs: 4, sm: 8, md: 12, base: 18, lg: 24, xl: 32 } as const;
export const radius = { card: 16, button: 12, pill: 999 } as const;
export const typography = { title: 26, section: 17, body: 14, caption: 12 } as const;
export function useTheme() {
  return { colors: lightColors, spacing, radius, typography, isDark: false };
}
