// Each caller can cancel its own wait without cancelling other subscribers.
export function createSharedGet({ request, uri, scope, revision, read, write, cancelled }) {
  const pending = new Map();
  function subscribe(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(cancelled());
    return new Promise((resolve, reject) => {
      const abort = () => reject(cancelled());
      signal.addEventListener('abort', abort, { once: true });
      promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
  }
  return function get(url, config = {}) {
    const { signal, skipCache, ...rest } = config;
    if (signal?.aborted) return Promise.reject(cancelled());
    // Custom transport/headers must not be shared with ordinary requests.
    if (Object.keys(rest).some(k => k !== 'params') || !url.startsWith('/') || url.startsWith('//')) {
      return request(url, config);
    }
    const session = scope();
    const version = revision();
    const key = JSON.stringify([session, version, uri(url, rest)]);
    if (pending.has(key)) return subscribe(pending.get(key), signal);
    const cached = !skipCache && read(key);
    if (cached) return subscribe(Promise.resolve(cached), signal);
    if (!pending.has(key)) {
      const work = Promise.resolve().then(() => {
        if (session !== scope()) throw cancelled();
        return request(url, rest);
      }).then(response => {
        if (session !== scope()) throw cancelled();
        if (version === revision() && response.status >= 200 && response.status < 300) write(key, url, response);
        return response;
      }).finally(() => pending.delete(key));
      pending.set(key, work);
    }
    return subscribe(pending.get(key), signal);
  };
}
