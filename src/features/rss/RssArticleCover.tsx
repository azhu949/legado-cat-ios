import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { decodeRssCover } from '@/services/rssRuntime';
import type { RssSource } from '@/services/rssSources';

export function RssArticleCover({ source, url }: { source: RssSource; url: string }) {
  const [uri, setUri] = useState(source.coverDecodeJs ? '' : url);
  const [ratio, setRatio] = useState(0.75);
  useEffect(() => {
    if (!source.coverDecodeJs) return;
    const controller = new AbortController();
    void decodeRssCover(source, url, controller.signal)
      .catch(() => url)
      .then((decoded) => {
        if (!controller.signal.aborted) setUri(decoded || url);
      });
    return () => controller.abort();
  }, [source, url]);
  const layout = source.articleStyle;
  return (
    <Image
      source={uri || null}
      contentFit="cover"
      onLoad={({ source: image }) => {
        if (layout === 3 && image.width && image.height) {
          setRatio(Math.min(2, Math.max(0.4, image.width / image.height)));
        }
      }}
      style={[
        styles.image,
        layout === 0
          ? styles.thumbnail
          : {
              width: '100%',
              aspectRatio: layout === 1 ? 1.65 : layout === 3 ? ratio : 0.68,
            },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  image: { borderRadius: 6 },
  thumbnail: { width: 96, height: 64 },
});
