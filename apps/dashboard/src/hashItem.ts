import { useEffect, useState } from 'react';

/** "#/brain/<id>?tag=x" → path "brain/<id>", query "tag=x". */
export function hashParts(hash = window.location.hash): { path: string[]; query: URLSearchParams } {
  const raw = hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  return { path: path.split('/'), query: new URLSearchParams(query) };
}

function read(): string | undefined {
  const part = hashParts().path[1];
  return part ? decodeURIComponent(part) : undefined;
}

function useHashValue<T>(get: () => T, same: (a: T, b: T) => boolean = Object.is): T {
  const [value, setValue] = useState(get);
  useEffect(() => {
    const on = () => setValue((prev) => (same(prev, get()) ? prev : get()));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}

/** The item id in a deep link such as #/brain/<id>. */
export function useHashItem(): string | undefined {
  return useHashValue(read);
}

/** Filters in a link such as #/brain?tag=youtube (the home page links here). */
export function useHashQuery(): string {
  return useHashValue(() => hashParts().query.toString());
}
