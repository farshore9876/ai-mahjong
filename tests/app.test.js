// node --test tests/app.test.js  在内存里加载真实的前端和引擎，不启动服务器。
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const MJ = require('../web/engine.js');
const app = new vm.Script(fs.readFileSync(require.resolve('../web/app.js'), 'utf8'), { filename: 'web/app.js' });

const noop = () => {};
const tick = () => new Promise(resolve => setImmediate(resolve));

// 只模拟前端用到的控件、事件委托和本地接口。图像、声音、动画不参与逻辑测试。
async function table({ seat = 'bot', tiles, readError, save = () => ({ ok: true }) } = {}) {
  const nodes = new Map();
  function $(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '', dataset: {}, style: {}, classList: { add: noop, remove: noop, toggle: noop },
      addEventListener(type, handler) { this[type] = handler; },
      querySelector: $, querySelectorAll: () => [], createElement: () => $(Symbol()),
      focus: noop, setAttribute: noop, replaceChildren: noop, childNodes: [],
    });
    return nodes.get(selector);
  }
  const document = $('document');
  const seats = ['me', seat, 'bot', 'bot'];
  const config = { opponents: [{ id: 'external', name: '外部模型', kind: 'api', platform: 'deepseek' }], table: { seats } };
  const routes = { '/api/config': config, '/api/cli': {}, '/api/chars': { chars: [] } };
  let game;
  class Game extends MJ.Game {
    constructor(...args) { super(...args); game = this; }
    newRound() {
      super.newRound();
      // 庄家起手 13 张、首摸、杠后补牌。测试在庄家第一次打牌之前结束。
      const hand = tiles.split(' ').map(MJ.parseTile);
      this.players[0].hand = hand.slice(0, 13);
      this.wall[0] = hand[13];
      if (hand.length > 14) this.wall[this.wall.length - 1] = hand[14];
    }
  }
  await app.runInNewContext({
    console, document, window: {}, location: { protocol: 'http:' }, MJ: { ...MJ, Game }, PortraitTiles: { attach: noop },
    mahjongStartup: { ready: noop, fail(title) { assert.fail(title); } },
    fetch: async (url, options) => {
      assert.ok(Object.hasOwn(routes, url), '意料之外的请求 ' + url);
      if (options?.method === 'POST') return { json: () => save(JSON.parse(options.body)) };
      if (readError && url === '/api/config') return { ok: false, json: async () => ({ ok: false, error: readError }) };
      return { ok: true, json: async () => routes[url] };
    },
    addEventListener: noop, requestAnimationFrame: noop, setInterval: noop, clearInterval: noop,
    AbortController, clearTimeout, setTimeout: (fn, ms) => ms <= 100 ? setTimeout(fn, ms) : undefined,
  });
  const click = (act, data = {}) => document.click({ target: {
    closest: sel => sel === '[data-act]' ? { dataset: { act, ...data } } : null,
  } });
  const modal = ov => $('#ov').click({ target: { closest: () => ({ dataset: { ov } }) } });
  async function start() {
    seats.forEach((v, s) => { $(`#setupForm select[data-seat="${s}"]`).value = v; });
    game.scores = [6, -2, -2, -2];
    game.roundNo = 3;
    game.h.delay = async () => {};
    void modal('go'); // 返回的 Promise 要等整局结束；此处只等到轮到庄家。
    await tick();
  }
  return { $, click, modal, start, get game() { return game; } };
}

const winningHand = '1万 2万 3万 4万 5万 6万 7万 8万 9万 东 东 东 中 中';
for (const [scenario, tiles, action] of [
  ['暗杠补牌后', '东 东 东 1万 2万 3万 4万 5万 6万 1条 2条 7筒 中 东 白', 'angang'],
  ['等待确认自摸时', winningHand, 'hu'],
]) {
  test(scenario + '重开，恢复开局前的分数和局号', async () => {
    const t = await table({ tiles });
    await t.start();
    assert.ok(t.$('#mebody').innerHTML.includes(`data-act="${action}"`));
    if (action === 'angang') {
      t.click('angang', { t: MJ.parseTile('东') });
      await tick();
      assert.deepEqual([...t.game.scores], [12, -4, -4, -4]);
    }
    t.click('restarttop');
    assert.ok(t.$('#ovCard').innerHTML.includes('data-ov="restart"'));
    await t.modal('restart');
    await tick();
    assert.deepEqual([...t.game.scores], [6, -2, -2, -2]);
    assert.equal(t.game.roundNo, 3);
    assert.equal(t.game.over, false);
  });
}

test('暂停期间点胡不结算，继续后可以正常胡牌', async () => {
  const t = await table({ tiles: winningHand });
  await t.start();
  t.click('pause');
  t.click('hu');
  await tick();
  assert.equal(t.game.roundNo, 3);
  assert.deepEqual([...t.game.scores], [6, -2, -2, -2]);
  t.click('pause');
  t.click('hu');
  await tick();
  assert.equal(t.game.roundNo, 4);
  assert.deepEqual([...t.game.scores], [9, -3, -3, -3]);
});

test('原角色已删除时默认选内置程序，避免误用名册里的外部模型', async () => {
  const { $ } = await table({ seat: 'bot:missing' });
  const menu = $('#ovCard').innerHTML.match(/<select data-seat="1">([\s\S]*?)<\/select>/)[1];
  const options = [...menu.matchAll(/<option value="([^"]+)"([^>]*)>/g)];
  const selected = options.find(m => m[2].includes('selected')) || options[0];
  assert.equal(selected[1], 'bot');
});

test('对手切换 API 平台时不会带入旧平台的密钥', async () => {
  const { $, click, modal } = await table();
  await modal('roster');
  $('#eCli').value = 'codex';
  click('add');
  const key = $('#eKey');
  key.dataset.platform = $('#ovCard').innerHTML.match(/id="eKey"[^>]*data-platform="([^"]+)"/)?.[1];
  const changePlatform = value => {
    const target = Object.assign($('#ePlat'), { id: 'ePlat', value, matches: () => false });
    $('#ov').change({ target });
  };
  key.value = 'fake-for-test';
  $('#eBase').value = 'https://example.invalid/v1';
  changePlatform('qwen');
  assert.equal(key.value, '');
  key.value = 'another-fake-key';
  changePlatform('deepseek');
  assert.equal(key.value, 'fake-for-test');
  assert.equal($('#eBase').value, 'https://example.invalid/v1');
});

test('配置读取失败仍可临时开局，不能用临时设置覆盖原名册', async () => {
  let writes = 0;
  const t = await table({ tiles: winningHand, readError: '配置读取失败', save: () => { writes++; } });
  assert.match(t.$('#ovCard').innerHTML, /配置读取失败/);
  await t.start();
  assert.equal(t.game.over, false);
  assert.equal(writes, 0);
});

test('代理保存失败时提示用户，之后的自动保存不夹带失败的改动', async () => {
  const writes = [];
  const t = await table({ save: cfg => {
    writes.push(cfg);
    return writes.length === 1 ? { ok: false, error: '写入失败' } : { ok: true };
  } });
  await t.modal('roster');
  t.$('#proxyIn').value = 'http://localhost:1234';
  await t.click('saveProxy');
  assert.match(t.$('#proxyNote').textContent, /未保存.*写入失败/);
  t.$('#btnSfx').click();
  await tick();
  assert.equal(writes.length, 2);
  assert.equal(writes[0].proxy, 'http://localhost:1234');
  assert.equal(writes[1].proxy, undefined);
});
