import * as Clipboard from 'expo-clipboard';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import {
  aboutDocuments,
  CONTACT_EMAIL,
  DOCUMENT_REVISION,
} from '@/features/profile/aboutDocuments';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

const documentIcons = {
  terms: 'doc.text.fill',
  privacy: 'hand.raised.fill',
  disclaimer: 'shield.fill',
} as const;

function DocumentContact({ title, contact }: { title: string; contact: string }) {
  const theme = useAppTheme();
  const [copied, setCopied] = useState(false);

  const composeEmail = async () => {
    try {
      const subject = encodeURIComponent(`阅读喵 · ${title}`);
      await Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${subject}`);
    } catch {
      Alert.alert('无法打开邮件应用', '请复制邮箱地址，使用其他邮件应用联系。');
    }
  };

  const copyEmail = async () => {
    try {
      const success = await Clipboard.setStringAsync(CONTACT_EMAIL);
      setCopied(success);
      if (success) return;
    } catch {
      setCopied(false);
    }
    Alert.alert('复制失败', '请长按邮箱地址手动复制。');
  };

  return (
    <Card
      style={{
        gap: theme.spacing.md,
        backgroundColor: theme.colors.accentSoft,
      }}
    >
      <AppText variant="headline" accessibilityRole="header">
        联系我们
      </AppText>
      <AppText
        selectable
        variant="callout"
        style={{ lineHeight: theme.typography.body.lineHeight }}
      >
        {contact}
      </AppText>
      <AppText selectable>{CONTACT_EMAIL}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        <AppButton label="写邮件" variant="secondary" onPress={composeEmail} />
        <AppButton label={copied ? '已复制' : '复制邮箱'} variant="secondary" onPress={copyEmail} />
      </View>
      <AppText variant="footnote" color="secondaryLabel">
        请勿发送密码、验证码、身份证件或完整备份。截图请先遮盖个人信息。
      </AppText>
    </Card>
  );
}

export default function AboutDocumentScreen() {
  return (
    <MainPageTheme>
      <AboutDocumentContent />
    </MainPageTheme>
  );
}

function AboutDocumentContent() {
  const theme = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const document = aboutDocuments.find((item) => item.id === id);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<number[]>([]);

  if (!document) {
    return <Redirect href="/about" />;
  }

  const { colors, layout, spacing, typography } = theme;
  const paragraphStyle = { lineHeight: typography.title2.lineHeight, letterSpacing: 0 };
  const contactIndex = document.sections.length;

  // 目录项和正文按同一顺序生成，字级、宽度变化时使用重新排版后的坐标。
  const jumpTo = (index: number) => {
    const y = offsets.current[index];
    if (y !== undefined) scroll.current?.scrollTo({ y, animated: false });
  };

  return (
    <>
      <Stack.Screen options={{ title: document.title, ...mainPageStackOptions(theme) }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="list.bullet" accessibilityLabel={`${document.title}目录`}>
          <Stack.Toolbar.MenuAction
            icon="arrow.up"
            onPress={() => scroll.current?.scrollTo({ y: 0, animated: false })}
          >
            回到开头
          </Stack.Toolbar.MenuAction>
          {document.sections.map(({ title }, index) => (
            <Stack.Toolbar.MenuAction key={title} onPress={() => jumpTo(index)}>
              {`${index + 1}. ${title}`}
            </Stack.Toolbar.MenuAction>
          ))}
          <Stack.Toolbar.MenuAction icon="envelope" onPress={() => jumpTo(contactIndex)}>
            联系我们
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>

      <Screen topInset={false} contentStyle={{ paddingHorizontal: spacing.none }}>
        <ScrollView
          key={document.id}
          ref={scroll}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{
            paddingHorizontal: layout.screenPadding,
            paddingTop: spacing.lg,
            paddingBottom: spacing.huge,
          }}
        >
          <Card
            style={{
              gap: spacing.md,
              backgroundColor: colors.accentSoft,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: theme.radius.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.surface,
                }}
              >
                <SymbolView
                  name={documentIcons[document.id]}
                  size={typography.title3.fontSize}
                  tintColor={colors.accent}
                />
              </View>
              <AppText variant="footnote" color="secondaryLabel" style={{ flexShrink: 1 }}>
                {`更新于 ${DOCUMENT_REVISION}`}
              </AppText>
            </View>
            <AppText variant="title1" accessibilityRole="header">
              {document.headline}
            </AppText>
            <AppText selectable style={paragraphStyle}>
              {document.summary}
            </AppText>
          </Card>

          {document.sections.map(({ title, paragraphs }, index) => (
            <View
              key={title}
              onLayout={({ nativeEvent }) => {
                offsets.current[index] = nativeEvent.layout.y;
              }}
              style={{
                paddingVertical: spacing.xl,
                paddingLeft: spacing.lg,
                gap: spacing.md,
                borderLeftWidth: 3,
                borderLeftColor: colors.accent,
                borderBottomWidth: index === contactIndex - 1 ? 0 : layout.hairline,
                borderBottomColor: colors.separator,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
                <AppText variant="title3" color="accent" accessible={false}>
                  {String(index + 1).padStart(2, '0')}
                </AppText>
                <AppText variant="title3" accessibilityRole="header" style={{ flex: 1 }}>
                  {title}
                </AppText>
              </View>
              {paragraphs.map((paragraph) => (
                <AppText key={paragraph} selectable style={paragraphStyle}>
                  {paragraph}
                </AppText>
              ))}
            </View>
          ))}

          <View
            onLayout={({ nativeEvent }) => {
              offsets.current[contactIndex] = nativeEvent.layout.y;
            }}
          >
            <DocumentContact title={document.title} contact={document.contact} />
          </View>
        </ScrollView>
      </Screen>
    </>
  );
}
