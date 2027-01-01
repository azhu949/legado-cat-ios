import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { ExploreEntry } from '@/engine/source/legadoExplore';
import { useAppTheme } from '@/theme';

import { discoverLabel, discoverValue } from '../discoverFilters';
import type { ExploreFilterBar, ExploreFilterItem } from '../exploreFilterBar';
import { DiscoverSortPanel } from './DiscoverFilters';
import { DiscoverAction, PanelBody } from './DiscoverPanel';

interface SourceSettings {
  sourceId: string;
  title?: string;
  management: ExploreFilterBar;
}

function actionSymbol(entry: ExploreEntry) {
  const title = discoverLabel(entry.title);
  if (entry.browserTemplate) return title.includes('登录') ? 'person.crop.circle' : 'safari';
  switch (title) {
    case '更新配置':
      return 'arrow.triangle.2.circlepath';
    case '更新书源':
      return 'arrow.down.circle';
    case '登录书源':
    case '书源登录':
      return 'person.crop.circle';
    case '选择线路':
    case '切换线路':
      return 'arrow.triangle.swap';
    default:
      return 'gearshape';
  }
}

export function DiscoverSettingsPanel({
  sections,
  onChange,
  onClose,
  children,
}: {
  sections: SourceSettings[];
  onChange: (sourceId: string, entry: ExploreEntry, value?: string) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const theme = useAppTheme();
  const [route, setRoute] = useState<{ sourceId: string; item: ExploreFilterItem } | null>(null);

  if (route) {
    return (
      <PanelBody title="切换线路" onClose={() => setRoute(null)} back>
        <DiscoverSortPanel
          item={route.item}
          disabled={false}
          onReselect={() => setRoute(null)}
          onChange={(entry, value) => onChange(route.sourceId, entry, value)}
        />
      </PanelBody>
    );
  }

  return (
    <PanelBody title="更多设置" onClose={onClose}>
      {sections.map(({ sourceId, title, management }) => (
        <View key={sourceId}>
          {title ? (
            <AppText
              variant="headline"
              accessibilityRole="header"
              style={{ marginTop: theme.spacing.md }}
            >
              {title}
            </AppText>
          ) : null}
          {management.filters.map((item) => (
            <DiscoverAction
              key={item.key}
              symbol="arrow.triangle.swap"
              title="切换线路"
              detail={item.options.length ? discoverValue(item) : '暂无线路'}
              disabled={!item.options.length}
              onPress={() => setRoute({ sourceId, item })}
            />
          ))}
          {management.buttons.map(({ key, entry, label }) => (
            <DiscoverAction
              key={key}
              symbol={actionSymbol(entry)}
              title={discoverLabel(label)}
              onPress={() => onChange(sourceId, entry)}
            />
          ))}
        </View>
      ))}
      {children}
    </PanelBody>
  );
}
