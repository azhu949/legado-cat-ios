import { Button, Image, Menu, Section } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  font,
  frame,
  menuOrder,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';

import type { BookSourceSummary } from '@/services/bookSources';
import { useAppTheme } from '@/theme';

interface SourceRowMenuProps {
  source: Pick<BookSourceSummary, 'id' | 'name'>;
  onDelete: () => void;
}

/** 与行内开关共用 SwiftUI 宿主，只在打开目标页面后读取书源规则。 */
export function SourceRowMenu({ source, onDelete }: SourceRowMenuProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const size = theme.layout.minTouchTarget;
  const params = { id: source.id };

  return (
    <Menu
      label={
        <Image
          systemName="ellipsis"
          color={theme.colors.secondaryLabel}
          modifiers={[
            font({ size: 17, weight: 'semibold' }),
            frame({ width: size, height: size }),
            contentShape(shapes.rectangle()),
          ]}
        />
      }
      modifiers={[menuOrder('fixed'), accessibilityLabel(`${source.name}，更多操作`)]}
    >
      <Section>
        <Button
          label="在该书源搜索"
          systemImage="magnifyingglass"
          onPress={() => router.push({ pathname: '/source/search/[id]', params })}
        />
        <Button
          label="浏览发现页"
          systemImage="safari"
          onPress={() => router.push({ pathname: '/source/explore/[id]', params })}
        />
        <Button
          label="登录书源"
          systemImage="person"
          onPress={() => router.push({ pathname: '/source/login/[id]', params })}
        />
      </Section>
      <Section>
        <Button
          label="编辑书源"
          systemImage="pencil"
          onPress={() => router.push({ pathname: '/source/edit/[id]', params })}
        />
        <Button
          label="规则编辑"
          systemImage="list.bullet"
          onPress={() => router.push({ pathname: '/source/rules/[id]', params })}
        />
        <Button
          label="书源调试"
          systemImage="ladybug"
          onPress={() => router.push({ pathname: '/source/test/[id]', params })}
        />
      </Section>
      <Section>
        <Button label="删除书源" systemImage="trash" role="destructive" onPress={onDelete} />
      </Section>
    </Menu>
  );
}
