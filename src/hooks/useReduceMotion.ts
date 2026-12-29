import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReduceMotion(initialValue = false) {
  const [reduceMotion, setReduceMotion] = useState(initialValue);

  useEffect(() => {
    let pending = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (pending) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      pending = false;
      setReduceMotion(enabled);
    });
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
