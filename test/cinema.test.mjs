import { test } from 'node:test';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createTreeServer } from '../server.mjs';

async function start(t) {
  const server = await createTreeServer({ file: ':memory:' });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return (route, options) => fetch('http://127.0.0.1:' + server.address().port + route, options);
}

test('movie and upload controls coexist on both the editor and the gift page', async t => {
  const get = await start(t);
  const html = await (await get('/')).text();
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const id of ['makeTree', 'album', 'maker', 'toSend', 'photos', 'agree',
    'generate', 'address', 'preview', 'inscription', 'viewer', 'desk', 'film']) {
    assert.ok(ids.includes(id), id);
  }
  assert.match(html, /id="toSend" multiple/);
  assert.match(html, /id="agree" required/);
  assert.match(html, /src="maker.mjs"/);
  assert.match(html, /src="cinema.js"/);
  assert.equal(await (await get('/?tree=Abcdefg12345')).text(), html);
});

test('every required cinema asset is served by the Node host', async t => {
  const get = await start(t);
  const types = {
    'cinema.js':'text/javascript', 'hand-worker.js':'text/javascript',
    'maker.mjs':'text/javascript', 'photo.mjs':'text/javascript',
    'cinema.css':'text/css', 'maker.css':'text/css',
    'valley.webp':'image/webp',
    'score.mp3':'audio/mpeg', 'fx.mp3':'audio/mpeg', 'fire.mp3':'audio/mpeg',
    'ice.mp3':'audio/mpeg', 'winter.mp3':'audio/mpeg'
  };
  for (const [file, type] of Object.entries(types)) {
    const response = await get('/' + file);
    assert.equal(response.status, 200, file);
    assert.equal(response.headers.get('content-type').split(';')[0], type, file);
    assert.ok((await response.arrayBuffer()).byteLength > 0, file);
  }
  assert.equal((await get('/christmas/001.bin')).status, 404);
  assert.equal((await get('/data/noel.sqlite')).status, 404);
});

test('each new greeting gets its own address, even for the same recipient', async t => {
  const request = await start(t);
  async function create(message) {
    const result = await request('/api/trees', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({name:'小雪', message, agreed:true, photos:[]})
    });
    assert.equal(result.status, 201);
    return (await result.json()).id;
  }
  const first = await create('第一份祝福');
  const second = await create('第二份祝福');
  assert.notEqual(first, second);
  for (const [id, expected] of [[second,'第二份祝福'], [first,'第一份祝福']]) {
    const result = await request('/api/trees/' + id);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal((await result.json()).message, expected);
  }
});
