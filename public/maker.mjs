import { JPEG_PREFIX, MAX_BYTES, MAX_EDGE, cleanJPEG } from './photo.mjs';

const $ = id => document.getElementById(id);
const panel = $('maker'), form = $('giftForm'), submit = $('generate');
const name = $('giftName'), wish = $('wish'), consent = $('agree');
const picker = $('toSend'), pick = $('pickGift'), photos = [];
const fallbackWish = $('defaultWish').textContent;
let accepting = null, busy = false, saved = false;
const count = input => Array.from(input.value.normalize('NFC').trim()).length;

function info(text, error=false) {
  $('makerInfo').textContent = text;
  $('makerInfo').dataset.error = error;
  $('makerInfo').hidden = !text;
}
function refresh() {
  $('nameCount').textContent = count(name) + ' / 12';
  $('wishCount').textContent = count(wish) + ' / 40';
  $('photoCount').textContent = '已选 ' + photos.length + ' 张';
  pick.hidden = accepting === false;
  $('pickLabel').textContent = photos.length ? '继续添加' : '选择照片';
  pick.disabled = !accepting || busy;
  $('fields').disabled = busy;
  $('closeMaker').disabled = busy;
  form.setAttribute('aria-busy', String(busy));
  submit.disabled = busy || accepting === null || !consent.checked ||
    !count(name) || count(name)>12 || count(wish)>40;
  submit.textContent = busy ? '正在处理…' : draft ? '继续上传并生成链接' : photos.length ? '上传并生成专属链接' : '生成专属链接';
}

for (const [el,max] of [[name,12],[wish,40]]) {
  function limit(e) {
    if (e.isComposing) return;
    const chars = Array.from(el.value.normalize('NFC'));
    if (chars.length > max) el.value = chars.slice(0,max).join('');
    refresh();
  }
  el.addEventListener('input',limit);
  el.addEventListener('compositionend',limit);
}
consent.addEventListener('change',refresh);
$('readTerms').onclick = () => {
  const terms = $('terms');
  terms.hidden = !terms.hidden;
  $('readTerms').setAttribute('aria-expanded',String(!terms.hidden));
};
// The tray only renders one page. Keep the original File handles, not a decoded
// full-resolution image or base64 string for every selected photo.
const tray = $('photoTray'), progress = $('uploadProgress'), traySize = 10;
let trayPage = 0, renderVersion = 0, draft = null, pauseRequested = false;

function changed() {
  draft = null;
  progress.hidden = true;
  info('');
}
function clearPhotos() {
  photos.length = 0;
  trayPage = 0;
  changed();
  showTray();
}
async function loadPreview(entry, image, version) {
  const url = URL.createObjectURL(entry.file);
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    if (version !== renderVersion) return;
    const scale = Math.min(1,180 / Math.max(source.naturalWidth,source.naturalHeight));
    const surface = document.createElement('canvas');
    surface.width = Math.max(1,Math.round(source.naturalWidth * scale));
    surface.height = Math.max(1,Math.round(source.naturalHeight * scale));
    surface.getContext('2d').drawImage(source,0,0,surface.width,surface.height);
    image.src = surface.toDataURL('image/jpeg',.75);
  } catch {
    image.alt = '无法读取';
  } finally {
    URL.revokeObjectURL(url);
  }
}
function showTray() {
  const version = ++renderVersion;
  tray.replaceChildren();
  const start = trayPage * traySize;
  const end = Math.min(start+traySize,photos.length);
  $('trayNav').hidden = photos.length<=traySize;
  $('trayRange').textContent = (start+1)+' – '+end+' / '+photos.length;
  $('trayPrev').disabled = start===0;
  $('trayNext').disabled = end===photos.length;
  const jobs = [];
  for (let i=start;i<end;i++) {
    const entry = photos[i], button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label','移除第 '+(i+1)+' 张照片 '+entry.file.name);
    const thumb = new Image();
    thumb.alt = '';
    const mark = document.createElement('span');
    mark.className = 'discard';
    mark.textContent = '×';
    const number = document.createElement('small');
    number.textContent = i+1;
    button.append(thumb,mark,number);
    button.onclick = () => {
      if (busy) return;
      photos.splice(i,1);
      trayPage = Math.min(trayPage,Math.max(0,Math.ceil(photos.length/traySize)-1));
      changed(); showTray(); refresh();
    };
    tray.append(button);
    jobs.push([entry,thumb]);
  }
  (async()=>{
    for (const [entry,img] of jobs) {
      if (version!==renderVersion) break;
      await loadPreview(entry,img,version);
    }
  })();
}
$('trayPrev').onclick = () => {trayPage--;showTray()};
$('trayNext').onclick = () => {trayPage++;showTray()};
pick.onclick = () => picker.click();
picker.onchange = () => {
  const selected = Array.from(picker.files);
  picker.value = '';
  if (!accepting || !selected.length || busy) return;
  if (selected.some(f=>!/^image\/(jpeg|png|webp|avif|gif)$/i.test(f.type))) {
    info('请选择 JPEG、PNG、WebP、AVIF 或 GIF 图片。', true);
    return;
  }
  trayPage = Math.floor(photos.length/traySize);
  for (const file of selected) photos.push({file});
  changed(); showTray(); refresh();
};
for (const field of [name,wish,$('signature')]) field.addEventListener('input',changed);
$('pauseUpload').onclick = () => {
  pauseRequested = true;
  $('pauseUpload').disabled = true;
  info('正在暂停，当前请求结束后可以继续。');
};

// Always draw and encode again, even for tiny inputs. Only the re-encoded
// pixels enter the request. Neither the original bytes nor the filename does.
async function encodePhoto(thumb,edge=MAX_EDGE) {
  try { await thumb.decode(); }
  catch { throw new Error('无法读取这张图片，请移除或换一张。'); }
  const surface = document.createElement('canvas');
  const ctx = surface.getContext('2d', {alpha:false});
  const longEdge = Math.max(thumb.naturalWidth,thumb.naturalHeight);
  let scale = Math.min(1,edge / longEdge);
  for (let step=0; step<9; step++,scale*=.78) {
    surface.width = Math.max(1,Math.round(thumb.naturalWidth * scale));
    surface.height = Math.max(1,Math.round(thumb.naturalHeight * scale));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,surface.width,surface.height);
    ctx.drawImage(thumb,0,0,surface.width,surface.height);
    for (const quality of [.90,.80,.69,.57]) {
      const jpeg = await new Promise(resolve=>surface.toBlob(resolve,'image/jpeg',quality));
      if (!jpeg || jpeg.type!=='image/jpeg') throw new Error('当前浏览器不能生成 JPEG 图片。');
      if (jpeg.size > MAX_BYTES) continue;
      const bytes = cleanJPEG(new Uint8Array(await jpeg.arrayBuffer()));
      let binary = '';
      for (let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return JPEG_PREFIX + btoa(binary);
    }
  }
  throw new Error('无法压缩到 300 KB，请换一张照片。');
}

async function request(url,options={}) {
  let response;
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(), 45000);
  let body;
  try {
    response = await fetch(url,{cache:'no-store',signal:controller.signal,...options});
    if (response.headers.get('content-type')?.includes('application/json')) body=await response.json();
  } catch (error) {
    if (error.name==='AbortError') throw new Error('连接超时，请检查网络后重试。');
    throw new Error('无法连接分享服务，请检查网络或使用 Node.js 启动项目。');
  } finally { clearTimeout(timeout); }
  if (!body) throw new Error('分享服务不可用，请使用 node server.mjs 启动。');
  if (!response.ok) {
    const error = new Error(body.error || '请求失败，请稍后重试。');
    error.status = response.status;
    throw error;
  }
  return body;
}

function setMode(on) {
  accepting = on;
  $('noPhotos').hidden = on !== false;
  $('photoTray').hidden = on === false;
  if (on === false) clearPhotos();
  $('photoHint').textContent = on === null ? '正在查询照片接收设置…' :
    on ? '可多选或分次添加，不限总张数。单张压至 300 KB 以内。' :
         '此服务已关闭照片接收，仍可发送文字祝福。';
  refresh();
}
async function config() {
  const result = await request('/api/config');
  if (typeof result.acceptPhotos !== 'boolean') throw new Error('无法确认照片接收设置，请重试。');
  return result.acceptPhotos;
}
let requestId = 0;
async function loadConfig() {
  const id = ++requestId;
  setMode(null);
  info('');
  $('retryConfig').hidden = true;
  try {
    const on = await config();
    if (id===requestId) setMode(on);
  } catch (error) {
    if (id!==requestId) return;
    info(error.message,true);
    $('photoHint').textContent = '未确认接收设置，暂不提交。';
    $('retryConfig').hidden = false;
  }
}
$('retryConfig').onclick = loadConfig;
$('makeTree').onclick = () => {
  window.dispatchEvent(new Event('noel-making'));
  panel.showModal();
  panel.scrollTop = 0;
  if (!saved) loadConfig();
};
$('closeMaker').onclick = () => panel.close();
panel.addEventListener('cancel',e=>{ if(busy) e.preventDefault(); });
panel.addEventListener('close',()=>{ requestId++; });

function post(url,body) {
  return request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
}
async function prepareItem(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    img.src = url;
    const image = await encodePhoto(img);
    const preview = Math.max(img.naturalWidth,img.naturalHeight)<=240 ?
      image : await encodePhoto(img,240);
    return {image,preview};
  } finally {
    URL.revokeObjectURL(url);
  }
}
function albumItems(id,gift) {
  if (gift.layout!=='indexed') return gift.photos.map(thumb=>({thumb}));
  return Array.from({length:gift.photoCount},(_,i)=>{
    const base = '/api/trees/'+id+'/photos/'+i+'/';
    return {thumb:base+'thumb',full:base+'full'};
  });
}
function checkPause() {
  if (pauseRequested) throw new Error('已暂停，保留此页面即可继续上传。');
}
async function upload(gift) {
  // Four pairs fit the request budget even if each JPEG reaches MAX_BYTES.
  const batchSize = 4;
  const count = photos.length;
  progress.max = count;
  progress.value = draft?.received || 0;
  progress.hidden = false;
  if (!draft) {
    draft = await post('/api/uploads',{...gift,count});
  }
  while (draft.received<count) {
    checkPause();
    const offset = draft.received;
    const items = draft.pending ??= [];
    const size = Math.min(batchSize,count-offset);
    while (items.length<size) {
      checkPause();
      const i = offset+items.length;
      info('正在处理第 '+(i+1)+' / '+count+' 张，已上传 '+offset+' 张。');
      try {
        items.push(await prepareItem(photos[i].file));
      } catch (error) {
        trayPage = Math.floor(i/traySize);
        showTray();
        throw new Error('第 '+(i+1)+' 张处理失败。'+error.message);
      }
    }
    checkPause();
    info('正在上传第 '+(offset+1)+' – '+(offset+items.length)+' 张，共 '+count+' 张。');
    const reply = await post('/api/uploads/batch',{ticket:draft.ticket,offset,items});
    if (reply.received!==offset+items.length) throw new Error('上传进度异常，请重新选片。');
    draft.received = progress.value = reply.received;
    draft.pending = null;
  }
  checkPause();
  $('pauseUpload').hidden = true;
  info('全部照片已上传，正在生成链接…');
  return post('/api/uploads/finish',{ticket:draft.ticket});
}

form.onsubmit = async event => {
  event.preventDefault();
  refresh();
  if (submit.disabled || !form.reportValidity()) return;
  busy = true;
  pauseRequested = false;
  $('pauseUpload').hidden = !photos.length;
  $('pauseUpload').disabled = false;
  refresh();
  info('正在确认照片接收设置…');
  try {
    const on = await config();
    if (on!==accepting) {
      consent.checked = false;
      setMode(on);
      info('接收设置刚刚变更，请确认后重新提交。');
      return;
    }
    checkPause();
    const gift = { name:name.value.trim(),message:wish.value.trim(),
      signature:$('signature').value.trim(),agreed:consent.checked };
    const created = photos.length ? await upload(gift) : await post('/api/trees',gift);
    const items = created.photoCount ?
      albumItems(created.id,{layout:'indexed',photoCount:created.photoCount}) : [];
    window.dispatchEvent(new CustomEvent('noel-created',{detail:{...gift,photos:items}}));
    showResult(gift.name,created);
  } catch (error) {
    if (error.status===404) draft=null;
    if (error.status===409) {
      draft=null;
      consent.checked=false;
      try { setMode(await config()); } catch { setMode(null); $('retryConfig').hidden=false; }
    }
    info(error.message,true);
  } finally {
    busy=false;
    $('pauseUpload').hidden=true;
    refresh();
  }
};

const address = $('address');
function showResult(recipient,created) {
  saved = true;
  const link = new URL('/',location.origin);
  link.searchParams.set('tree',created.id);
  address.value = link.href;
  $('preview').href = link.href;
  $('panelHeading').textContent = '你的圣诞树做好了';
  $('toLine').textContent = '送给 ' + recipient;
  const until = new Date(created.expiresAt).toLocaleString('zh-CN',{hour12:false});
  $('sentInfo').textContent = (created.photoCount ? created.photoCount + ' 张照片，' : '文字祝福，') + '有效至 ' + until;
  $('localOnly').hidden = !['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(location.hostname);
  $('copyInfo').textContent = '';
  form.hidden = true;
  $('made').hidden = false;
  clearPhotos();
  form.reset();
  panel.scrollTop = 0;
  $('copyLink').focus();
}
function selectLink() {
  address.focus();
  address.select();
  address.setSelectionRange(0,address.value.length);
}
$('copyLink').onclick = async () => {
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(address.value);
      copied = true;
    }
  } catch { /* The legacy selection path below handles denied clipboard access. */ }
  if (!copied) {
    selectLink();
    try { copied = document.execCommand('copy') === true; }
    catch { copied = false; }
  }
  $('copyInfo').textContent = copied ? '链接已复制，发给 TA 吧' : '请长按上方链接手动复制，电脑可按 Ctrl / ⌘ + C';
  if (!copied) selectLink();
};
$('another').onclick = () => {
  saved = false;
  $('made').hidden = true;
  $('panelHeading').textContent = '制作专属圣诞树';
  form.hidden = false;
  $('terms').hidden = true;
  $('readTerms').setAttribute('aria-expanded','false');
  loadConfig();
  name.focus();
};

async function receive() {
  const id = new URLSearchParams(location.search).get('tree');
  if (id === null) return;
  document.body.classList.add('gift');
  $('inscription').hidden = false;
  $('defaultWish').hidden = true;
  $('forName').textContent = '正在拆开祝福…';
  try {
    if (!/^[a-zA-Z0-9]{12}$/.test(id)) throw new Error('链接格式不正确，请检查链接是否完整。');
    const gift = await request('/api/trees/' + id);
    $('forName').textContent = '致 ' + gift.name;
    $('wishText').textContent = gift.message || fallbackWish;
    if (gift.signature) {
      $('fromText').textContent = '— ' + gift.signature;
      $('fromText').hidden = false;
    }
    window.dispatchEvent(new CustomEvent('noel-received', {detail:albumItems(id,gift)}));

  } catch (error) {
    $('forName').textContent = '未能打开这份祝福';
    $('wishText').textContent = error.message;
    $('retryGift').hidden = false;
  }
}
$('retryGift').onclick=()=>location.reload();
receive();
refresh();
