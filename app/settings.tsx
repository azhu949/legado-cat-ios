import { Redirect } from 'expo-router';

/** 兼容旧设置链接，所有偏好都在「我的 → 系统设置」。 */
export default function SettingsRedirect() {
  return <Redirect href="/(tabs)/profile" />;
}
