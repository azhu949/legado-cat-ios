import type { ReactNode } from 'react';

import { AppText } from '@/components/ui/AppText';
import { ReaderPlaybackBar } from '@/features/reader/components/ReaderPlaybackBar';
import { useReaderPanelColors } from '@/features/reader/components/ReaderSettingsControls';
import {
  formatSpeechRate,
  type TtsPlaybackProps,
  TtsRateControl,
  TtsStatus,
  TtsStopButton,
  TtsTransport,
} from '@/features/reader/components/TtsPlaybackControls';
import { withReaderColorAlpha } from '@/theme/readerTheme';

interface TtsBarProps extends TtsPlaybackProps {
  onOpenFullscreen: () => void;
  renderTools: () => ReactNode;
}

export function TtsBar(props: TtsBarProps) {
  const { palette, paused, index, total, rate, engineLabel, onRateChange } = props;
  const colors = useReaderPanelColors(palette);
  const secondary = withReaderColorAlpha(colors.text, 0.78);
  const speed = formatSpeechRate(rate);

  return (
    <ReaderPlaybackBar
      colors={colors}
      transport={<TtsTransport {...props} compact />}
      stop={<TtsStopButton color={secondary} onStop={props.onStop} />}
      renderTools={props.renderTools}
      speed={{
        label: `调整朗读语速，当前 ${speed}`,
        value: speed,
        control: <TtsRateControl colors={colors} rate={rate} onRateChange={onRateChange} />,
      }}
      settingsLabel={`打开朗读设置，${engineLabel}`}
      onOpenSettings={props.onOpenSettings}
      onOpenFullscreen={props.onOpenFullscreen}
    >
      <TtsStatus paused={paused} colors={colors} />
      <AppText
        variant="caption1"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ color: secondary, fontVariant: ['tabular-nums'] }}
      >
        {index + 1} / {total} 段
      </AppText>
    </ReaderPlaybackBar>
  );
}
