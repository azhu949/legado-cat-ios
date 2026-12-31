import { Button, HStack, Image, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  listRowBackground,
  listRowSeparatorTint,
  shapes,
  tint,
  toggleStyle,
} from '@expo/ui/swift-ui/modifiers';

import type { HighlightTagRule } from '@/services/highlightTagRules';
import { useHighlightTagRulesStore } from '@/stores/highlightTagRulesStore';
import { useAppTheme } from '@/theme';

interface HighlightTagRuleRowProps {
  rule: HighlightTagRule;
  first: boolean;
  last: boolean;
  onEdit: () => void;
}

export function HighlightTagRuleRow({ rule, first, last, onEdit }: HighlightTagRuleRowProps) {
  const { colors, layout, spacing } = useAppTheme();
  const moveRule = useHighlightTagRulesStore((state) => state.moveRule);
  const setRuleEnabled = useHighlightTagRulesStore((state) => state.setRuleEnabled);
  const title = rule.name || rule.tag;
  const size = layout.minTouchTarget;

  const moveButton = (direction: -1 | 1) => {
    const up = direction === -1;
    const atBoundary = up ? first : last;

    return (
      <Button
        onPress={() => moveRule(rule.id, direction)}
        modifiers={[
          buttonStyle('plain'),
          disabled(atBoundary),
          accessibilityLabel(`${up ? '上移' : '下移'}规则 ${title}`),
        ]}
      >
        <Image
          systemName={up ? 'chevron.up' : 'chevron.down'}
          color={atBoundary ? colors.tertiaryLabel : colors.secondaryLabel}
          modifiers={[
            font({ textStyle: 'callout', weight: 'medium' }),
            frame({ width: size, height: size }),
            contentShape(shapes.rectangle()),
          ]}
        />
      </Button>
    );
  };

  // 多个操作共用一行时，plain 样式让编辑和排序各自响应点击。
  return (
    <HStack
      spacing={0}
      modifiers={[listRowBackground(colors.fill), listRowSeparatorTint(colors.separator)]}
    >
      <Button
        onPress={onEdit}
        modifiers={[
          buttonStyle('plain'),
          accessibilityLabel(`编辑规则 ${title}`),
          accessibilityValue(rule.name ? `${rule.tag}，${rule.color}` : rule.color),
        ]}
      >
        <HStack
          spacing={spacing.sm}
          modifiers={[
            frame({
              minWidth: 0,
              maxWidth: layout.maxContentWidth,
              minHeight: size,
              alignment: 'leading',
            }),
            contentShape(shapes.rectangle()),
          ]}
        >
          <Image
            systemName="circle.fill"
            color={rule.color}
            modifiers={[font({ textStyle: 'subheadline' })]}
          />
          <VStack alignment="leading" spacing={spacing.xxs}>
            <Text
              modifiers={[
                font({ textStyle: 'body' }),
                foregroundStyle(rule.enabled ? colors.label : colors.secondaryLabel),
                lineLimit(1),
              ]}
            >
              {title}
            </Text>
            {rule.name ? (
              <Text
                modifiers={[
                  font({ textStyle: 'caption' }),
                  foregroundStyle(colors.secondaryLabel),
                  lineLimit(1),
                ]}
              >
                {rule.tag}
              </Text>
            ) : null}
          </VStack>
        </HStack>
      </Button>
      {moveButton(-1)}
      {moveButton(1)}
      <Toggle
        label={`启用规则 ${title}`}
        isOn={rule.enabled}
        onIsOnChange={(enabled) => setRuleEnabled(rule.id, enabled)}
        modifiers={[toggleStyle('switch'), tint(colors.accent), labelsHidden(), fixedSize()]}
      />
    </HStack>
  );
}
