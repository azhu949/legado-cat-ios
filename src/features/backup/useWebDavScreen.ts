import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import {
  createEmptyWebDavConfig,
  loadWebDavConfig,
  saveWebDavConfig,
  testWebDavConnection,
  type WebDavConfig,
} from '@/services/webdav';
import { getErrorMessage } from '@/utils/errors';

/**
 * WebDAV 连接设置。
 *
 * 服务器地址、用户名与远程目录保存在本机 app_settings，密码保存在系统安全存储，
 * 都不会写进备份包；密码输入框不显示明文，保存后也只有本机的备份上传/下载会读取。
 */
export function useWebDavScreen() {
  const router = useRouter();

  const [initialConfig, setInitialConfig] = useState<WebDavConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;

    loadWebDavConfig()
      .then((value) => {
        if (active) {
          setInitialConfig(value);
        }
      })
      .catch((error) => {
        if (active) {
          setInitialConfig(createEmptyWebDavConfig());
          Alert.alert('读取 WebDAV 设置失败', getErrorMessage(error));
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/backup');
  };

  const handleSave = async (config: WebDavConfig) => {
    if (saving || testing) {
      return;
    }

    setStatus('');
    setSaving(true);

    try {
      await saveWebDavConfig(config);
      setStatus('已保存');
    } catch (error) {
      Alert.alert('保存失败', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (config: WebDavConfig) => {
    if (saving || testing) {
      return;
    }

    setStatus('');
    setTesting(true);

    try {
      const result = await testWebDavConnection(config);
      setStatus('连接成功');
      Alert.alert(
        '连接成功',
        result.directoryExists
          ? 'WebDAV 目录可以访问，可以上传或下载备份了。'
          : '服务器连接正常，远程目录尚不存在；上传备份时会自动创建。',
      );
    } catch (error) {
      Alert.alert('连接失败', getErrorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  return {
    initialConfig,
    goBack,
    saving,
    testing,
    status,
    clearStatus: () => setStatus(''),
    handleSave,
    handleTest,
  };
}
