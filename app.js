import { days, spots, references } from './data.js';
import { frames } from './photo-catalog.js';
import { photoSizes } from './photo-sizes.js';
import { createRouteExplorer } from './route-map.js';
import { DAY_ROUTES } from './route-plans.js';

const KEY = 'zhuhai-macau-journal-v1';
const TRIP = 'zhuhai-macau-2026';
const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[character]);
const dayById = new Map(days.map(day => [day.id, day]));
const spotById = new Map(spots.map(spot => [spot.id, spot]));
const frameById = new Map(frames.map(frame => [frame.id, frame]));
const framesBySpot = new Map();
for (const frame of frames) {
  if (!framesBySpot.has(frame.spotId)) framesBySpot.set(frame.spotId, []);
  framesBySpot.get(frame.spotId).push(frame);
}
const orderedIds = DAY_ROUTES.flatMap(day => day.stops);
const photoSpots = orderedIds.map(id => spotById.get(id)).filter(spot => spot && framesBySpot.has(spot.id));
const selectedFrames = new Map();
let state = Object.create(null);
let filter = { day:'all', status:'all', query:'', must:false };
let activeSpot = null;
let activeFrame = null;
let toastTimer;
let storageWarning = false;

function normalizedRecords(records) {
  if (!records || typeof records !== 'object' || Array.isArray(records)) throw new Error('备份记录格式不正确');
  const result = Object.create(null);
  for (const [id, record] of Object.entries(records)) {
    if (!spotById.has(id)) continue;
    if (!record || typeof record !== 'object' || typeof record.done !== 'boolean' || typeof record.note !== 'string' || record.note.length > 10000) throw new Error('备份中包含无效记录或过长备注');
    result[id] = { done:record.done, note:record.note };
  }
  return result;
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4200);
}
try {
  const stored = localStorage.getItem(KEY);
  if (stored) state = normalizedRecords(JSON.parse(stored));
} catch { toast('原记录未能读取，请及时导出新记录备份。'); }
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch {
    if (!storageWarning) { toast('浏览器无法保存记录，请在关闭前导出手帐。'); storageWarning = true; }
    return false;
  }
}
function recordFor(id) { return state[id] || { done:false, note:'' }; }
function selectedFor(spotId) { return frameById.get(selectedFrames.get(spotId)) || framesBySpot.get(spotId)?.[0]; }
function imageDimensions(frame) { const [width,height] = photoSizes[frame.file]; return `width="${width}" height="${height}"`; }
function link(url, text, classes = '') { return `<a class="${classes}" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`; }
function cameraNavigation(frame, provider = 'amap') {
  const spot = spotById.get(frame.spotId);
  if (provider === 'google') return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(frame.camera.lat + ',' + frame.camera.lng)}`;
  return 'https://uri.amap.com/search?keyword=' + encodeURIComponent(frame.camera.label + ' ' + spot.query) + '&city=' + encodeURIComponent(spot.day === 'd3' ? '澳门' : '珠海') + '&view=map&src=travel-journal';
}
function updateProgress() {
  const count = photoSpots.filter(spot => recordFor(spot.id).done).length;
  $('#header-count').textContent = count;
  $('#progress-count').textContent = count;
  $('#progress-circle').style.setProperty('--progress', (count / photoSpots.length * 100) + '%');
  $('#progress-circle').setAttribute('aria-label', `已打卡 ${count} 个地点，共 ${photoSpots.length} 个摄影地点`);
  $('#progress-label').textContent = count ? `已到 ${count} / ${photoSpots.length} 个摄影地点 · 不必全部赶完` : '先挑喜欢的构图，再出发';
}
function renderTabs() {
  $('#day-tabs').innerHTML = `<button data-day="all" aria-pressed="${filter.day === 'all'}">全部片区</button>` + days.map(day => `<button data-day="${day.id}" aria-pressed="${filter.day === day.id}"><small>${day.date}</small>${day.label}</button>`).join('');
  $('#gallery-day').value = filter.day;
}
function matchingFrames(spot) {
  const query = filter.query.trim().toLocaleLowerCase();
  const variants = framesBySpot.get(spot.id) || [];
  if (!query) return variants;
  const spotText = [spot.name,spot.area,spot.address,spot.type,dayById.get(spot.day).label].join(' ').toLocaleLowerCase();
  return variants.filter(frame => (spotText + ' ' + [frame.title,frame.author,frame.lens,frame.shootingPosition,frame.time,frame.notes].join(' ').toLocaleLowerCase()).includes(query));
}
function filteredSpots() {
  return photoSpots.filter(spot => (filter.day === 'all' || spot.day === filter.day)
    && (filter.status === 'all' || recordFor(spot.id).done === (filter.status === 'done'))
    && (!filter.must || spot.must) && matchingFrames(spot).length);
}
function renderCards() {
  const visible = filteredSpots();
  const frameCount = visible.reduce((sum, spot) => sum + matchingFrames(spot).length, 0);
  $('#result-count').textContent = `${visible.length} 个地点 · ${frameCount} 张构图`;
  $('#empty').hidden = visible.length !== 0;
  const day = dayById.get(filter.day);
  $('#day-note').innerHTML = day
    ? `<span aria-hidden="true">↗</span><div><b>${day.date} · ${escape(day.title)}</b><p>${escape(day.note)}</p><p class="route">地理顺序：${escape(day.route)} · ${escape(day.sleep)}</p></div>`
    : '<span aria-hidden="true">◎</span><div><b>找的是摄影者站位，不是泛泛的景点照片。</b><p>同一地点可以有不同角度，地图分别标点；夜景、雨后、店内与连廊有不同条件，点开照片看清楚再决定。</p></div>';
  $('#cards').innerHTML = visible.map(spot => {
    const variants = matchingFrames(spot);
    const selected = selectedFor(spot.id);
    const frame = variants.includes(selected) ? selected : variants[0];
    const done = recordFor(spot.id).done;
    const date = dayById.get(spot.day).date;
    return `<article class="card" data-spot="${spot.id}"><div class="card-image"><button class="photo-button" data-photo="${frame.id}" aria-label="查看${escape(frame.title)}完整参考图与机位"><img src="./${frame.file}" alt="${escape(frame.title)}，${escape(frame.author)}摄影参考" ${imageDimensions(frame)} loading="lazy" decoding="async"></button><span class="card-tag">${frame.view === 'public-terrace' ? '步行可达平台' : '地面机位'} · ${variants.length} 张参考</span><button class="check-button" data-check="${spot.id}" aria-label="${done ? '取消' : '标记'}${escape(spot.name)}打卡" aria-pressed="${done}">${done ? '✓' : '＋'}</button></div><div class="frame-thumbnails" role="group" aria-label="${escape(spot.name)}不同摄影角度">${variants.map(photo => `<button data-choose-frame="${photo.id}" aria-label="切换至${escape(photo.title)}" aria-pressed="${photo.id === frame.id}"><img src="./${photo.file}" alt="" loading="lazy"></button>`).join('')}</div><div class="card-body"><div class="card-kicker"><span>${date} / ${escape(spot.area)}</span><span>${spot.must ? '✦ 经典必拍' : '顺路加拍'}</span></div><button class="card-title" data-photo="${frame.id}">${escape(frame.title)}</button><p class="card-location">⌖ ${escape(frame.camera.label)}</p><p class="card-lens">◎ ${escape(frame.lens)}</p><div class="photo-credit">${link(frame.sourceUrl, escape(frame.author) + ' · 原作 ↗')}</div><div class="card-footer"><button class="map-frame-button" data-map-frame="${frame.id}">地图看站位 ↗</button><button class="details-button" data-photo="${frame.id}">构图与条件 →</button></div></div></article>`;
  }).join('');
}
function updateDetailCheck() {
  if (!activeSpot) return;
  const button = $('#detail-content [data-check]');
  if (!button) return;
  const done = recordFor(activeSpot).done;
  button.setAttribute('aria-pressed', String(done));
  button.textContent = done ? '✓ 这个地点，我来过（点击可取消）' : '＋ 记下这个地点：我来过';
}
function toggleCheck(id) {
  state[id] = { ...recordFor(id), done:!recordFor(id).done };
  const saved = persist();
  updateProgress(); renderCards(); updateDetailCheck();
  if ($('#records-dialog').open) renderRecords();
  if (saved) toast(state[id].done ? '又把一个地点，变成了我们来过 ✓' : '已取消此地点打卡');
}
function showDetail(spotId, requestedFrameId) {
  const spot = spotById.get(spotId);
  if (!spot) return;
  const frame = frameById.get(requestedFrameId) || selectedFor(spotId);
  activeSpot = spotId;
  activeFrame = frame?.id || null;
  if (frame) selectedFrames.set(spotId, frame.id);
  const variants = framesBySpot.get(spotId) || [];
  const index = frame ? variants.indexOf(frame) : -1;
  $('#detail-content').innerHTML = `<div class="detail-layout">${frame ? `<div class="detail-visual">${link('./' + frame.file, `<img src="./${frame.file}" alt="${escape(frame.title)}完整摄影构图" ${imageDimensions(frame)}>`)}<div class="photo-pager"><button data-frame-step="-1" ${variants.length < 2 ? 'disabled' : ''} aria-label="上一张摄影参考">←</button><span>${index + 1} / ${variants.length} · 保留完整构图</span><button data-frame-step="1" ${variants.length < 2 ? 'disabled' : ''} aria-label="下一张摄影参考">→</button></div><div class="detail-caption">${escape(frame.author)} · ${link(frame.sourceUrl, escape(frame.sourceName) + ' / 原作 ↗')}<br>${escape(frame.rights || '图片版权归原摄影者；参考原作构图，保留原有水印与来源。')}</div></div>` : ''}<div class="detail-text"><p class="eyebrow">${escape(spot.area)} · ${dayById.get(spot.day).date}</p><h2 id="detail-title">${escape(frame?.title || spot.name)}</h2>${frame ? `<div class="detail-tags"><span>${frame.view === 'public-terrace' ? '可步行到达的平台 / 楼层' : '地面摄影机位'}</span><span>${escape(spot.name)}</span></div><section class="detail-section"><h3>⌖ 摄影者站在哪里</h3><p>${escape(frame.shootingPosition)}</p><p class="position-precision">定位精度：${escape(frame.camera.precision)}</p><p class="position-precision">依据：${escape(frame.camera.basis)}</p><button class="primary detail-map" data-map-frame="${frame.id}">在地图上看这一张的站位 ↗</button><div class="map-links">${link(cameraNavigation(frame), '高德搜机位区域 ↗')}${link(cameraNavigation(frame, 'google'), 'Google 看机位约位 ↗')}</div></section><section class="detail-section"><h3>◎ 构图 / 镜头</h3><p>${escape(frame.lens)}</p></section><section class="detail-section"><h3>◷ 光线与时间</h3><p>${escape(frame.time)}</p></section><section class="detail-section"><h3>拍摄条件，先看清楚</h3><p>${escape(frame.notes)}</p></section>` : `<section class="detail-section"><h3>行程补给点</h3><p>${escape(spot.address)}</p><p>${escape(spot.tip)}</p></section>`}<label class="note-label" for="spot-note">这个地点，留一句自己的小事</label><textarea id="spot-note" class="notes" maxlength="10000" placeholder="记想拍的构图、相机镜头，或今天发生的小事…">${escape(recordFor(spotId).note)}</textarea><span class="note-help" id="save-state">输入即保存在此浏览器；同地点不同构图共用一份备注</span><button class="primary detail-check" data-check="${spotId}" aria-pressed="false"></button></div></div>`;
  updateDetailCheck();
  if ($('#records-dialog').open) $('#records-dialog').close();
  if (!$('#detail-dialog').open) $('#detail-dialog').showModal();
  $('#detail-dialog').scrollTop = 0;
  $('#spot-note').addEventListener('input', event => {
    state[spotId] = { ...recordFor(spotId), note:event.target.value };
    $('#save-state').textContent = persist() ? '✓ 已自动保存；记得导出备份' : '未能保存，请关闭前导出备份';
  });
}
function renderRecords() {
  const recorded = spots.filter(spot => recordFor(spot.id).done || recordFor(spot.id).note.trim());
  $('#records-list').innerHTML = recorded.length ? recorded.map(spot => `<article class="journal-row"><small>${dayById.get(spot.day).date} · ${recordFor(spot.id).done ? '✓ 已打卡' : '○ 待打卡'}</small><button data-detail="${spot.id}">${escape(spot.name)} ↗</button>${recordFor(spot.id).note ? `<p>${escape(recordFor(spot.id).note)}</p>` : '<p>来过这里，就是值得留下的一页。</p>'}</article>`).join('') : '<p class="journal-empty">挑一张喜欢的构图，写下第一句期待。<br>打卡和备注会出现在这里。</p>';
}
function renderSources() {
  $('#source-list').innerHTML = '<h3>摄影参考与相机站位</h3>' + frames.map(frame => `<article class="credit"><b>${escape(frame.title)}</b><p>${escape(frame.author)} · ${escape(frame.sourceName)}</p>${link(frame.sourceUrl, '摄影原作与取景说明 ↗')}<p>⌖ ${escape(frame.camera.label)}<br>${escape(frame.camera.precision)}<br>${escape(frame.camera.basis)}</p></article>`).join('') + '<h3>行程背景资料</h3>' + references.map(([name,url]) => `<div class="credit">${link(url,escape(name) + ' ↗')}</div>`).join('');
}
function syncFilters(updateMap = true) {
  $('#search').value = filter.query;
  $('#must-only').checked = filter.must;
  document.querySelectorAll('[data-status]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.status === filter.status)));
  renderTabs(); renderCards();
  if (updateMap) explorer.setDay(filter.day);
}
function setDay(id, updateMap = true) {
  filter = { ...filter, day:id, query:'', status:'all', must:false };
  syncFilters(updateMap);
}
function focusOnMap(frameId) {
  const frame = frameById.get(frameId);
  if (!frame) return;
  if ($('#detail-dialog').open) $('#detail-dialog').close();
  setDay(spotById.get(frame.spotId).day);
  explorer.focusFrame(frameId);
  $('#route-explorer').scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

$('#frame-total').textContent = frames.length;
$('#photo-spot-total').textContent = photoSpots.length;
$('#gallery-day').innerHTML = '<option value="all">全部行程</option>' + days.map(day => `<option value="${day.id}">${day.date} ${day.label}</option>`).join('');
$('#timeline').innerHTML = days.map(day => `<button data-day="${day.id}" aria-label="查看${day.date}${day.label}路线"><span class="date">${day.date}</span><b>${day.label}</b><small>${escape(day.city)}</small></button>`).join('');
const hero = frames.find(frame => frame.id === 'zhuhai-opera-redbuilding');
if (hero) {
  $('#hero-main').src = './' + hero.file;
  [$('#hero-main').width, $('#hero-main').height] = photoSizes[hero.file];
  $('#hero-main').alt = hero.title + '，摄影者站在岸上的地面长焦作品';
  $('#hero-caption').textContent = '岸上长焦，不是无人机。';
  $('#hero-source').href = hero.sourceUrl;
  $('#hero-source').textContent = '原作 / ' + hero.author + ' ↗';
}
const explorer = createRouteExplorer({mapElement:$('#route-map'), itineraryElement:$('#route-plan'), frames, onFrameSelect:id => { const frame = frameById.get(id); if (frame) showDetail(frame.spotId, id); }});
$('#route-map').addEventListener('route-day-change', event => setDay(event.detail.dayId, false));
renderTabs(); renderCards(); updateProgress(); renderSources();
$('#day-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-day]');
  if (!button) return;
  setDay(button.dataset.day);
  $(`#day-tabs [data-day="${filter.day}"]`).focus({preventScroll:true});
});
$('#gallery-day').addEventListener('change', event => setDay(event.target.value));
$('#timeline').addEventListener('click', event => {
  const button = event.target.closest('[data-day]');
  if (!button) return;
  setDay(button.dataset.day);
  $('#route-explorer').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
});
$('#search').addEventListener('input', event => { filter.query = event.target.value; renderCards(); });
$('#must-only').addEventListener('change', event => { filter.must = event.target.checked; renderCards(); });
$('.status-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-status]');
  if (button) { filter.status = button.dataset.status; syncFilters(false); }
});
$('#clear-filters').addEventListener('click', () => { filter = {day:'all',status:'all',query:'',must:false}; syncFilters(); });
document.addEventListener('click', event => {
  const check = event.target.closest('[data-check]');
  if (check) { toggleCheck(check.dataset.check); return; }
  const choose = event.target.closest('[data-choose-frame]');
  if (choose) {
    const frame = frameById.get(choose.dataset.chooseFrame);
    selectedFrames.set(frame.spotId, frame.id);
    renderCards();
    $(`#cards [data-choose-frame="${frame.id}"]`)?.focus({preventScroll:true});
    return;
  }
  const photo = event.target.closest('[data-photo]');
  if (photo) { const frame = frameById.get(photo.dataset.photo); showDetail(frame.spotId, frame.id); return; }
  const map = event.target.closest('[data-map-frame]');
  if (map) { focusOnMap(map.dataset.mapFrame); return; }
  const step = event.target.closest('[data-frame-step]');
  if (step && activeSpot && activeFrame) {
    const variants = framesBySpot.get(activeSpot);
    const index = variants.findIndex(frame => frame.id === activeFrame);
    showDetail(activeSpot, variants[(index + Number(step.dataset.frameStep) + variants.length) % variants.length].id);
    return;
  }
  const detail = event.target.closest('[data-detail]');
  if (detail) { showDetail(detail.dataset.detail); return; }
  const close = event.target.closest('[data-close]');
  if (close) document.getElementById(close.dataset.close).close();
});
for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});
$('#detail-dialog').addEventListener('close', () => { activeSpot = null; activeFrame = null; });
$('#records-open').addEventListener('click', () => { renderRecords(); $('#records-dialog').showModal(); });
$('#sources-open').addEventListener('click', () => $('#sources-dialog').showModal());
$('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1,trip:TRIP,exportedAt:new Date().toISOString(),records:state},null,2)],{type:'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = '珠澳旅行手帐-' + new Date().toISOString().slice(0,10) + '.json';
  anchor.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
  toast('手帐备份已生成，请保存下载文件');
});
$('#import').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error('备份文件过大，请选择本站导出的 JSON 文件');
    const backup = JSON.parse(await file.text());
    if (!backup || backup.version !== 1 || backup.trip !== TRIP) throw new Error('这不是本站的旅行手帐备份');
    const incoming = normalizedRecords(backup.records);
    const keys = Object.keys(incoming);
    if (!keys.length) throw new Error('备份中没有可导入的记录');
    const conflicts = keys.some(id => state[id] && (state[id].done !== incoming[id].done || state[id].note !== incoming[id].note));
    if (conflicts && !confirm('备份中的同名地点将覆盖当前打卡和备注，其他地点保留。是否继续？')) return;
    state = Object.assign(Object.create(null),state,incoming);
    const saved = persist();
    updateProgress(); renderCards(); renderRecords();
    if (saved) toast(`已导入 ${keys.length} 个地点的记录`);
  } catch (error) { toast(error instanceof SyntaxError ? '文件不是有效 JSON，原手帐未改动' : error.message); }
  finally { event.target.value = ''; }
});
window.addEventListener('storage', event => {
  if (event.key !== KEY && event.key !== null) return;
  try {
    state = event.newValue ? normalizedRecords(JSON.parse(event.newValue)) : Object.create(null);
    updateProgress(); renderCards();
    if ($('#records-dialog').open) renderRecords();
    if (activeSpot) {
      if (document.activeElement !== $('#spot-note')) $('#spot-note').value = recordFor(activeSpot).note;
      updateDetailCheck();
    }
  } catch { toast('另一个标签页记录格式异常，当前手帐保持不变'); }
});
