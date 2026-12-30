import { Redirect } from 'expo-router';

import { getStartupSettings, startupHomeHref } from '@/services/startupSettings';
import { useAppStore } from '@/stores/appStore';

/**
 * 根路径入口。
 *
 * 首页已移除，打开 App 与命中 `/` 时按「启动页面」设置落到对应 Tab，默认书架。
 * 根路径不放在 `(tabs)` 内：原生 Tab 会把未声明 Trigger 的 index 自动替换为第一个 Tab，
 * 因此这里等数据库启动完成后再重定向到设置的目标 Tab。
 */
export default function IndexRedirect() {
  const bootstrapStatus = useAppStore((state) => state.bootstrapStatus);
  if (bootstrapStatus !== 'ready') {
    return null;
  }

  // 数据库初始化已经预读了启动设置，直接使用同一份结果。
  return <Redirect href={startupHomeHref(getStartupSettings().defaultHomePage)} />;
}
