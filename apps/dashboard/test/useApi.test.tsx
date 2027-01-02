import { act, renderHook, waitFor } from '@testing-library/react';
import { useApi } from '../src/useApi';

describe('useApi', () => {
  it('goes loading → data, then keeps data but marks it stale when a refresh fails', async () => {
    let fail = false;
    const load = vi.fn(async () => {
      if (fail) throw new Error('API weg');
      return [1, 2];
    });
    const { result } = renderHook(() => useApi(load, []));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual([1, 2]));
    expect(result.current).toMatchObject({ loading: false, stale: false, error: undefined });
    expect(result.current.updatedAt).toBeInstanceOf(Date);

    fail = true;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.stale).toBe(true));
    expect(result.current.data).toEqual([1, 2]);
    expect(result.current.error).toBe('API weg');

    fail = false;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.stale).toBe(false));
  });

  it('reports an error without stale data on a failed first load', async () => {
    const { result } = renderHook(() => useApi(async () => Promise.reject(new Error('nope')), []));
    await waitFor(() => expect(result.current.error).toBe('nope'));
    expect(result.current).toMatchObject({ loading: false, stale: false, data: undefined });
  });
});
