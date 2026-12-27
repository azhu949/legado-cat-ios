import { router } from 'expo-router';

import { SourceNavButton } from './SourceNavButton';

export function SourceEditButton({ sourceId }: { sourceId?: string }) {
  return (
    <SourceNavButton
      symbol="pencil"
      label="编辑书源"
      disabled={!sourceId}
      onPress={() => {
        if (sourceId) router.push({ pathname: '/source/edit/[id]', params: { id: sourceId } });
      }}
    />
  );
}
