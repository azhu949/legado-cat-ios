import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import {
  aboutDocuments,
  CONTACT_EMAIL,
  DOCUMENT_REVISION,
} from '@/features/profile/aboutDocuments';
import {
  DocumentCopyNotice,
  DocumentText,
  useDocumentCopy,
  type DocumentCopy,
} from '@/features/profile/components/DocumentCopy';
import { DOCUMENT_TOP, useDocumentNavigation } from '@/features/profile/useDocumentNavigation';
import { useAppTheme } from '@/theme';
import { MainPageTheme, mainPageStackOptions } from '@/theme/ReaderPageTheme';

type AboutDocument = (typeof aboutDocuments)[number];

function DocumentContact({
  title,
  contact,
  copy,
}: {
  title: string;
  contact: string;
  copy: DocumentCopy;
}) {
  const { colors, layout, radius, spacing } = useAppTheme();

  const composeEmail = async () => {
    try {
      const subject = encodeURIComponent(`阅读喵 · ${title}`);
      await Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${subject}`);
    } catch {
      Alert.alert('无法打开邮件应用', '可复制邮箱地址，使用其他邮件应用联系。', [
        { text: '取消', style: 'cancel' },
        { text: '复制邮箱', onPress: () => copy.copyText(CONTACT_EMAIL) },
      ]);
    }
  };

  return (
    <View
      style={{
        gap: spacing.lg,
        paddingTop: spacing.xxl,
        borderTopWidth: layout.hairline,
        borderTopColor: colors.separator,
      }}
    >
      <AppText variant="title2" accessibilityRole="header" style={styles.heading}>
        联系我们
      </AppText>
      <DocumentText {...copy.textProps} variant="callout">
        {contact}
      </DocumentText>
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          borderWidth: layout.hairline,
          borderColor: colors.separator,
        }}
      >
        <View style={{ padding: spacing.lg }}>
          <DocumentText {...copy.textProps}>{CONTACT_EMAIL}</DocumentText>
        </View>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            borderTopWidth: layout.hairline,
            borderTopColor: colors.separator,
          }}
        >
          <View style={styles.mailAction}>
            <TextButton
              label="写邮件"
              symbol="square.and.pencil"
              onPress={composeEmail}
              fullWidth
            />
          </View>
          <View style={styles.mailAction}>
            <TextButton
              label={copy.status === 'email' ? '已复制' : '复制邮箱'}
              symbol={copy.status === 'email' ? 'checkmark' : 'doc.on.doc'}
              color="label"
              onPress={() => copy.copyText(CONTACT_EMAIL)}
              fullWidth
            />
          </View>
        </View>
      </View>
      <AppText variant="footnote" color="secondaryLabel" style={styles.note}>
        请勿发送密码、验证码、身份证件或完整备份。截图请先遮盖个人信息。
      </AppText>
    </View>
  );
}

export default function AboutDocumentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const document = aboutDocuments.find((item) => item.id === id);
  if (!document) return <Redirect href="/about" />;

  return (
    <MainPageTheme>
      <AboutDocumentContent key={document.id} document={document} />
    </MainPageTheme>
  );
}

function AboutDocumentContent({ document }: { document: AboutDocument }) {
  const theme = useAppTheme();
  const { colors, layout, spacing } = theme;
  const { width } = useWindowDimensions();
  const contactIndex = document.sections.length;
  const copy = useDocumentCopy();
  const navigation = useDocumentNavigation(contactIndex);
  const { scroll, scrollProps, activeIndex, measureSection } = navigation;

  const jumpTo = (index: number) => {
    copy.clearSelection();
    navigation.jumpTo(index);
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...mainPageStackOptions(theme),
          title: document.title,
          headerShadowVisible: false,
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="list.bullet" accessibilityLabel={`${document.title}目录`}>
          <Stack.Toolbar.MenuAction
            icon="arrow.up"
            isOn={activeIndex === DOCUMENT_TOP}
            onPress={() => jumpTo(DOCUMENT_TOP)}
          >
            回到开头
          </Stack.Toolbar.MenuAction>
          {document.sections.map(({ title }, index) => (
            <Stack.Toolbar.MenuAction
              key={title}
              isOn={activeIndex === index}
              onPress={() => jumpTo(index)}
            >
              {`${index + 1}. ${title}`}
            </Stack.Toolbar.MenuAction>
          ))}
          <Stack.Toolbar.MenuAction
            icon="envelope"
            isOn={activeIndex === contactIndex}
            onPress={() => jumpTo(contactIndex)}
          >
            联系我们
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>

      <Screen topInset={false} contentStyle={{ paddingHorizontal: spacing.none }}>
        <ScrollView
          ref={scroll}
          {...scrollProps}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{
            paddingHorizontal: layout.screenPadding,
            paddingBottom: spacing.huge,
          }}
        >
          <View style={{ paddingVertical: spacing.xxl, gap: spacing.sm }}>
            <AppText
              variant="title1"
              accessibilityRole="header"
              style={[styles.heading, styles.title, width < 360 && styles.compactTitle]}
            >
              {document.headline}
            </AppText>
            <AppText variant="footnote" color="secondaryLabel">
              {`更新于 ${DOCUMENT_REVISION}`}
            </AppText>
          </View>
          <DocumentText {...copy.textProps}>{document.summary}</DocumentText>
          <View
            style={{
              paddingTop: spacing.md,
              paddingBottom: spacing.xxl,
              borderBottomWidth: layout.hairline,
              borderBottomColor: colors.separator,
            }}
          >
            <AppText variant="footnote" color="secondaryLabel" style={styles.note}>
              长按正文可选取并复制文字。
            </AppText>
          </View>

          {document.sections.map(({ title, paragraphs }, index) => (
            <View
              key={title}
              onLayout={({ nativeEvent }) => measureSection(index, nativeEvent.layout.y)}
              style={{ paddingTop: spacing.xxxl, gap: spacing.lg }}
            >
              <View style={[styles.chapter, { gap: spacing.md }]}>
                <AppText variant="title3" color="accent" accessible={false} style={styles.ordinal}>
                  {String(index + 1).padStart(2, '0')}
                </AppText>
                <AppText
                  variant="title2"
                  accessibilityRole="header"
                  accessibilityLabel={`${index + 1}. ${title}`}
                  style={[styles.heading, { flex: 1 }]}
                >
                  {title}
                </AppText>
              </View>
              {paragraphs.map((paragraph) => (
                <DocumentText key={paragraph} {...copy.textProps}>
                  {paragraph}
                </DocumentText>
              ))}
            </View>
          ))}

          <View
            onLayout={({ nativeEvent }) => measureSection(contactIndex, nativeEvent.layout.y)}
            style={{ marginTop: spacing.xxxl }}
          >
            <DocumentContact title={document.title} contact={document.contact} copy={copy} />
          </View>
        </ScrollView>
        <DocumentCopyNotice status={copy.status} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  title: { lineHeight: 38 },
  compactTitle: { fontSize: 24, lineHeight: 32 },
  heading: { fontFamily: 'Songti SC', fontWeight: '700', letterSpacing: 0.6 },
  chapter: { flexDirection: 'row', alignItems: 'baseline' },
  ordinal: { fontFamily: 'Georgia', fontStyle: 'italic', fontWeight: '400' },
  note: { lineHeight: 20 },
  mailAction: { flexGrow: 1, flexBasis: 136 },
});
