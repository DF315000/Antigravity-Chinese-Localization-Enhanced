'use strict';
const fs = require('fs').promises;
const crypto = require('crypto');
const block = 1024 * 1024;

// 分片只在整个文件通过官方摘要后才能进入可安装缓存。
module.exports = async function fastDownload({ url, size, expected, partPath, state, openResponse, regularFile }) {
  const paths = Array.from({ length: Math.ceil(size / block) }, (_, i) => partPath + '.chunk-' + i);
  const length = i => Math.min(block, size - i * block);
  const pending = [];
  let preferred = false, stopped = false;
  let last = Date.now(), baseline = 0;
  function progress(delta) {
    state.receivedBytes += delta;
    state.percent = Math.min(99, Math.floor(state.receivedBytes * 100 / size));
    const now = Date.now();
    if (now - last >= 400 || state.receivedBytes === size) {
      state.speed = Math.max(0, Math.round((state.receivedBytes - baseline) * 1000 / Math.max(1, now - last)));
      baseline = state.receivedBytes;
      last = now;
    }
  }
  for (let i = 0; i < paths.length; i++) {
    const stat = await regularFile(paths[i]);
    if (stat && stat.size === length(i)) state.receivedBytes += stat.size;
    else {
      if (stat) await fs.unlink(paths[i]);
      pending.push(i);
    }
  }
  state.resumedBytes = baseline = state.receivedBytes;
  progress(0);
  const label = mirror => mirror ? 'gh-proxy.com' : 'GitHub 直连';
  async function fetchPart(i, mirror, ctrl, meter, limit) {
    const start = i * block, end = start + length(i) - 1;
    const timer = setTimeout(() => ctrl.abort(), limit);
    let used = 0;
    try {
      const res = await openResponse(url, { mirror, range: 'bytes=' + start + '-' + end, signal: ctrl.signal });
      if (res.statusCode !== 206 || res.headers['content-range'] !== 'bytes ' + start + '-' + end + '/' + size) {
        res.destroy();
        throw new Error('线路不支持准确分段');
      }
      const data = Buffer.alloc(length(i));
      for await (const chunk of res) {
        if (used + chunk.length > data.length) throw new Error('分段过长');
        chunk.copy(data, used);
        used += chunk.length;
        if (meter) progress(chunk.length);
      }
      if (used !== data.length) throw new Error('分段不完整');
      return { data, mirror };
    } catch (error) {
      if (meter) progress(-used);
      throw error;
    } finally { clearTimeout(timer); }
  }
  const save = (i, data) => fs.writeFile(paths[i], data, { flag: 'wx' });
  if (pending.length) {
    state.route = '直连与代理测速中';
    const first = pending.shift();
    const controllers = [new AbortController(), new AbortController()];
    let winner;
    try {
      winner = await Promise.any(controllers.map((ctrl, n) => fetchPart(first, Boolean(n), ctrl, false, 18000)));
    } catch (_) { return false; }
    finally { controllers.forEach(ctrl => ctrl.abort()); }
    preferred = winner.mirror;
    await save(first, winner.data);
    progress(winner.data.length);
    state.route = label(preferred);
  }
  async function worker() {
    try {
      while (!stopped && pending.length) {
        const i = pending.shift(), route = preferred;
        let result;
        try { result = await fetchPart(i, route, new AbortController(), true, 15000); }
        catch (_) {
          preferred = !route;
          state.route = '切换至 ' + label(preferred);
          try { result = await fetchPart(i, preferred, new AbortController(), true, 30000); }
          catch (_) { stopped = true; return; }
        }
        await save(i, result.data);
      }
    } finally { state.connections--; }
  }
  state.connections = Math.min(4, pending.length);
  const workers = await Promise.allSettled(Array.from({ length: state.connections }, worker));
  state.connections = 0;
  const failure = workers.find(r => r.status === 'rejected');
  if (failure) throw failure.reason;
  if (stopped) return false;
  state.route = (state.route || '本地分片') + ' · 校验中';
  const out = await fs.open(partPath, 'wx');
  const hash = crypto.createHash('sha256');
  try {
    for (let i = 0; i < paths.length; i++) {
      const stat = await regularFile(paths[i]);
      if (!stat || stat.size !== length(i)) throw new Error('分片大小异常');
      const bytes = await fs.readFile(paths[i]);
      hash.update(bytes);
      await out.writeFile(bytes);
    }
  } finally { await out.close(); }
  if (hash.digest('hex') !== expected) {
    await fs.unlink(partPath);
    await Promise.all(paths.map(p => fs.unlink(p)));
    return false;
  }
  return true;
};
