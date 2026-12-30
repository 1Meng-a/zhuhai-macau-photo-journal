import './vendor/leaflet/leaflet.js';
import { DAY_ROUTES, STOP_PLANS, ANCHOR_SOURCES, ROAD_LEGS, BORDER_OPTIONS, ROUTE_PROVENANCE, straightLineMeters, formatDistance } from './route-plans.js';

const L = globalThis.L;
const daysById = new Map(DAY_ROUTES.map(day => [day.id, day]));
const dayBySpot = new Map(DAY_ROUTES.flatMap(day => day.stops.map(id => [id, day.id])));
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
};
const button = (text, action, className = 'rm-button') => {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
};
const validCamera = frame => frame.camera && Number.isFinite(frame.camera.lat) && Number.isFinite(frame.camera.lng) && Math.abs(frame.camera.lat) <= 90 && Math.abs(frame.camera.lng) <= 180;
const coordinates = item => [item.lat, item.lng];
const escapeText = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function localImage(value) {
  if (typeof value !== 'string' || !value || /^[\s/#\\]/.test(value) || value.includes('\\') || value.split('/').includes('..')) return null;
  try {
    const url = new URL(value, document.baseURI);
    return url.origin === location.origin && !url.search && !url.hash ? url.href : null;
  } catch { return null; }
}

function externalLink(label, href) {
  try {
    const url = new URL(href);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const link = element('a', 'rm-source', label);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch { return null; }
}

function imageFor(frame, className) {
  const src = localImage(frame.file);
  if (!src) return null;
  const image = element('img', className);
  image.src = src;
  image.alt = String(frame.title || '摄影参考');
  image.loading = 'lazy';
  image.decoding = 'async';
  // A missing reference is not replaced by unrelated photography.
  image.addEventListener('error', () => image.replaceWith(element('span', 'rm-missing-image', '参考图暂未加载')), { once: true });
  return image;
}

/**
 * Local Leaflet, remote OSM tiles; no key, runtime geocoder or runtime router.
 * All photo markers use frame.camera unchanged. Approach anchors use a different symbol.
 * An internal day change emits `route-day-change` on mapElement with {dayId}.
 */
export function createRouteExplorer({ mapElement, itineraryElement, frames = [], onFrameSelect = () => {} }) {
  if (!mapElement || !itineraryElement) throw new TypeError('路线地图需要 mapElement 和 itineraryElement');
  if (mapElement === itineraryElement) throw new TypeError('地图与行程需要不同的容器');
  const records = frames.filter(frame => frame && typeof frame.id === 'string' && dayBySpot.has(frame.spotId));
  const located = records.filter(validCamera);
  const byId = new Map(records.map(frame => [frame.id, frame]));
  const bySpot = new Map();
  for (const frame of records) {
    const stopId = frame.routeStopId || frame.spotId;
    if (!bySpot.has(stopId)) bySpot.set(stopId, []);
    bySpot.get(stopId).push(frame);
  }
  const markers = new Map();
  let activeDay = 'all';
  let activeFrame = null;
  let visibleBounds;
  let hadTileError = false;
  let retryingTiles = false;

  mapElement.classList.add('rm-explorer');
  itineraryElement.classList.add('rm-itinerary');
  const toolbar = element('div', 'rm-toolbar');
  const heading = element('h3', 'rm-heading', '五日摄影地理总览');
  const fitButton = button('查看全部范围', () => fitExtent(), 'rm-button rm-fit');
  toolbar.append(heading, fitButton);
  const viewport = element('div', 'rm-map');
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', '可交互摄影地图；方向键平移，加减键缩放，Tab 选择机位');
  const status = element('div', 'rm-tile-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const statusText = element('span', '', '底图在线加载；摄影机位与路线数据已随页面保存。');
  const retryButton = button('重试底图', () => {
    retryingTiles = true;
    statusText.textContent = '正在重试地图瓦片；即使底图不可用，机位、行程与路线仍可操作。';
    tiles.redraw();
  }, 'rm-button rm-retry');
  retryButton.hidden = true;
  status.append(statusText, retryButton);
  const legend = element('p', 'rm-legend', '圆形编号 = 照片拍摄位置 · 方形 = 路线衔接参考点（不是机位） · 实线 = 已保存步行路网 · 蓝色长虚线 = 驾车转场参考 · 细点线 = 可选 / 直线示意');
  const accuracy = element('p', 'rm-accuracy', 'WGS84 坐标，公开道路 / 广场级近似定位，不声称 EXIF 或米级精度。参考图机位不等于地标中心；请结合现场步道、开放和通行情况。总览不连接不同日期，不能把它当一条连续自驾线。');
  mapElement.replaceChildren(toolbar, viewport, status, legend, accuracy);

  const map = L.map(viewport, { scrollWheelZoom: false, keyboard: true, zoomControl: false, attributionControl: true }).setView([22.20, 113.48], 10);
  L.control.zoom({ position: 'topright', zoomInTitle: '放大地图', zoomOutTitle: '缩小地图' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com/" target="_blank" rel="noopener noreferrer">Leaflet</a>');
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
    crossOrigin: true
  }).addTo(map);
  tiles.on('tileerror', () => {
    hadTileError = true;
    retryingTiles = false;
    status.classList.add('rm-tile-warning');
    statusText.textContent = '部分底图瓦片未能加载，可能是网络或地图服务限制；空白不是离线地图。摄影机位、路线与行程仍可缩放、选择，亦可稍后重试。';
    retryButton.hidden = false;
  });
  tiles.on('tileload', () => {
    if (!hadTileError) statusText.textContent = '已加载 OpenStreetMap 底图；缩放按钮或双指缩放，方向键平移。';
    else if (retryingTiles) {
      retryingTiles = false;
      statusText.textContent = '已重新收到部分地图瓦片；此前有加载失败，仍可能有区域缺失。机位与路线始终可操作。';
    }
  });
  const routeLayer = L.layerGroup().addTo(map);
  const anchorLayer = L.layerGroup().addTo(map);
  const photoLayer = L.layerGroup().addTo(map);

  function notifyDay() {
    mapElement.dispatchEvent(new CustomEvent('route-day-change', { bubbles: true, detail: { dayId: activeDay } }));
  }

  function changeDay(dayId) {
    renderDay(dayId);
    notifyDay();
  }

  function fitExtent() {
    if (visibleBounds?.isValid()) map.fitBounds(visibleBounds, { padding: [38, 38], maxZoom: 16, animate: false });
  }

  function highlightFrame(id) {
    activeFrame = id;
    for (const [frameId, marker] of markers) marker.setZIndexOffset(frameId === id ? 1000 : 0);
    for (const node of itineraryElement.querySelectorAll('[data-rm-frame]')) {
      const selected = node.dataset.rmFrame === id;
      node.classList.toggle('rm-selected', selected);
      node.setAttribute('aria-pressed', String(selected));
      if (selected) {
        const group = node.closest('details');
        if (group) group.open = true;
      }
    }
  }

  function chooseFrame(id) {
    highlightFrame(id);
    onFrameSelect(id);
  }

  function framePopup(frame) {
    const content = element('div', 'rm-popup');
    content.append(element('strong', 'rm-popup-title', frame.title));
    const image = imageFor(frame, 'rm-popup-image');
    if (image) {
      const photoButton = button('', () => chooseFrame(frame.id), 'rm-popup-photo');
      photoButton.setAttribute('aria-label', `查看参考图：${frame.title || '摄影机位'}`);
      photoButton.append(image);
      content.append(photoButton);
    }
    content.append(element('p', 'rm-popup-position', frame.shootingPosition || frame.camera.label));
    content.append(element('p', 'rm-popup-meta', `${frame.camera.label || '照片拍摄范围'} · ${frame.camera.precision || '近似位置，非 EXIF'}${frame.view === 'public-terrace' ? ' · 上层平台 / 连廊，开放待现场确认' : ''}`));
    if (frame.camera.basis) content.append(element('p', 'rm-popup-meta', `定位依据：${frame.camera.basis}`));
    content.append(button('查看这张参考图', () => chooseFrame(frame.id), 'rm-button rm-primary'));
    const neighbours = located.filter(other => other.id !== frame.id && straightLineMeters(frame.camera, other.camera) < 5);
    if (neighbours.length) {
      content.append(element('p', 'rm-popup-meta', '同一近似位置另有机位（可分别选择）：'));
      for (const other of neighbours) content.append(button(other.title, () => focusFrame(other.id), 'rm-button rm-nearby'));
    }
    if (frame.sourceUrl) {
      const link = externalLink(frame.sourceName || '参考图出处', frame.sourceUrl);
      if (link) content.append(link);
    }
    return content;
  }

  function routeDescription(leg) {
    const distance = formatDistance(leg.meters);
    if (leg.mode === 'transfer') return `跨区转场 · ${distance}驾车路网参考；选公交 / 出租车，公交不一定走此线，候车、过桥拥堵与上下车步行另计`;
    return `步行衔接 · ${distance}公开步行路网参考${leg.optional ? '（仅选择这项加拍才需走）' : ''}`;
  }

  function addRoutes(day) {
    const bounds = L.latLngBounds([]);
    const legs = ROAD_LEGS.filter(leg => day.stops.includes(leg.from) && day.stops.includes(leg.to));
    for (const leg of legs) {
      const points = leg.geometry.map(([lng, lat]) => [lat, lng]);
      const line = L.polyline(points, { color: leg.mode === 'transfer' ? '#39799f' : day.color, weight: leg.optional ? 3 : 4, opacity: leg.optional ? 0.55 : 0.85, dashArray: leg.mode === 'transfer' ? '12 8' : leg.optional ? '3 7' : undefined }).addTo(routeLayer);
      line.bindTooltip(`${STOP_PLANS[leg.from].name} → ${STOP_PLANS[leg.to].name} · ${routeDescription(leg)} · 路线锚点之间，不是照片机位之间`, { sticky: true });
      bounds.extend(line.getBounds());
    }
    // No road information is fabricated for private resort / park / uncertain coastline.
    if (!legs.length && day.stops.length > 1) {
      for (let i = 1; i < day.stops.length; i++) {
        const from = STOP_PLANS[day.stops[i - 1]];
        const to = STOP_PLANS[day.stops[i]];
        const line = L.polyline([coordinates(from), coordinates(to)], { color: day.color, weight: 2, opacity: 0.65, dashArray: '2 8' }).addTo(routeLayer);
        line.bindTooltip(`仅地理连线 · ${formatDistance(straightLineMeters(from, to))}直线距离；不是道路、步行导航或可穿行路径`, { sticky: true });
        bounds.extend(line.getBounds());
      }
    }
    // Anchors are deliberately visually different from actual photo pins.
    for (const id of day.stops) {
      const stop = STOP_PLANS[id];
      const anchor = L.marker(coordinates(stop), {
        icon: L.divIcon({ className: 'rm-anchor-wrap', html: '<span class="rm-anchor" aria-hidden="true"></span>', iconSize: [14, 14], iconAnchor: [7, 7] }),
        title: `${stop.name}：路线衔接参考点，非照片机位`, keyboard: true, zIndexOffset: -100
      }).addTo(anchorLayer);
      const popup = element('div', 'rm-popup');
      popup.append(element('strong', 'rm-popup-title', stop.name), element('p', '', '路线衔接参考点，不是照片拍摄位置。公开道路 / 广场级近似坐标。'));
      if (stop.note) popup.append(element('p', '', stop.note));
      const source = externalLink('路线锚点地物依据（不是机位）', ANCHOR_SOURCES[id]);
      if (source) popup.append(source);
      anchor.bindPopup(popup);
      bounds.extend(coordinates(stop));
    }
    return bounds;
  }

  function addPhotoMarkers(dayId) {
    for (const frame of located) {
      const frameDayId = dayBySpot.get(frame.spotId);
      if (dayId !== 'all' && frameDayId !== dayId) continue;
      const day = daysById.get(frameDayId);
      const stopId = frame.routeStopId || frame.spotId;
      const variants = bySpot.get(stopId).filter(validCamera);
      const order = day.stops.indexOf(stopId) + 1;
      const number = `${order}.${variants.indexOf(frame) + 1}`;
      const isOptional = day.optional.includes(stopId);
      const html = `<span class="rm-pin${isOptional ? ' rm-pin-optional' : ''}" style="--rm-color:${day.color}">${escapeText(number)}</span>`;
      const marker = L.marker(coordinates(frame.camera), {
        icon: L.divIcon({ className: 'rm-pin-wrap', html, iconSize: [38, 38], iconAnchor: [19, 36], popupAnchor: [0, -31] }),
        title: `${day.date} · ${number} · ${frame.title}${isOptional ? '（可选）' : ''}`, alt: frame.title || '摄影机位', keyboard: true, riseOnHover: true
      }).addTo(photoLayer);
      marker.bindPopup(() => framePopup(frame), { maxWidth: 285, minWidth: 220 });
      marker.on('click', () => highlightFrame(frame.id));
      marker.on('popupopen', () => highlightFrame(frame.id));
      markers.set(frame.id, marker);
      visibleBounds.extend(coordinates(frame.camera));
    }
  }

  function frameCard(frame, number, previous) {
    const wrapper = element('div', 'rm-frame');
    const select = button('', () => {
      focusFrame(frame.id);
      chooseFrame(frame.id);
    }, 'rm-frame-select');
    select.dataset.rmFrame = frame.id;
    select.setAttribute('aria-pressed', String(frame.id === activeFrame));
    const image = imageFor(frame, 'rm-frame-image');
    if (image) select.append(image);
    const summary = element('span', 'rm-frame-summary');
    summary.append(element('strong', '', `${number} · ${frame.title}`), element('span', 'rm-frame-meta', [frame.lens, frame.time].filter(Boolean).join(' · ')));
    select.append(summary);
    wrapper.append(select);
    if (validCamera(frame)) {
      wrapper.append(element('p', 'rm-frame-position', frame.camera.label || frame.shootingPosition));
      const approach = STOP_PLANS[frame.routeStopId || frame.spotId];
      wrapper.append(element('p', 'rm-frame-proximity', `距本站路线锚点${formatDistance(straightLineMeters(approach, frame.camera))}直线距离；不是额外步行里程。`));
      if (previous && validCamera(previous)) wrapper.append(element('p', 'rm-frame-proximity', `与上个照片机位${formatDistance(straightLineMeters(previous.camera, frame.camera))}直线距离；现场道路可能绕行。`));
      wrapper.append(element('p', 'rm-frame-meta', frame.camera.precision || '道路 / 广场级近似位置，非 EXIF'));
      if (frame.view === 'public-terrace') wrapper.append(element('p', 'rm-frame-caution', '上层平台 / 连廊机位：先核实开放与可达楼层，不保证随时可进入。'));
    } else {
      wrapper.append(element('p', 'rm-frame-caution', '此图暂无可用机位坐标，未放置景点中心替代标记。'));
    }
    return wrapper;
  }

  function addLegDescription(parent, leg) {
    const row = element('div', 'rm-leg');
    row.append(element('p', '', `${STOP_PLANS[leg.from].name} → ${STOP_PLANS[leg.to].name}：${routeDescription(leg)}`));
    const source = externalLink(`OSRM 来源 · ${leg.checked}`, leg.sourceUrl);
    if (source) row.append(source);
    parent.append(row);
  }

  function renderItinerary(day) {
    itineraryElement.replaceChildren();
    if (!day) {
      itineraryElement.append(element('h3', 'rm-itinerary-title', '先看地域，再选一天'), element('p', 'rm-intro', '斗门、澳门、横琴与珠海东岸分属不同片区。总览不画跨日连线；选择日期后才展开当天顺序和真实距离口径。'));
      const overview = element('div', 'rm-day-grid');
      for (const item of DAY_ROUTES) {
        const cameras = located.filter(frame => dayBySpot.get(frame.spotId) === item.id).length;
        const card = button('', () => changeDay(item.id), 'rm-day-card');
        card.style.setProperty('--rm-color', item.color);
        card.append(element('span', 'rm-day-date', item.date), element('strong', '', item.title), element('span', 'rm-day-count', `${cameras} 个照片机位 · ${item.stops.length} 个顺序点（含可选）`));
        overview.append(card);
      }
      itineraryElement.append(overview);
    } else {
      itineraryElement.append(element('h3', 'rm-itinerary-title', `${day.date} · ${day.title}`), element('p', 'rm-intro', day.intro));
      const advice = element('ul', 'rm-advice');
      for (const text of day.advice) advice.append(element('li', '', text));
      itineraryElement.append(advice, element('p', 'rm-distance-note', '下列路网距离连接路线锚点，不承诺连到每张照片的取景位置；照片位置的偏移与机位间距离另标为直线。编号按当天地理顺序，含可选点，不表示全部必达。'));
      const list = element('ol', 'rm-stops');
      for (let index = 0; index < day.stops.length; index++) {
        const id = day.stops[index];
        const stop = STOP_PLANS[id];
        const row = element('li', 'rm-stop');
        const heading = element('h4', 'rm-stop-title', `${index + 1} · ${stop.name}`);
        if (day.optional.includes(id)) heading.append(element('span', 'rm-optional', '加拍可选'));
        row.append(heading, element('p', 'rm-stop-region', stop.region));
        const anchorSource = externalLink('路线锚点地物依据（不是机位）', ANCHOR_SOURCES[id]);
        if (anchorSource) row.append(anchorSource);
        const incoming = ROAD_LEGS.filter(leg => leg.to === id && day.stops.includes(leg.from));
        for (const leg of incoming) addLegDescription(row, leg);
        if (!incoming.length && index > 0) {
          const previous = STOP_PLANS[day.stops[index - 1]];
          const mode = day.id === 'd5' ? '沿海步道 / 市内交通自选' : '园内步行（现场动线为准）';
          row.append(element('p', 'rm-leg rm-straight', `${previous.name} → 此站：${formatDistance(straightLineMeters(previous, stop))}直线距离 · ${mode}；并非道路或步行里程，不据此估算精确用时。`));
        }
        if (stop.note) row.append(element('p', 'rm-stop-note', stop.note));
        const variants = bySpot.get(id) || [];
        if (variants.length) {
          const gallery = element('details', 'rm-stop-photos');
          gallery.append(element('summary', '', `${variants.length} 张构图 · 按光线择一 / 展开机位`));
          let previousFrame;
          let locatedIndex = 0;
          for (const frame of variants) {
            const number = validCamera(frame) ? ++locatedIndex : '未定位';
            gallery.append(frameCard(frame, `${index + 1}.${number}`, previousFrame));
            if (validCamera(frame)) previousFrame = frame;
          }
          row.append(gallery);
        }
        list.append(row);
      }
      itineraryElement.append(list);
      if (day.id === 'd3') {
        const returns = element('section', 'rm-border');
        returns.append(element('h4', '', '今晚回珠海 · 口岸按真实住处选'));
        for (const option of BORDER_OPTIONS) {
          returns.append(element('h5', '', option.name), element('p', '', option.note));
          const source = externalLink('距离来源（驾车引擎；非跨境路线 / 公交导航）', option.sourceUrl);
          if (source) returns.append(source);
        }
        returns.append(element('p', 'rm-frame-caution', '两个方案互斥，不是依次走两个口岸。务必查当日通关、证件资格与接驳安排；车程不含排队、步行和过关。不要把缓冲时间当作通关保证。'));
        itineraryElement.append(returns);
      }
    }
    const provenance = element('details', 'rm-provenance');
    provenance.append(element('summary', '', '距离与定位依据 / 地图限制'));
    for (const text of [ROUTE_PROVENANCE.coordinates, ROUTE_PROVENANCE.method, ROUTE_PROVENANCE.limitations, ROUTE_PROVENANCE.rejected]) provenance.append(element('p', '', text));
    const osm = externalLink('© OpenStreetMap contributors · ODbL 1.0', 'https://www.openstreetmap.org/copyright');
    if (osm) provenance.append(osm);
    itineraryElement.append(provenance);
  }

  function renderDay(dayId, fit = true) {
    if (dayId !== 'all' && !daysById.has(dayId)) return false;
    activeDay = dayId;
    routeLayer.clearLayers();
    anchorLayer.clearLayers();
    photoLayer.clearLayers();
    markers.clear();
    visibleBounds = L.latLngBounds([]);
    const day = daysById.get(dayId);
    heading.textContent = day ? `${day.date} · ${day.title}` : '五日摄影地理总览';
    fitButton.textContent = day ? '适合当天范围' : '查看全部范围';
    if (day) visibleBounds.extend(addRoutes(day));
    else {
      const regions = [
        { name: '斗门', days: ['d1', 'd2'] },
        { name: '澳门 · 半岛 / 氹仔 / 路氹', days: ['d3'] },
        { name: '横琴 · 海洋王国', days: ['d4'] },
        { name: '珠海东岸', days: ['d5'] }
      ];
      for (const region of regions) {
        const regionDays = region.days.map(id => daysById.get(id));
        const references = regionDays.flatMap(item => item.stops.map(id => coordinates(STOP_PLANS[id])));
        const regionFrames = located.filter(frame => region.days.includes(dayBySpot.get(frame.spotId)));
        const regionBounds = L.latLngBounds(references.concat(regionFrames.map(frame => coordinates(frame.camera))));
        const color = regionDays[0].color;
        visibleBounds.extend(regionBounds);
        L.rectangle(regionBounds.pad(0.1), { color, weight: 1, dashArray: '3 6', fillOpacity: 0.025, interactive: false }).addTo(anchorLayer);
        const label = L.marker(regionBounds.getCenter(), {
          icon: L.divIcon({ className: 'rm-region-wrap', html: `<span class="rm-region" style="--rm-color:${color}">${escapeText(region.name)} · ${regionFrames.length} 机位</span>`, iconSize: [160, 26], iconAnchor: [80, -12] }),
          title: `${region.name}片区示意；不是照片机位或行政边界`, keyboard: true, zIndexOffset: -200
        }).addTo(anchorLayer);
        const popup = element('div', 'rm-popup');
        popup.append(element('strong', 'rm-popup-title', region.name), element('p', '', '框线只示意此行片区范围，不是行政边界。选择日期查看路线：'));
        for (const item of regionDays) popup.append(button(`${item.date} · ${item.title}`, () => changeDay(item.id), 'rm-button rm-nearby'));
        label.bindPopup(popup);
      }
    }
    addPhotoMarkers(dayId);
    renderItinerary(day);
    if (fit) fitExtent();
    return true;
  }

  function focusFrame(frameId) {
    const frame = byId.get(frameId);
    if (!frame) return false;
    const dayId = dayBySpot.get(frame.spotId);
    if (activeDay !== dayId) {
      renderDay(dayId, false);
      notifyDay();
    }
    highlightFrame(frameId);
    const marker = markers.get(frameId);
    if (!marker) return false;
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 17), { animate: false });
    marker.openPopup();
    return true;
  }

  renderDay('all');
  return {
    setDay: dayId => dayId === activeDay ? true : renderDay(dayId),
    focusFrame,
    invalidateSize: () => map.invalidateSize({ pan: false, animate: false })
  };
}
