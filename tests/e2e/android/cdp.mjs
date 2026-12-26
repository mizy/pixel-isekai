import assert from 'node:assert/strict';

export function recordFailure(errors, method, event) {
  if (method === 'Network.responseReceived' && event.response.status >= 400) {
    errors.push(event.response.status + ' ' + event.response.url);
  } else if (method === 'Network.loadingFailed') {
    errors.push(event.type + ' ' + event.errorText);
  } else if (method === 'Runtime.exceptionThrown') {
    const info = event.exceptionDetails;
    errors.push(info.exception?.description ?? info.text);
  } else if (method === 'Runtime.consoleAPICalled' || method === 'Log.entryAdded') {
    const level = event.entry?.level ?? event.type;
    const message = event.entry?.text ?? event.args.map(arg => arg.value ?? arg.description).join(' ');
    if (level === 'error' || level === 'assert' || /ValidationError|while still bound|Error while parsing/i.test(message))
      errors.push(message || level);
  } else if (method === 'Inspector.targetCrashed') {
    errors.push('Target crashed');
  }
}

// Use the browser socket only for target management. Never attach to the default
// context or change download, emulation, network or storage settings on other tabs.
async function endpoint(port) {
  const { request } = await import('playwright-core');
  const http = await request.newContext({ baseURL: 'http://127.0.0.1:' + port, timeout: 10000 });
  try {
    const response = await http.get('/json/version', { maxRedirects: 0 });
    assert.equal(response.status(), 200, 'Chrome DevTools unavailable');
    const data = await response.json();
    assert.equal(data['Android-Package'], 'com.android.chrome');
    assert.match(data.Browser, /^Chrome\/\d+/);
    const { pathname } = new URL(data.webSocketDebuggerUrl);
    assert.match(pathname, /^\/devtools\/browser(?:\/[\w-]+)?$/);
    return { version: data.Browser, url: 'ws://127.0.0.1:' + port + pathname };
  } finally {
    await http.dispose();
  }
}

export async function connectChrome(port) {
  const { version, url } = await endpoint(port);
  return openConnection(new WebSocket(url), version);
}

export async function openConnection(socket, version) {
  const pending = new Map();
  const sessions = new Map();
  let disconnected;
  const closed = new Promise(resolve => { disconnected = resolve; });
  let sequence = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error, sessionId, method, params } = JSON.parse(data);
    if (id) pending.get(id)?.(error, result);
    else if (sessions.has(sessionId)) recordFailure(sessions.get(sessionId).errors, method, params);
  };
  socket.onclose = () => {
    for (const finish of pending.values()) finish({ message: 'CDP disconnected' });
    disconnected();
  };
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Chrome connection timeout')), 10000);
      socket.onopen = () => { clearTimeout(timer); resolve(); };
      socket.onerror = () => { clearTimeout(timer); reject(Error('Chrome socket error')); };
    });
  } catch (error) {
    socket.close();
    throw error;
  }
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      function finish(error, result) {
        clearTimeout(timer);
        pending.delete(id);
        if (error) reject(Error(method + ': ' + error.message));
        else resolve(result);
      }
      const timer = setTimeout(() => finish({ message: 'timeout' }), 15000);
      pending.set(id, finish);
      try {
        if (socket.readyState !== 1) throw Error('socket closed');
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      } catch (error) {
        finish(error);
      }
    });
  }
  return {
    version,
    async create() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      assert.ok(targetId, 'No new Chrome target');
      return targetId;
    },
    async attach(targetId, errors) {
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      assert.ok(sessionId);
      sessions.set(sessionId, { targetId, errors });
      return (method, params) => send(method, params, sessionId);
    },
    async closeTarget(targetId) {
      const result = await send('Target.closeTarget', { targetId });
      assert.equal(result.success, true);
      for (const [key, session] of sessions) if (session.targetId === targetId) sessions.delete(key);
    },
    async disconnect() {
      socket.close();
      let timer;
      try {
        await Promise.race([closed, new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('CDP disconnect timeout')), 5000);
        })]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
