export class HttpError extends Error { constructor(public status: number) { super(`HTTP ${status}`); } }
const wait = (n: number) => new Promise(r => setTimeout(r, n));
/** NOAA services return brief errors now and then, so try twice before giving up. A 404 is a real answer. */
export async function get(url: string, { signal, timeout = 15000, fresh = false }: { signal?: AbortSignal; timeout?: number; fresh?: boolean } = {}) {
  for (let i = 1; ; i++) {
    try {
      const t = AbortSignal.timeout(timeout);
      const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, t]) : t, cache: fresh ? 'no-cache' : 'default' });
      if (!r.ok) throw new HttpError(r.status);
      return r;
    } catch (e) {
      if (signal?.aborted || (e instanceof HttpError && e.status === 404) || i >= 2) throw e;
      await wait(700);
    }
  }
}
export const getJson = async <T,>(url: string, o?: Parameters<typeof get>[1]): Promise<T> => (await get(url, o)).json();
