import * as DocumentPicker from 'expo-document-picker';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { importEpubFile } from '@/services/epubImport';
import { importTxtFile } from '@/services/txtImport';
import { useTxtTocRulesStore } from '@/stores/txtTocRulesStore';
import { getErrorMessage } from '@/utils/errors';

/** 书架和本地书籍共用文件选择、格式检查与 TXT 分章规则。 */
export function useLocalBookImport(onImported: () => Promise<void>) {
  const pending = useRef(false);
  const [importing, setImporting] = useState(false);

  const handleImport = async () => {
    // 文件选择器打开期间也要防止重复唤起，此时还未开始解析。
    if (pending.current) return;
    pending.current = true;

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];
      if (!asset) return;

      const lowerName = asset.name.toLowerCase();
      const isEpub = lowerName.endsWith('.epub');

      if (!isEpub && !lowerName.endsWith('.txt')) {
        Alert.alert('暂不支持该格式', '当前支持导入 TXT 与 EPUB 文件。');
        return;
      }

      setImporting(true);

      const file = { uri: asset.uri, name: asset.name, size: asset.size };
      let message: string;

      if (isEpub) {
        const imported = await importEpubFile(file);

        message = `《${imported.title}》${imported.author ? ` · ${imported.author}` : ''}\n${imported.chapterCount} 章 · ${imported.characterCount} 字 · EPUB`;
      } else {
        await useTxtTocRulesStore.getState().load();

        const imported = await importTxtFile(file, {
          rules: useTxtTocRulesStore.getState().rules,
        });

        message = `《${imported.title}》\n${imported.chapterCount} 章 · ${imported.characterCount} 字 · ${imported.encoding}`;
      }

      await onImported();
      Alert.alert('导入成功', message);
    } catch (error) {
      Alert.alert('导入失败', getErrorMessage(error));
    } finally {
      pending.current = false;
      setImporting(false);
    }
  };

  return { importing, handleImport };
}
