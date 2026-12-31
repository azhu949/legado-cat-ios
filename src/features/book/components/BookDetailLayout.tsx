import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/ui/Screen';
import { useAppTheme } from '@/theme';

import { BookDetailHeader } from './BookDetailHeader';

export { ReaderPageTheme as BookDetailTheme } from '@/theme/ReaderPageTheme';

interface LayoutProps {
  onBack: () => void;
  right?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

export function BookDetailLayout({ onBack, right, actions, children }: LayoutProps) {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();

  return (
    <Screen contentStyle={{ paddingHorizontal: 0 }}>
      <BookDetailHeader onBack={onBack} right={right} />
      <ScrollView
        style={{ flex: 1 }}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xxl,
          paddingBottom: theme.spacing.xxl + (actions ? 0 : insets.bottom),
        }}
      >
        {children}
      </ScrollView>
      {actions}
    </Screen>
  );
}
