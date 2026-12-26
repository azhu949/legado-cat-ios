import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Link2,
  Plus,
  Share,
  Trash,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { useDictRulesScreen } from '@/features/dictRules/useDictRulesScreen';
import {
  DICT_RULE_LIMIT,
  isValidDictUrlRule,
  type DictRule,
  type DictRuleDraft,
} from '@/services/dictRules';
import { useAppTheme } from '@/theme';

const EMPTY_DRAFT: DictRuleDraft = {
  name: '',
  urlRule: '',
};

function compact(value: string, limit = 60): string {
  const flat = value.replace(/\s+/g, ' ').trim();

  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

export default function DictRulesScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const {
    rules,
    enabledCount,
    goBack,
    setRuleEnabled,
    moveRule,
    editorOpen,
    editingRule,
    openEditor: showEditor,
    closeEditor,
    handleSave,
    handleDelete,
    importBusy,
    handleImport,
    handleExport,
  } = useDictRulesScreen();
  const [draft, setDraft] = useState<DictRuleDraft>(EMPTY_DRAFT);

  const [importOpen, setImportOpen] = useState(false);
  const [importInput, setImportInput] = useState('');
  const urlValue = draft.urlRule.trim();
  const urlUsable = urlValue.length > 0 && isValidDictUrlRule(urlValue);

  const openCreate = () => {
    setDraft(EMPTY_DRAFT);
    showEditor(null);
  };

  const openEditor = (rule: DictRule) => {
    setDraft({ name: rule.name, urlRule: rule.urlRule });
    showEditor(rule);
  };

  const submitImport = async () => {
    const notice = await handleImport(importInput);
    if (notice) {
      setImportOpen(false);
      setImportInput('');
      Alert.alert(notice.title, notice.message);
    }
  };

  return (
    <Screen scroll>
      <View style={[styles.header, { paddingTop: theme.spacing.sm }]}>
        <View style={styles.headerSide}>
          <IconButton icon={ChevronLeft} label="返回" onPress={goBack} />
        </View>
        <AppText variant="headline">词典规则</AppText>
        <View style={[styles.headerSide, styles.headerActions]}>
          <IconButton icon={Link2} label="导入规则" onPress={() => setImportOpen(true)} />
          <IconButton
            icon={Share}
            label="导出规则"
            onPress={() => {
              void handleExport();
            }}
          />
          <IconButton icon={Plus} label="新建词典" onPress={openCreate} />
        </View>
      </View>

      <AppText variant="caption1" color="tertiaryLabel" style={{ marginTop: theme.spacing.md }}>
        阅读时长按选中文字后点「词典」，会用这里的查询地址在内置浏览器打开结果页。地址里的 %s
        会被替换成选中的词，并按 URL 规则编码。当前启用 {enabledCount} 个，共 {rules.length} 个。
      </AppText>

      {rules.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="还没有词典"
          description="添加查询地址后，长按正文选词即可查词典"
          actionLabel="新建词典"
          onActionPress={openCreate}
        />
      ) : (
        <Card padded={false} style={{ marginTop: theme.spacing.lg }}>
          {rules.map((rule, index) => (
            <View
              key={rule.id}
              style={[
                styles.ruleRow,
                {
                  paddingVertical: theme.spacing.md,
                  paddingHorizontal: theme.layout.cardPadding,
                  borderBottomWidth: index < rules.length - 1 ? theme.layout.hairline : 0,
                  borderBottomColor: theme.colors.separator,
                },
              ]}
            >
              <Pressable
                onPress={() => openEditor(rule)}
                accessibilityRole="button"
                accessibilityLabel={`编辑词典 ${rule.name}`}
                style={styles.ruleMain}
              >
                <AppText
                  variant="body"
                  numberOfLines={1}
                  color={rule.enabled ? 'label' : 'tertiaryLabel'}
                >
                  {rule.name || rule.urlRule}
                </AppText>

                <AppText
                  variant="caption1"
                  color="secondaryLabel"
                  numberOfLines={1}
                  style={{ marginTop: 2 }}
                >
                  {compact(rule.urlRule, 52)}
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => moveRule(rule.id, -1)}
                disabled={index === 0}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`上移词典 ${rule.name}`}
                accessibilityState={{ disabled: index === 0 }}
              >
                <ChevronUp
                  size={18}
                  strokeWidth={2}
                  color={index === 0 ? theme.colors.tertiaryLabel : theme.colors.label}
                />
              </Pressable>

              <Pressable
                onPress={() => moveRule(rule.id, 1)}
                disabled={index === rules.length - 1}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`下移词典 ${rule.name}`}
                accessibilityState={{ disabled: index === rules.length - 1 }}
              >
                <ChevronDown
                  size={18}
                  strokeWidth={2}
                  color={
                    index === rules.length - 1 ? theme.colors.tertiaryLabel : theme.colors.label
                  }
                />
              </Pressable>

              <Switch
                value={rule.enabled}
                onValueChange={(enabled) => setRuleEnabled(rule.id, enabled)}
                trackColor={{ false: theme.colors.separator, true: theme.colors.accent }}
              />
            </View>
          ))}
        </Card>
      )}

      <Modal
        transparent
        animationType="slide"
        visible={editorOpen}
        statusBarTranslucent
        onRequestClose={closeEditor}
      >
        <View style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeEditor}
            accessibilityLabel="关闭词典编辑"
          />

          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.separator,
                paddingBottom: insets.bottom + theme.spacing.lg,
                borderTopLeftRadius: theme.radius.xl,
                borderTopRightRadius: theme.radius.xl,
              },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: theme.colors.separator }]}>
              <AppText variant="headline">{editingRule ? '编辑词典' : '新建词典'}</AppText>

              <Pressable onPress={closeEditor} hitSlop={10} accessibilityLabel="关闭">
                <X size={20} color={theme.colors.label} strokeWidth={2} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: theme.spacing.lg, paddingTop: theme.spacing.lg }}
            >
              <FormField
                label="词典名称"
                value={draft.name}
                onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
                placeholder="例如：百科"
              />

              <FormField
                label="查询地址"
                value={draft.urlRule}
                onChangeText={(urlRule) => setDraft((current) => ({ ...current, urlRule }))}
                placeholder="https://example.com/search?q=%s"
                hint={
                  urlValue.length > 0 && !urlUsable
                    ? '地址必须以 http(s):// 开头，并包含 %s'
                    : '用 %s 表示关键词位置，选中文字会做 URL 编码后替换'
                }
                multiline
                autoCapitalize="none"
              />

              <AppButton
                label={editingRule ? '保存修改' : '添加词典'}
                onPress={() => handleSave(draft)}
                fullWidth
              />

              {editingRule ? (
                <AppButton
                  label="删除词典"
                  icon={Trash}
                  variant="danger"
                  onPress={handleDelete}
                  fullWidth
                />
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={importOpen}
        statusBarTranslucent
        onRequestClose={() => setImportOpen(false)}
      >
        <View style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setImportOpen(false)}
            accessibilityLabel="关闭导入"
          />

          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.separator,
                paddingBottom: insets.bottom + theme.spacing.lg,
                borderTopLeftRadius: theme.radius.xl,
                borderTopRightRadius: theme.radius.xl,
              },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: theme.colors.separator }]}>
              <AppText variant="headline">导入词典</AppText>

              <Pressable
                onPress={() => setImportOpen(false)}
                hitSlop={10}
                accessibilityLabel="关闭"
              >
                <X size={20} color={theme.colors.label} strokeWidth={2} />
              </Pressable>
            </View>

            <View style={{ gap: theme.spacing.lg, paddingTop: theme.spacing.lg }}>
              <FormField
                label="规则地址或 JSON"
                value={importInput}
                onChangeText={setImportInput}
                placeholder="https://example.com/dict-rules.json 或粘贴 JSON"
                hint={`http(s) 地址会在线拉取；也可以直接粘贴 JSON 数组，字段可用 name、urlRule（或 url）、enable。总条数上限 ${DICT_RULE_LIMIT} 个。`}
                multiline
                autoCapitalize="none"
              />

              <AppButton
                label={importBusy ? '正在导入' : '开始导入'}
                onPress={() => {
                  void submitImport();
                }}
                disabled={importBusy}
                fullWidth
              />

              {importBusy ? (
                <View style={styles.importStatus}>
                  <ActivityIndicator color={theme.colors.accent} />
                  <AppText variant="footnote" color="secondaryLabel">
                    正在处理规则
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    justifyContent: 'flex-end',
  },
  headerSide: {
    width: 112,
    flexDirection: 'row',
    alignItems: 'center',
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ruleMain: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  importStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
