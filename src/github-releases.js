'use strict';

// 只解析固定官方仓库。页面中的外链、说明文本和缓存摘要均不能决定下载地址。
module.exports = function webReleases({ repo, readBuffer, openResponse, fail }) {
  const base = 'https://github.com/' + repo + '/releases';
  const valid = /^v?\d+(?:\.\d+){1,5}(?:-[a-zA-Z0-9.-]+)?$/;
  async function html(path) {
    const {buffer} = await readBuffer(base + path, 4 * 1024 * 1024, false, true);
    return buffer.toString('utf8');
  }
  async function page(n) {
    const text = await html('?page=' + n);
    const items = [];
    for (const match of text.matchAll(/"id":"(\d+)","anchorId":"release-([^"]+)","label":("(?:[^"\\]|\\.)*")/g)) {
      const id = Number(match[1]), tag = match[2];
      if (!Number.isSafeInteger(id) || id <= 0 || !valid.test(tag)) continue;
      const start = text.indexOf('<section id="release-' + tag + '"');
      if (start < 0) continue;
      const section = text.slice(start, text.indexOf('</section>', start));
      if (!section.includes('/releases/expanded_assets/' + tag + '"')) continue;
      const time = section.match(/<relative-time[^>]*datetime="([^"]+)"/);
      items.push({ id, tag_name: tag, name: JSON.parse(match[3]), published_at: time?.[1],
        prerelease: /[>-]Pre-release</i.test(section) || tag.includes('-'),
        html_url: base + '/tag/' + tag, web: true, assets: [{name:'app.asar.ready'}],
        body: '通过 GitHub 官方网页获取。下载时核对附件和校验值，完整更新说明见 GitHub 发布页面。' });
    }
    if (!items.length) throw fail('未能识别 GitHub 官方发布页');
    return { items, more: text.includes('/releases?page=' + (n + 1) + '"') };
  }
  async function list(n) {
    const first = await page(n * 2 - 1);
    const second = first.more ? await page(n * 2) : null;
    return { value: first.items.concat(second?.items || []), headers: { web: true,
      link: second?.more ? 'rel="next"' : 'end' } };
  }
  async function detail(id, tag) {
    if (!valid.test(tag)) throw fail('官方版本标签格式无效');
    const text = await html('/expanded_assets/' + tag);
    for (const name of ['app.asar.ready', 'app.asar']) {
      const suffix = '/download/' + tag + '/' + name;
      const row = text.split('</li>').find(part => part.includes('href="/' + repo + '/releases' + suffix + '"'));
      if (!row) continue;
      const digest = row.match(/>sha256:([a-f0-9]{64})</i)?.[1];
      if (!digest) throw fail('官方附件缺少 SHA-256 校验值，已停止下载');
      const url = base + suffix;
      const res = await openResponse(url, { range: 'bytes=0-0' });
      const size = res.statusCode === 206 ?
        Number(/^bytes 0-0\/(\d+)$/.exec(res.headers['content-range'])?.[1]) :
        Number(res.headers['content-length']);
      res.destroy();
      return {id, tag_name: tag, assets:[{name, size, digest:'sha256:' + digest, browser_download_url:url}]};
    }
    throw fail('此版本的官方发布页没有可用的汉化包');
  }
  return {list, detail};
};
