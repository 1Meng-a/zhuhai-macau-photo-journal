import { days, spots, references } from './data.js';
import { images } from './images.js';

const KEY = 'zhuhai-macau-journal-v1';
const TRIP = 'zhuhai-macau-2026';
const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[character]);
const dayById = new Map(days.map(day => [day.id, day]));
const spotById = new Map(spots.map(spot => [spot.id, spot]));
let state = Object.create(null);
let filter = { day: 'all', status: 'all', query: '', must: false };
let activeSpot = null;
let toastTimer;
let storageWarning = false;

function normalizedRecords(records) {
  if (!records || typeof records !== 'object' || Array.isArray(records)) throw new Error('备份记录格式不正确');
  const result = Object.create(null);
  for (const [id, record] of Object.entries(records)) {
    if (!spotById.has(id)) continue;
    if (!record || typeof record !== 'object' || typeof record.done !== 'boolean' || typeof record.note !== 'string' || record.note.length > 10000) throw new Error('备份中包含无效记录或过长备注');
    result[id] = { done: record.done, note: record.note };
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
} catch {
  toast('原记录未能读取。新记录可暂存在页面中，请及时导出备份。');
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    if (!storageWarning) { toast('浏览器无法保存记录。请在关闭前导出手帐备份。'); storageWarning = true; }
    return false;
  }
}

function recordFor(id) { return state[id] || { done: false, note: '' }; }
function mapUrl(spot, provider = 'amap') {
  const query = `${spot.query} ${spot.address}`;
  return provider === 'google'
    ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
    : 'https://uri.amap.com/search?keyword=' + encodeURIComponent(spot.query) + '&city=' + encodeURIComponent(spot.day === 'd3' ? '澳门' : '珠海') + '&view=map&src=travel-journal';
}
function link(url, text, classes = '') { return `<a class="${classes}" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`; }

function updateProgress() {
  const count = spots.filter(spot => recordFor(spot.id).done).length;
  $('#header-count').textContent = count;
  $('#progress-count').textContent = count;
  $('#progress-circle').style.setProperty('--progress', (count / spots.length * 100) + '%');
  $('#progress-circle').setAttribute('aria-label', `已打卡 ${count} 个，共 ${spots.length} 个机位`);
  $('#progress-label').textContent = count === 0 ? '还没出发，也已经开始期待' : count === spots.length ? '风景收集完成，快乐满载而归！' : `已收集 ${count} / ${spots.length} 个机位 · 慢慢来就好`;
}

function renderTabs() {
  $('#day-tabs').innerHTML = `<button data-day="all" aria-pressed="${filter.day === 'all'}">全部行程</button>` + days.map(day => `<button data-day="${day.id}" aria-pressed="${filter.day === day.id}"><small>${day.date}</small>${day.label}</button>`).join('');
}

function filteredSpots() {
  const query = filter.query.trim().toLocaleLowerCase();
  return spots.filter(spot => (filter.day === 'all' || spot.day === filter.day)
    && (filter.status === 'all' || recordFor(spot.id).done === (filter.status === 'done'))
    && (!filter.must || spot.must)
    && (!query || [spot.name, spot.area, spot.type, spot.address, spot.position, spot.shot, spot.tip, dayById.get(spot.day).label].join(' ').toLocaleLowerCase().includes(query)));
}

function renderCards() {
  const visible = filteredSpots();
  $('#result-count').textContent = `${visible.length} 个机位`;
  $('#empty').hidden = visible.length !== 0;
  const day = dayById.get(filter.day);
  $('#day-note').innerHTML = day
    ? `<span aria-hidden="true">↗</span><div><b>${day.date} · ${escape(day.title)}</b><p>${escape(day.note)}</p><p class="route">建议顺序：${escape(day.route)} · ${escape(day.sleep)}</p></div>`
    : '<span aria-hidden="true">✧</span><div><b>这是一份愿望清单，不是一张赶路任务表。</b><p>「经典必拍」先收好，「顺路加拍」有空再去。点开照片看具体机位与拍法；点击右上角圆圈记录「我来过」。</p></div>';
  $('#cards').innerHTML = visible.map(spot => {
    const image = images[spot.image];
    const done = recordFor(spot.id).done;
    const day = dayById.get(spot.day);
    return `<article class="card" data-spot="${spot.id}"><div class="card-image"><button class="photo-button" data-detail="${spot.id}" aria-label="查看${escape(spot.name)}参考图和机位"><img src="./${image.file}" alt="${escape(spot.name)}实景参考${spot.reference ? '：' + escape(spot.reference) : ''}" loading="lazy" width="1200" height="820"></button><span class="card-tag ${spot.must ? '' : 'optional'}">${spot.must ? '✦ 经典必拍' : '＋ 顺路加拍'}</span><button class="check-button" data-check="${spot.id}" aria-label="${done ? '取消' : '标记'}${escape(spot.name)}打卡" aria-pressed="${done}">${done ? '✓' : '＋'}</button><span class="image-day">${day.date} / ${escape(spot.area)}</span><span class="image-label">${spot.reference ? '场景参考' : '实景参考'} ↗</span></div><div class="card-body"><div class="card-kicker"><span>${escape(spot.en)}</span><span>${escape(spot.type)}</span></div><button class="card-title" data-detail="${spot.id}">${escape(spot.name)}${done ? '<span class="completed-text">✓ 来过</span>' : ''}</button><div class="card-location"><span aria-hidden="true">⌖</span>${escape(spot.area)} · ${escape(spot.duration)}</div><p class="card-description">${escape(spot.position)}</p><div class="card-footer"><span class="time">◷ ${escape(spot.time)}</span>${link(mapUrl(spot), '去这里 ↗')}</div></div></article>`;
  }).join('');
  $('#cards').querySelectorAll('img').forEach(image => image.addEventListener('error', () => { image.classList.add('photo-failed'); image.alt = '图片暂未加载，请点开查看原图来源'; }, { once: true }));
}

function updateDetailCheck() {
  if (!activeSpot) return;
  const button = $('#detail-content [data-check]');
  if (!button) return;
  const done = recordFor(activeSpot).done;
  button.setAttribute('aria-pressed', String(done));
  button.textContent = done ? '✓ 已打卡，快乐收好了（点击可取消）' : '＋ 我来过，记下这一站';
}

function toggleCheck(id) {
  const record = recordFor(id);
  state[id] = { ...record, done: !record.done };
  const saved = persist();
  updateProgress();
  renderCards();
  updateDetailCheck();
  if ($('#records-dialog').open) renderRecords();
  if (saved) toast(state[id].done ? '又收集到一个快乐瞬间 ✓' : '已取消打卡，期待下一次相遇');
}

function showDetail(id) {
  const spot = spotById.get(id);
  if (!spot) return;
  activeSpot = id;
  const image = images[spot.image];
  const day = dayById.get(spot.day);
  $('#detail-content').innerHTML = `<div class="detail-layout"><div class="detail-visual">${link('./' + image.file, `<img src="./${image.file}" alt="${escape(spot.name)}参考图">`)}<div class="detail-caption">${spot.reference ? `<b>${escape(spot.reference)}</b><br>` : ''}点击图片看完整图。<br>摄影 / 来源：${escape(image.author)}<br>${image.licenseUrl ? link(image.licenseUrl, escape(image.license)) : escape(image.license)} · ${link(image.source, '原图及完整署名 ↗')}<br>${escape(image.changes)}${spot.id === 'fisher-girl' ? '<br>雕塑：潘鹤《珠海渔女》' : ''}</div></div><div class="detail-text"><p class="eyebrow">${escape(spot.en)}</p><h2 id="detail-title">${escape(spot.name)}</h2><div class="detail-tags"><span>${day.date} · ${day.label}</span><span>${spot.must ? '✦ 经典必拍' : '顺路加拍'}</span><span>${escape(spot.type)}</span></div><section class="detail-section"><h3>⌖ 地点 / 导航</h3><p>${escape(spot.address)}</p><div class="map-links">${link(mapUrl(spot), '高德地图 ↗')}${link(mapUrl(spot, 'google'), 'Google 地图 ↗')}${link(spot.source, '地点信息来源 ↗')}</div></section><section class="detail-section"><h3>↗ 站在哪里拍</h3><p>${escape(spot.position)}</p></section><section class="detail-section"><h3>◎ 这张照片怎么拍</h3><p>${escape(spot.shot)}</p></section><section class="detail-section"><h3>◷ 建议时段 · ${escape(spot.time)}</h3><p>${escape(spot.tip)}</p></section><label class="note-label" for="spot-note">留一句，这一站的小事</label><textarea id="spot-note" class="notes" maxlength="10000" placeholder="比如：最喜欢的机位、想吃的东西、今天发生的小事…">${escape(recordFor(id).note)}</textarea><span class="note-help" id="save-state">输入后自动保存在此浏览器；不上传到网站</span><button class="primary detail-check" data-check="${id}" aria-pressed="false"></button></div></div>`;
  updateDetailCheck();
  if ($('#records-dialog').open) $('#records-dialog').close();
  $('#detail-dialog').showModal();
  $('#spot-note').addEventListener('input', event => {
    state[id] = { ...recordFor(id), note: event.target.value };
    const saved = persist();
    $('#save-state').textContent = saved ? '✓ 已自动保存在此浏览器；记得导出备份' : '尚未保存到浏览器，请在关闭前导出备份';
  });
}

function renderRecords() {
  const recorded = spots.filter(spot => recordFor(spot.id).done || recordFor(spot.id).note.trim());
  $('#records-list').innerHTML = recorded.length ? recorded.map(spot => `<article class="journal-row"><small>${dayById.get(spot.day).date} · ${recordFor(spot.id).done ? '✓ 已打卡' : '○ 待打卡'}</small><button data-detail="${spot.id}">${escape(spot.name)} ↗</button>${recordFor(spot.id).note ? `<p>${escape(recordFor(spot.id).note)}</p>` : '<p>来过这里，就是值得记录的小事。</p>'}</article>`).join('') : '<p class="journal-empty">手帐还是空白的。<br>去勾选一个机位，或写下第一句期待吧。</p>';
}

function renderSources() {
  $('#source-list').innerHTML = '<h3>地点资料</h3>' + references.map(([name, url]) => `<div class="credit">${link(url, escape(name) + ' ↗')}</div>`).join('') + '<h3>照片署名与授权</h3>' + Object.values(images).map(image => `<article class="credit"><b>${escape(image.title)}</b><p>${escape(image.author)}</p><p>${image.licenseUrl ? link(image.licenseUrl, escape(image.license)) : escape(image.license)} · ${escape(image.changes)}</p>${link(image.source, '查看原图与授权说明 ↗')}</article>`).join('');
}

$('#spot-total').textContent = String(spots.length).padStart(2, '0');
$('#timeline').innerHTML = days.map(day => `<button data-day="${day.id}" aria-label="查看${day.date}${day.label}机位"><span class="date">${day.date}</span><b>${day.label}</b><small>${escape(day.city)}</small></button>`).join('');
renderTabs();
renderCards();
updateProgress();
renderSources();

$('#day-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-day]');
  if (!button) return;
  filter.day = button.dataset.day;
  renderTabs(); renderCards();
  $(`#day-tabs [data-day="${filter.day}"]`).focus({ preventScroll: true });
});
$('#timeline').addEventListener('click', event => {
  const button = event.target.closest('[data-day]');
  if (!button) return;
  filter.day = button.dataset.day;
  filter.status = 'all'; filter.query = ''; filter.must = false;
  syncFilters();
  $('#explore').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
function syncFilters() {
  $('#search').value = filter.query;
  $('#must-only').checked = filter.must;
  document.querySelectorAll('[data-status]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.status === filter.status)));
  renderTabs(); renderCards();
}
$('#search').addEventListener('input', event => { filter.query = event.target.value; renderCards(); });
$('#must-only').addEventListener('change', event => { filter.must = event.target.checked; renderCards(); });
$('.status-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-status]');
  if (!button) return;
  filter.status = button.dataset.status;
  syncFilters();
});
$('#clear-filters').addEventListener('click', () => { filter = { day:'all', status:'all', query:'', must:false }; syncFilters(); });
document.addEventListener('click', event => {
  const check = event.target.closest('[data-check]');
  if (check) {
    const id = check.dataset.check;
    const insideDetail = $('#detail-dialog').contains(check);
    toggleCheck(id);
    if (!insideDetail) $(`#cards [data-check="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  const detail = event.target.closest('[data-detail]');
  if (detail) { showDetail(detail.dataset.detail); return; }
  const close = event.target.closest('[data-close]');
  if (close) document.getElementById(close.dataset.close).close();
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
$('#detail-dialog').addEventListener('close', () => { activeSpot = null; });
$('#records-open').addEventListener('click', () => { renderRecords(); $('#records-dialog').showModal(); });
$('#sources-open').addEventListener('click', () => $('#sources-dialog').showModal());
$('#export').addEventListener('click', () => {
  const data = { version:1, trip:TRIP, exportedAt:new Date().toISOString(), records:state };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type:'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = '珠澳旅行手帐-' + new Date().toISOString().slice(0,10) + '.json';
  anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('手帐备份已生成，请妥善保存下载文件');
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
    if (keys.length === 0) throw new Error('备份中没有可导入的机位记录');
    const conflicts = keys.some(id => state[id] && (state[id].done !== incoming[id].done || state[id].note !== incoming[id].note));
    if (conflicts && !confirm('备份中的同名机位将覆盖当前打卡和备注，其他机位保留。是否继续导入？')) return;
    state = Object.assign(Object.create(null), state, incoming);
    const saved = persist();
    updateProgress(); renderCards(); renderRecords();
    if (saved) toast(`已导入 ${keys.length} 个机位的手帐记录`);
  } catch (error) {
    toast(error instanceof SyntaxError ? '文件不是有效 JSON，原有手帐未改动' : error.message);
  } finally { event.target.value = ''; }
});
window.addEventListener('storage', event => {
  if (event.key !== KEY && event.key !== null) return;
  try {
    state = event.newValue ? normalizedRecords(JSON.parse(event.newValue)) : Object.create(null);
    updateProgress(); renderCards();
    if ($('#records-dialog').open) renderRecords();
    if (activeSpot) {
      const input = $('#spot-note');
      if (document.activeElement !== input) input.value = recordFor(activeSpot).note;
      updateDetailCheck();
    }
  } catch { toast('另一个标签页的记录格式异常，当前手帐保持不变'); }
});
