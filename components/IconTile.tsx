import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';
import { useTheme } from '../theme';

type Props = {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  backgroundColor: string;
  size?: number;
  iconSize?: number;
};

export function IconTile({ name, color, backgroundColor, size = 40, iconSize = 20 }: Props) {
  const { radius } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: radius.button, backgroundColor, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={name} size={iconSize} color={color} /></View>;
}
