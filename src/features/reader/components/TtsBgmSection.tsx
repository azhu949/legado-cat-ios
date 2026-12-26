/**
 * 朗读面板里的「背景音乐」一栏。
 *
 * 只支持从本机导入音频文件；曲目列表、开关与音量都存在阅读设置里，
 * 朗读页根据这些设置播放，面板本身不持有播放器。
 */

import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import {
  PanelIconButton,
  SettingsGroup,
  SettingsRow,
  SettingsSliderRow,
  SettingsSwitchRow,
  type ReaderPanelColors,
} from '@/features/reader/components/ReaderSettingsControls';
import { deleteReaderBgmTrackFile, pickReaderBgmTrackFile } from '@/services/readerBgm';
import {
  READER_BGM_TRACK_LIMIT,
  READER_BGM_VOLUME_RANGE,
  type ReaderBgmTrack,
} from '@/theme/readerBgm';
import { useReaderSettingsStore } from '@/stores/readerSettingsStore';

function useSelectedTrack() {
  return useReaderSettingsStore(
    ({ bgmTracks, bgmTrackId }) =>
      bgmTracks.find((track) => track.id === bgmTrackId) ?? bgmTracks[0],
  );
}

/** 首页只展示播放状态和当前曲目，导入与音量调节放在子页。 */
export function TtsBgmRow({ colors, onPress }: { colors: ReaderPanelColors; onPress: () => void }) {
  const enabled = useReaderSettingsStore((state) => state.bgmEnabled);
  const track = useSelectedTrack();

  return (
    <SettingsRow
      colors={colors}
      label="背景音乐"
      value={enabled ? (track?.name ?? '未导入') : '关闭'}
      chevron
      onPress={onPress}
    />
  );
}

export function TtsBgmSection({ colors }: { colors: ReaderPanelColors }) {
  const bgmEnabled = useReaderSettingsStore((state) => state.bgmEnabled);
  const bgmVolume = useReaderSettingsStore((state) => state.bgmVolume);
  const bgmTracks = useReaderSettingsStore((state) => state.bgmTracks);
  const activeTrack = useSelectedTrack();
  const setBgmEnabled = useReaderSettingsStore((state) => state.setBgmEnabled);
  const setBgmVolume = useReaderSettingsStore((state) => state.setBgmVolume);
  const setBgmTrackId = useReaderSettingsStore((state) => state.setBgmTrackId);
  const addBgmTrack = useReaderSettingsStore((state) => state.addBgmTrack);
  const removeBgmTrack = useReaderSettingsStore((state) => state.removeBgmTrack);
  const [importing, setImporting] = useState(false);
  /** 拖动音量滑块时的预览值；松手后清空，回到 store 里的音量 */
  const [previewVolume, setPreviewVolume] = useState<number | null>(null);

  const displayVolume = previewVolume ?? bgmVolume;
  const limitReached = bgmTracks.length >= READER_BGM_TRACK_LIMIT;

  const handleImport = async () => {
    if (importing || limitReached) {
      return;
    }

    setImporting(true);

    try {
      const result = await pickReaderBgmTrackFile();

      if (result.status === 'error') {
        Alert.alert('背景音乐导入失败', result.message);
        return;
      }

      if (result.status === 'cancelled') {
        return;
      }

      addBgmTrack(result.track);
    } finally {
      setImporting(false);
    }
  };

  const handleRemove = (track: ReaderBgmTrack) => {
    Alert.alert('删除背景音乐', `删除「${track.name}」后需要重新导入音频文件。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void deleteReaderBgmTrackFile(track.uri);
          removeBgmTrack(track.id);
        },
      },
    ]);
  };

  return (
    <>
      <SettingsGroup
        colors={colors}
        footer="所选曲目会随朗读循环播放、暂停或停止。调节背景音乐音量不会影响人声。"
      >
        <SettingsSwitchRow
          colors={colors}
          label="播放背景音乐"
          value={bgmEnabled}
          onValueChange={setBgmEnabled}
        />
        <SettingsSliderRow
          colors={colors}
          label="背景音乐音量"
          value={displayVolume}
          valueText={`${Math.round(displayVolume * 100)}%`}
          {...READER_BGM_VOLUME_RANGE}
          onPreview={setPreviewVolume}
          onCommit={(next) => {
            setPreviewVolume(null);
            setBgmVolume(next);
          }}
        />
      </SettingsGroup>

      <SettingsGroup
        colors={colors}
        header="曲目"
        footer={
          bgmTracks.length === 0
            ? '从本机导入音频后即可播放，支持 mp3、m4a、aac、wav 和 flac 格式。'
            : `已导入 ${bgmTracks.length}/${READER_BGM_TRACK_LIMIT} 首`
        }
      >
        {bgmTracks.map((track) => (
          <View key={track.id} style={styles.trackRow}>
            <View style={styles.trackChoice}>
              <SettingsRow
                colors={colors}
                label={track.name}
                checked={track.id === activeTrack?.id}
                accessibilityLabel={`选择背景音乐 ${track.name}`}
                onPress={() => setBgmTrackId(track.id)}
              />
            </View>
            <PanelIconButton
              symbol="trash"
              color={colors.secondary}
              label={`删除背景音乐 ${track.name}`}
              onPress={() => handleRemove(track)}
            />
          </View>
        ))}
        <SettingsRow
          colors={colors}
          label={
            importing
              ? '正在导入'
              : limitReached
                ? `最多 ${READER_BGM_TRACK_LIMIT} 首`
                : '导入背景音乐'
          }
          tone="accent"
          disabled={importing || limitReached}
          accessory={importing ? <ActivityIndicator size="small" color={colors.secondary} /> : null}
          onPress={() => {
            void handleImport();
          }}
        />
      </SettingsGroup>
    </>
  );
}

const styles = StyleSheet.create({
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
  },
  trackChoice: {
    flex: 1,
  },
});
