import { createServer } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sqlite from 'node:sqlite';
import { cleanJPEG, MAX_BYTES, JPEG_PREFIX } from './public/photo.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const DAY = 86_400_000;
export const LIFETIME = 30 * DAY;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const ID_LENGTH = 12;
const MAX_TEXT_BYTES = 16_384;
const MAX_BASE64 = Math.ceil(MAX_BYTES / 3) * 4;
const MAX_BODY = 3600 * 1024; // Bytes per request, independent of album size.

const assets = new Map([
  ['index.html', 'text/html; charset=utf-8'],
  ['cinema.js', 'text/javascript; charset=utf-8'],
  ['hand-worker.js', 'text/javascript; charset=utf-8'],
  ['cinema.css', 'text/css; charset=utf-8'],
  ['maker.css', 'text/css; charset=utf-8'],
  ['valley.webp', 'image/webp'],
  ...['score','ice','winter','fx','fire'].map(name=>[name+'.mp3','audio/mpeg']),
  ['maker.mjs', 'text/javascript; charset=utf-8'],
  ['photo.mjs', 'text/javascript; charset=utf-8'],
  ['mediapipe/vision_bundle.mjs', 'text/javascript; charset=utf-8'],
  ['mediapipe/hand_landmarker.task', 'application/octet-stream'],
  ['mediapipe/LICENSE.txt', 'text/plain; charset=utf-8']
]);
for (const variant of ['vision_wasm_internal','vision_wasm_nosimd_internal']) {
  assets.set('mediapipe/wasm/' + variant + '.js', 'text/javascript; charset=utf-8');
  assets.set('mediapipe/wasm/' + variant + '.wasm', 'application/wasm');
}

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function reject(status, message) { throw new RequestError(status, message); }

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    reject(415, '请使用 JSON 格式提交');
  if (req.headers['sec-fetch-site'] === 'cross-site') reject(403, '不接受跨站提交');
  // Drain oversized uploads without retaining them. Ending the socket during
  // an active upload can mask HTTP 413 with EPIPE on the client.
  const chunks = [];
  let size = 0;
  let tooLarge = Number(req.headers['content-length']) > MAX_BODY;
  for await (const chunk of req) {
    if (tooLarge) continue;
    size += chunk.length;
    if (size > MAX_BODY) {
      chunks.length = 0;
      tooLarge = true;
    } else chunks.push(chunk);
  }
  if (tooLarge) reject(413, '提交内容过大');
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal:true }).decode(Buffer.concat(chunks)));
  } catch {
    reject(400, '提交数据无效');
  }
}

function field(input, label, limit) {
  if (typeof input !== 'string') reject(400, label + '必须是文字');
  const value = input.normalize('NFC').trim();
  if (limit && Array.from(value).length > limit) reject(400, label + '最多 ' + limit + ' 字');
  return value;
}
function photoBytes(url) {
  if (typeof url !== 'string' || !url.startsWith(JPEG_PREFIX)) reject(400, '仅接收 JPEG 照片');
  const encoded = url.slice(JPEG_PREFIX.length);
  if (encoded.length > MAX_BASE64) reject(413, '每张照片最多 300 KB');
  const raw = Buffer.from(encoded, 'base64');
  if (raw.toString('base64') !== encoded) reject(400, '照片编码无效');
  let clean;
  try { clean = cleanJPEG(raw); }
  catch { reject(400, '照片格式或尺寸无效'); }
  return Buffer.from(clean);
}
function checkPhoto(url) {
  return JPEG_PREFIX + photoBytes(url).toString('base64');
}
function validate(input, acceptPhotos) {
  if (input?.agreed !== true) reject(403, '请先同意内容公约');
  const { name, message = '', signature = '', photos = [] } = input;
  if (!Array.isArray(photos)) reject(400, '照片必须是数组');
  if (photos.length && !acceptPhotos) reject(409, '照片不会发给 TA');
  const text = {
    name: field(name, '对方名字', 12),
    message: field(message, '祝福语', 40),
    signature: field(signature, '落款')
  };
  if (!text.name) reject(400, '请填写对方名字');
  if (Buffer.byteLength(JSON.stringify(text)) > MAX_TEXT_BYTES) reject(413, '文字内容过长');
  return { ...text, photos: photos.map(checkPhoto) };
}
function randomId() {
  let id;
  do {
    id = Array.from({length: ID_LENGTH}, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  } while (!/[a-z]/.test(id) || !/[A-Z]/.test(id) || !/[0-9]/.test(id));
  return id;
}

function archiveStore(file, now) {
  const Database = sqlite.Database ?? sqlite.DatabaseSync;
  const db = new Database(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS trees (
      id TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL,
      content TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS expiry ON trees(expires);
  `);
  // An upload ticket is private to the sender. The public tree ID is allocated
  // only after every numbered part has been received and validated.
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS uploads (
      ticket TEXT PRIMARY KEY, expected INTEGER NOT NULL, received INTEGER NOT NULL,
      deadline INTEGER NOT NULL, metadata TEXT NOT NULL,
      tree_id TEXT UNIQUE REFERENCES trees(id) ON DELETE CASCADE
    ) STRICT;
    CREATE INDEX IF NOT EXISTS upload_expiry ON uploads(deadline);
    CREATE TABLE IF NOT EXISTS album_images (
      ticket TEXT NOT NULL REFERENCES uploads(ticket) ON DELETE CASCADE,
      position INTEGER NOT NULL, image BLOB NOT NULL, preview BLOB NOT NULL,
      PRIMARY KEY(ticket,position)
    ) STRICT, WITHOUT ROWID;
  `);
  const openUpload = db.prepare('INSERT INTO uploads VALUES (?, ?, 0, ?, ?, NULL)');
  const findUpload = db.prepare('SELECT * FROM uploads WHERE ticket = ? AND deadline > ?');
  const saveImage = db.prepare('INSERT INTO album_images VALUES (?, ?, ?, ?)');
  const advance = db.prepare('UPDATE uploads SET received = ?, deadline = ? WHERE ticket = ?');
  const publish = db.prepare('UPDATE uploads SET tree_id = ?, deadline = ?, metadata = ? WHERE ticket = ?');
  const purgeDrafts = db.prepare('DELETE FROM uploads WHERE tree_id IS NULL AND deadline <= ?');
  const byIndex = db.prepare('SELECT image, preview FROM album_images WHERE ticket = ? AND position = ?');
  const photoQuery = column => db.prepare(`
    SELECT p.${column} AS bytes FROM uploads u
    JOIN album_images p ON p.ticket = u.ticket
    WHERE u.tree_id = ? AND u.deadline > ? AND p.position = ?
  `);
  const photoQueries = {full:photoQuery('image'), thumb:photoQuery('preview')};

  function session(ticket) {
    const row = typeof ticket === 'string' && findUpload.get(ticket, now());
    if (!row) reject(404,'上传已过期，请重新提交');
    return row;
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function begin(input) {
    if (input?.agreed !== true) reject(403, '请先同意内容公约');
    if (!Number.isSafeInteger(input.count) || input.count < 1) reject(400, '请先选择照片');
    const gift = validate({...input,photos:[]},true);
    const ticket = randomUUID();
    openUpload.run(ticket,input.count,now()+DAY,JSON.stringify(gift));
    schedule();
    return {ticket,received:0};
  }
  function append({ticket, offset, items}) {
    if (!Number.isSafeInteger(offset) || offset<0 || !Array.isArray(items) || !items.length)
      reject(400,'照片批次无效');
    return transaction(()=>{
      const row = session(ticket);
      if (row.tree_id) reject(409,'相册已经完成');
      const end = offset + items.length;
      if (offset>row.received || end>row.expected || (offset<row.received && end>row.received))
        reject(409,'照片批次顺序不正确');
      for (let i=0; i<items.length; i++) {
        const image = photoBytes(items[i]?.image);
        const preview = photoBytes(items[i]?.preview);
        if (offset<row.received) {
          const saved = byIndex.get(ticket,offset+i);
          if (!saved || !image.equals(saved.image) || !preview.equals(saved.preview))
            reject(409,'重试时照片内容发生变化');
        } else saveImage.run(ticket,offset+i,image,preview);
      }
      const received = Math.max(row.received,end);
      advance.run(received,now()+DAY,ticket);
      return {received};
    });
  }
  function finish(ticket) {
    const result = transaction(()=>{
      const row = session(ticket);
      if (row.tree_id) return {id:row.tree_id,expiresAt:row.deadline,photoCount:row.received};
      if (row.received!==row.expected) reject(409,'照片尚未全部上传');
      const metadata = {...JSON.parse(row.metadata),layout:'indexed',photoCount:row.received};
      const created = now(), expiresAt = created + LIFETIME;
      for (let i=0; i<8; i++) {
        const id = randomId();
        if (put.run(id,created,expiresAt,JSON.stringify(metadata)).changes) {
          publish.run(id,expiresAt,'{}',ticket);
          return {id,expiresAt,photoCount:row.received};
        }
      }
      reject(503,'生成编号失败，请重试');
    });
    schedule();
    return result;
  }
  function photo(id,index,kind) {
    const row = Number.isSafeInteger(index) && photoQueries[kind].get(id,now(),index);
    if (!row) reject(404,'照片不存在或已过期');
    return row.bytes;
  }
  const put = db.prepare('INSERT INTO trees VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING');
  const get = db.prepare('SELECT content, expires FROM trees WHERE id = ? AND expires > ?');
  const purge = db.prepare('DELETE FROM trees WHERE expires <= ?');
  const first = db.prepare('SELECT MIN(due) AS due FROM (SELECT MIN(expires) AS due FROM trees UNION ALL SELECT MIN(deadline) AS due FROM uploads)');
  let timer;
  function schedule() {
    clearTimeout(timer);
    const { due } = first.get();
    // A 30-day timeout exceeds the Node timer range. Recheck at least daily.
    const delay = due == null ? DAY : Math.max(1, Math.min(DAY, due - now()));
    timer = setTimeout(sweep, delay).unref();
  }
  function sweep() {
    try {
      purgeDrafts.run(now());
      purge.run(now());
      schedule();
    } catch (error) {
      console.error('Archive cleanup failed:', error.code);
      timer = setTimeout(sweep, 60_000).unref();
    }
  }
  sweep();
  return {
    begin, append, finish, photo,
    add(gift) {
      const created = now(), expiresAt = created + LIFETIME;
      const content = JSON.stringify(gift);
      for (let attempt = 0; attempt < 8; attempt++) {
        const id = randomId();
        if (put.run(id, created, expiresAt, content).changes) {
          schedule();
          return {id, expiresAt, photoCount:gift.photos.length};
        }
      }
      reject(503, '生成编号失败，请重试');
    },
    find(id) {
      const row = get.get(id, now());
      if (!row) reject(404, '这棵树不存在或已过期');
      return { ...JSON.parse(row.content), expiresAt:row.expires };
    },
    close() { clearTimeout(timer); db.close(); }
  };
}

export function photoSetting(value = '1') {
  if (['1','true','on'].includes(value.toLowerCase())) return true;
  if (['0','false','off'].includes(value.toLowerCase())) return false;
  throw new Error('ACCEPT_PHOTOS must be 1 or 0');
}

export async function createTreeServer({
  file = join(ROOT, 'data', 'noel.sqlite'),
  acceptPhotos = true, now = Date.now
} = {}) {
  if (file !== ':memory:') await mkdir(dirname(file), {recursive:true, mode:0o700});
  const store = archiveStore(file, now);
  const server = createServer({requestTimeout:30_000, headersTimeout:10_000}, async (req, res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(self), microphone=(), geolocation=()');
    try {
      const route = req.url.split('?')[0];
      if (req.method === 'POST' && ['/api/uploads','/api/uploads/batch','/api/uploads/finish'].includes(route)) {
        const body = await readBody(req);
        if (!acceptPhotos) reject(409,'照片接收已关闭');
        if (!body || typeof body !== 'object') reject(400,'上传数据无效');
        if (route === '/api/uploads') return send(res,201,store.begin(body));
        if (route === '/api/uploads/batch') return send(res,200,store.append(body));
        return send(res,201,store.finish(body.ticket));
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const photo = /^\/api\/trees\/([a-zA-Z0-9]{12})\/photos\/(0|[1-9]\d*)\/(full|thumb)$/.exec(route);
        if (photo) {
          const data = store.photo(photo[1],Number(photo[2]),photo[3]);
          res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':data.length,'Cache-Control':'no-store'});
          return res.end(req.method==='HEAD'?undefined:data);
        }
      }
      if (req.method === 'POST' && route === '/api/trees') {
        const gift = validate(await readBody(req), acceptPhotos);
        return send(res, 201, store.add(gift));
      }
      if (req.method === 'GET') {
        if (route === '/api/config') return send(res, 200, {acceptPhotos});
        const match = /^\/api\/trees\/([a-zA-Z0-9]{12})$/.exec(route);
        if (match) return send(res, 200, store.find(match[1]));
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const name = route === '/' ? 'index.html' : route.slice(1);
        if (route.startsWith('/') && assets.has(name)) {
          const data = await readFile(join(PUBLIC, name));
          res.writeHead(200, {
            'Content-Type':assets.get(name), 'Content-Length':data.length,
            'Cache-Control':name.startsWith('mediapipe/') ? 'private, max-age=86400' : 'no-cache'
          });
          return res.end(req.method === 'HEAD' ? undefined : data);
        }
      }
      reject(404, '未找到此资源');
    } catch (error) {
      if (!req.complete) req.resume();
      if (error instanceof RequestError) return send(res, error.status, {error:error.message});
      console.error('Request failed:', error.code || error.name);
      if (!res.destroyed) send(res, 500, {error:'服务暂时不可用，请稍后重试'});
    }
  });
  server.once('close', () => store.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT');
  const acceptPhotos = photoSetting(process.env.ACCEPT_PHOTOS);
  const server = await createTreeServer({acceptPhotos});
  server.listen(port, host, () => {
    const address = host.includes(':') ? '[' + host + ']' : host;
    console.log('Noël  http://' + address + ':' + server.address().port + '/');
    console.log(acceptPhotos ? '照片接收已开启' : '照片接收已关闭');
  });
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close());
}
