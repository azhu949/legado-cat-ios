import { useEffect, useRef, useState } from 'react';

import { loadExplorePins, saveExplorePins } from '@/services/explorePins';
import { getErrorMessage } from '@/utils/errors';

interface Preference {
  sourceId: string;
  ids: string[] | null;
  error?: string;
}

export function useExplorePins(sourceId: string | null, defaults: string[]) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);

  useEffect(() => {
    let current = true;
    setPreference(null);
    if (sourceId) {
      void loadExplorePins(sourceId).then(
        (ids) => {
          if (current) setPreference({ sourceId, ids });
        },
        (error) => {
          if (current) setPreference({ sourceId, ids: null, error: getErrorMessage(error) });
        },
      );
    }
    return () => {
      current = false;
    };
  }, [sourceId]);

  const active = preference?.sourceId === sourceId ? preference : null;
  const ids = active?.ids ?? defaults;
  const save = async (next: string[] | null) => {
    if (!active || writing.current) return;
    writing.current = true;
    setSaving(true);
    try {
      await saveExplorePins(active.sourceId, next);
      setPreference((previous) =>
        previous === active ? { sourceId: active.sourceId, ids: next } : previous,
      );
    } catch (error) {
      setPreference((previous) =>
        previous === active ? { ...active, error: getErrorMessage(error) } : previous,
      );
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  return {
    ids,
    busy: !active || saving,
    error: active?.error,
    custom: active?.ids != null,
    toggle: (id: string) => save(ids.includes(id) ? ids.filter((key) => key !== id) : [...ids, id]),
    restore: () => save(null),
  };
}
