import { useEffect, useState } from 'react';
import { api } from '../lib/api.ts';
import type { EntityDef } from '../lib/types.ts';

export function useEntityMeta(entity: string | undefined) {
  const [meta, setMeta] = useState<EntityDef | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!entity) return;
    let live = true;
    setMeta(null);
    setError('');
    api.meta(entity).then((m) => live && setMeta(m)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [entity]);
  return { meta, error };
}
