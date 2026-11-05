import { useColorScheme } from 'react-native';

export const lightColors = {
  primary: '#1F4E9C', secondary: '#D29A32', danger: '#C62828', success: '#27704A',
  background: '#EEF2F7', surface: '#FFFFFF', surfaceAlt: '#E7EDF5', text: '#12263F', muted: '#65758B',
  border: '#D5DEE9', white: '#FFFFFF', onPrimary: '#FFFFFF', onDanger: '#FFFFFF', navy: '#102A43',
  successSurface: '#E7F2EA', dangerSurface: '#FBEAEA', blueSurface: '#E6EDF7', secondarySurface: '#F8F0DF',
};
export const darkColors = {
  primary: '#8DB4F2', secondary: '#E4B34F', danger: '#EF7777', success: '#75C892',
  background: '#101A29', surface: '#1B293A', surfaceAlt: '#26374C', text: '#F4F6FA', muted: '#AAB7C7',
  border: '#35465B', white: '#FFFFFF', onPrimary: '#10223A', onDanger: '#FFFFFF', navy: '#102A43',
  successSurface: '#173527', dangerSurface: '#421F25', blueSurface: '#1B2E4B', secondarySurface: '#3D321B',
};
export const spacing = { xs: 4, sm: 8, md: 12, base: 16, lg: 24, xl: 32 } as const;
export const radius = { card: 12, button: 10, pill: 999 } as const;
export const typography = { title: 22, section: 16, body: 14, caption: 12 } as const;
export function useTheme() {
  const scheme = useColorScheme();
  return { colors: scheme === 'dark' ? darkColors : lightColors, spacing, radius, typography, isDark: scheme === 'dark' };
}
