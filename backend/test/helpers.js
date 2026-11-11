// A fake CaptchaSonic server built on fetch, so tests never touch the network.
export function fakeUpstream(handlers = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path: u.pathname, body });
    const h = handlers[u.pathname];
    const out = h ? await h(body, calls) : { status: 404, json: {} };
    return {
      ok: (out.status ?? 200) < 400,
      status: out.status ?? 200,
      json: async () => out.json,
    };
  };
  return { fetchImpl, calls };
}

export const B64 = 'A'.repeat(40); // passes the "looks like an image" check
