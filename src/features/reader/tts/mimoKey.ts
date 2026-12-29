import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import { create } from 'zustand';

const KEY_NAME = 'readflow.mimo.api-key';

// 阅读页和配置页只共享密钥状态。替换密钥后用版本号隔离已预取的音频。
const useKeyState = create<{
  status: 'loading' | 'saved' | 'missing' | 'error';
  revision: number;
}>(() => ({ status: 'loading', revision: 0 }));

export async function readMimoKey() {
  try {
    return (await SecureStore.getItemAsync(KEY_NAME))?.trim() ?? '';
  } catch {
    throw new Error('无法读取小米 MiMo 密钥，请解锁设备后重试。');
  }
}

export function useMimoKeyStatus(enabled = true) {
  const state = useKeyState();

  useEffect(() => {
    if (!enabled || state.status !== 'loading') return;
    let cancelled = false;
    void readMimoKey().then(
      (key) => {
        if (!cancelled && useKeyState.getState() === state) {
          useKeyState.setState({ status: key ? 'saved' : 'missing' });
        }
      },
      () => {
        if (!cancelled && useKeyState.getState() === state) {
          useKeyState.setState({ status: 'error' });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, state]);

  return state;
}

export function retryMimoKeyRead() {
  useKeyState.setState({ status: 'loading' });
}

export function normalizeMimoKey(value: string) {
  const key = value.trim();
  if (!key || !/^[\x21-\x7e]+$/.test(key)) {
    throw new Error('请填写有效的小米 MiMo API Key，密钥中不能有空格或换行。');
  }
  return key;
}

export async function saveMimoKey(value: string | null) {
  const key = value === null ? null : normalizeMimoKey(value);
  try {
    if (key === null) {
      await SecureStore.deleteItemAsync(KEY_NAME);
    } else {
      // 首次解锁后，锁屏续读仍能取到密钥，换设备恢复备份时不迁移。
      await SecureStore.setItemAsync(KEY_NAME, key, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    }
  } catch {
    throw new Error('无法更新小米 MiMo 密钥，请解锁设备后重试。');
  }
  useKeyState.setState(({ revision }) => ({
    status: value === null ? 'missing' : 'saved',
    revision: revision + 1,
  }));
}
