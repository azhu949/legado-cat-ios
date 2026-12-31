import { Text } from '@expo/ui/swift-ui';
import {
  font,
  foregroundStyle,
  listRowBackground,
  listRowSeparatorTint,
} from '@expo/ui/swift-ui/modifiers';

import { useAppTheme } from '@/theme';

export function useTtsFormStyles() {
  const theme = useAppTheme();
  const { colors } = theme;
  const row = [listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)];
  const heading = (title: string) => (
    <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(colors.label)]}>
      {title}
    </Text>
  );
  const caption = (text: string) => (
    <Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>{text}</Text>
  );
  return { theme, colors, row, heading, caption };
}
