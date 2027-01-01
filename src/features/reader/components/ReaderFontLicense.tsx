import { SymbolView } from 'expo-symbols';
import { Fragment, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { READER_FONT_LICENSE, READER_FONT_NOTICES } from '@/features/reader/fontLicenses';
import { READER_FONT_CATALOG } from '@/services/readerFontDownloads';
import { layout, spacing, typography } from '@/theme';
import { SettingsGroup, type ReaderPanelColors } from './ReaderSettingsControls';

interface LicenseRowProps {
  colors: ReaderPanelColors;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

function LicenseRow({ colors, title, subtitle, children }: LicenseRowProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}，${subtitle}` : title}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.control }]}
      >
        <View style={styles.labels}>
          <AppText variant="callout" style={{ color: colors.text }}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="footnote" style={{ color: colors.secondary }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <SymbolView
          name={expanded ? 'chevron.down' : 'chevron.right'}
          size={13}
          weight="semibold"
          tintColor={colors.secondary}
        />
      </Pressable>
      {expanded ? (
        <AppText selectable variant="subheadline" style={[styles.body, { color: colors.text }]}>
          {children}
        </AppText>
      ) : null}
    </View>
  );
}

export function ReaderFontLicense({ colors }: { colors: ReaderPanelColors }) {
  const { introduction, title, sections } = READER_FONT_LICENSE;

  return (
    <>
      <SettingsGroup colors={colors} header="共用许可">
        <LicenseRow colors={colors} title="SIL Open Font License 1.1">
          {introduction}
          {'\n\n'}
          {title}
          {sections.map(({ heading, body }) => (
            <Fragment key={heading}>
              {'\n\n'}
              <AppText variant="subheadline" style={[styles.heading, { color: colors.text }]}>
                {heading}
              </AppText>
              {'\n'}
              {body}
            </Fragment>
          ))}
        </LicenseRow>
      </SettingsGroup>

      <SettingsGroup colors={colors} header="版权声明">
        {READER_FONT_CATALOG.map(({ id, name }) => {
          const notice = READER_FONT_NOTICES[id];
          return (
            <LicenseRow key={id} colors={colors} title={name} subtitle={notice.originalName}>
              {notice.copyright}
            </LicenseRow>
          );
        })}
      </SettingsGroup>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: layout.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  labels: { flex: 1, gap: spacing.xxs },
  body: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    lineHeight: typography.body.lineHeight,
    letterSpacing: 0,
  },
  heading: { fontWeight: '600', lineHeight: typography.body.lineHeight, letterSpacing: 0 },
});
