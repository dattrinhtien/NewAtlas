/**
 * ĐỔNG THỊ KỲ HUYỆT 3D MODULE (董氏奇穴 — 60 Huyệt & 6 Bộ Đảo Mã) — NewAtlas / yhoc3d
 */

let dsPoints = [];
let dsCombos = [];
let activeCode = null;
let activeComboId = null;
let activeZone = 'all';
let dsSearch = '';
let dsMarkers = [];
let dsLabelEls = [];
let dsRafId = null;

const ZONES = [
  { id: 'all', label: 'Tất cả' },
  { id: '11', label: '11 Ngón tay' },
  { id: '22', label: '22 Bàn tay' },
  { id: '33', label: '33 Cẳng tay' },
  { id: '44', label: '44 Cánh tay' },
  { id: '55_66', label: '55-66 Bàn chân' },
  { id: '77', label: '77 Cẳng chân' },
  { id: '88', label: '88 Đùi' },
  { id: '99_ear', label: '99 Tai' },
  { id: '99_1010', label: '1010 Đầu mặt' },
  { id: 'vt_back', label: 'VT Lưng (Lể)' },
  { id: 'dt_front', label: 'DT Ngực Bụng' }
];

function normStr(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

async function ensureDsData() {
  if (dsPoints.length > 0) return;
  const res = await fetch('/data/dongshi_points.json?v=master_z92');
  if (res.ok) {
    const json = await res.json();
    dsPoints = json.points || [];
    dsCombos = json.combos || [];
  }
}

function clearDsLabels() {
  if (dsRafId) { cancelAnimationFrame(dsRafId); dsRafId = null; }
  dsLabelEls.forEach(({ el }) => el.remove());
  dsLabelEls = [];
}

function clearDsMarkers() {
  clearDsLabels();
  const scene = window.__newAtlasApi?.getScene();
  if (!scene) return;
  dsMarkers.forEach((m) => scene.remove(m));
  dsMarkers = [];
}

function startDsLabelLoop() {
  if (dsRafId) cancelAnimationFrame(dsRafId);
  const tick = () => {
    const api = window.__newAtlasApi;
    if (!api || !api.projectToScreen || dsLabelEls.length === 0) {
      dsRafId = null;
      return;
    }
    for (const item of dsLabelEls) {
      const scr = api.projectToScreen(item.x, item.y, item.z);
      if (!scr) {
        item.el.style.display = 'none';
      } else {
        item.el.style.display = 'inline-flex';
        item.el.style.transform = `translate3d(${scr.x + 10}px, ${scr.y - 12}px, 0)`;
      }
    }
    dsRafId = requestAnimationFrame(tick);
  };
  dsRafId = requestAnimationFrame(tick);
}

export function exitDongshiMode() {
  clearDsMarkers();
  activeCode = null;
  activeComboId = null;
  const banner = document.getElementById('dongshiActiveBanner');
  if (banner) banner.style.display = 'none';
}


function openDongshiDrawer(pt) {
  const api = window.__newAtlasApi;
  if (!api || !api.openCustomDrawer || !pt) return;
  const zoneObj = ZONES.find((z) => z.id === pt.zone);
  const zoneLabel = zoneObj ? zoneObj.label : pt.zone;
  const html = `
    <div class="point-detail-card">
      <div class="detail-header">
        <div class="detail-badge-row">
          <span class="detail-code-badge" style="background:linear-gradient(135deg,#9333ea,#7e22ce);color:#fff;">${pt.code}</span>
          <span class="detail-meridian-badge" style="color:#d8b4fe;">Đổng Thị Kỳ Huyệt • Phân khu ${zoneLabel}</span>
        </div>
        <div class="detail-title">
          <h2>${pt.name_vi}</h2>
          <span class="detail-cn-name">${pt.name_cn}</span>
        </div>
      </div>
      <div class="detail-section">
        <div class="section-title">📍 Vị trí giải phẫu</div>
        <p>${pt.location}</p>
      </div>
      <div class="detail-section">
        <div class="section-title">🩺 Chủ trị lâm sàng</div>
        <p>${pt.indications}</p>
      </div>
      <div class="detail-section">
        <div class="section-title">💉 Kỹ thuật châm &amp; Phối Đảo Mã</div>
        <p>${pt.puncture_guide}</p>
      </div>
    </div>
  `;
  api.openCustomDrawer(html);
}

function showPointsOn3D(pointsList, bannerLabel) {
  const api = window.__newAtlasApi;
  if (!api || !pointsList.length) return;
  if (typeof window.__exitSinewMode === 'function') window.__exitSinewMode();
  if (typeof window.__exitTriggerMode === 'function') window.__exitTriggerMode();
  if (typeof window.__exitDermMode === "function") window.__exitDermMode();

  clearDsMarkers();
  const scene = api.getScene();
  if (!scene) return;

  let sx = 0, sy = 0, sz = 0;
  pointsList.forEach((pt) => {
    const { x, y, z } = pt.position;
    sx += x; sy += y; sz += z;
    const sides = Math.abs(x) < 0.005 ? [1] : [1, -1];
    const vp = document.getElementById('canvasContainer');
    sides.forEach((s) => {
      const m = api.createKnotMesh(x * s, y, z, '#a855f7');
      m.scale.set(1.12, 1.12, 1.12);
      m.userData.dongshiPoint = pt;
      m.traverse((ch) => { ch.userData.dongshiPoint = pt; });
      scene.add(m);
      dsMarkers.push(m);
      if (s === 1 && vp) {
        const el = document.createElement('div');
        el.className = 'ds-3d-label';
        el.style.pointerEvents = 'auto';
        el.style.cursor = 'pointer';
        el.innerHTML = `<span class="ds-3d-code">${pt.code}</span><span>${pt.name_vi}</span>`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          activeCode = pt.code;
          renderDongshiTab().then(() => {
            const targetCard = document.querySelector(`.ds-card[data-code="${pt.code}"]`);
            targetCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
        });
        vp.appendChild(el);
        dsLabelEls.push({ el, x: x * s, y, z });
      }
    });
  });

  if (dsLabelEls.length > 0) startDsLabelLoop();
  api.closeDrawer && api.closeDrawer();
  const cx = sx / pointsList.length;
  const cy = sy / pointsList.length;
  const cz = sz / pointsList.length;
  const zDir = cz >= -0.01 ? 1 : -1;
  const dist = pointsList.length > 1 ? 1.15 : 0.85;
  const xCam = cx > 0.16 ? cx + 0.55 : (cx < -0.16 ? cx - 0.55 : cx + 0.25);
  api.tweenCamera([cx, cy, cz], [xCam, Math.min(1.68, cy + 0.05), cz + zDir * dist]);

  const banner = document.getElementById('dongshiActiveBanner');
  if (banner) {
    banner.style.display = 'flex';
    const lbl = banner.querySelector('#dongshiActiveBannerText');
    if (lbl) lbl.textContent = bannerLabel;
  }
}

function renderZoneBar() {
  const bar = document.getElementById('dongshiZoneBar');
  if (!bar) return;
  bar.innerHTML = ZONES.map((z) => {
    const cnt = z.id === 'all' ? dsPoints.length : dsPoints.filter((p) => p.zone === z.id).length;
    return `<button type="button" class="tp-filter-chip ds-filter-chip ${activeZone === z.id ? 'active' : ''}" data-zone="${z.id}">${z.label} (${cnt})</button>`;
  }).join('');
  bar.querySelectorAll('.ds-filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeZone = btn.dataset.zone;
      renderDongshiTab();
    });
  });
}

function renderCombosBar(api, vip) {
  const box = document.getElementById('dongshiCombosBox');
  if (!box) return;
  const ptMap = new Map(dsPoints.map((p) => [p.code, p]));
  box.innerHTML = `
    <div class="sinew-section-header" style="color:#c084fc;border-color:rgba(192,132,252,.25);margin-bottom:6px;">⚡ 6 Bộ Đảo Mã Kinh Điển (Bấm chiếu cả bộ 3D)</div>
    <div class="ds-combos-grid">
      ${dsCombos.map((cb) => {
        const canAccess = vip || cb.free_trial;
        const isAct = activeComboId === cb.id;
        const badge = !vip ? (cb.free_trial ? '🆓' : '🔒') : '';
        return `
          <button type="button" class="ds-combo-btn ${isAct ? 'active' : ''}" data-cid="${cb.id}" title="${cb.indications}">
            <div class="ds-combo-top"><strong>${cb.name}</strong><span>${badge}</span></div>
            <div class="ds-combo-sub">${cb.codes.join(' • ')} — ${cb.indications.slice(0, 62)}...</div>
          </button>
        `;
      }).join('')}
    </div>
  `;

  box.querySelectorAll('.ds-combo-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cb = dsCombos.find((c) => c.id === btn.dataset.cid);
      if (!cb) return;
      if (!vip && !cb.free_trial) {
        api.openPricing('annual');
        return;
      }
      if (activeComboId === cb.id) {
        exitDongshiMode();
        renderDongshiTab();
        return;
      }
      activeComboId = cb.id;
      activeCode = null;
      const list = cb.codes.map((c) => ptMap.get(c)).filter(Boolean);
      showPointsOn3D(list, `⚡ Bộ Đảo Mã: ${cb.name}`);
      renderDongshiTab();
    });
  });
}

export async function renderDongshiTab() {
  const listEl = document.getElementById('dongshiPointsList');
  const api = window.__newAtlasApi;
  if (!listEl || !api) return;

  await ensureDsData();
  const vip = api.isVip();
  renderCombosBar(api, vip);
  renderZoneBar();

  const q = normStr(dsSearch.trim());
  const filtered = dsPoints.filter((p) => {
    if (activeZone !== 'all' && p.zone !== activeZone) return false;
    if (!q) return true;
    const hay = normStr(`${p.code} ${p.name_vi} ${p.name_cn} ${p.location} ${p.indications}`);
    return hay.includes(q);
  });

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    listEl.innerHTML = '<div class="tp-empty-state">Không tìm thấy huyệt Đổng Thị phù hợp. Thử: <em>Linh Cốt, Thận Quan, đau lưng, đau vai, mất ngủ...</em></div>';
    return;
  }

  filtered.forEach((pt) => {
    const canAccess = vip || pt.free_trial;
    const isExpanded = activeCode === pt.code;
    const card = document.createElement('div');
    card.className = `special-group-card special-accordion-card ds-card ${isExpanded ? 'active-group' : 'collapsed'}`;
    card.dataset.code = pt.code;

    const badge = !vip
      ? (pt.free_trial ? '<span class="free-trial-tag">🆓 Dùng thử</span>' : '<span class="vip-lock-tag">🔒 VIP</span>')
      : '';

    const bodyHtml = canAccess
      ? `
        <div class="sinew-block">
          <div class="sinew-block-title">📍 Vị trí giải phẫu:</div>
          <p>${pt.location}</p>
        </div>
        ${pt.reaction_area ? `
        <div class="sinew-block">
          <div class="sinew-block-title">🧠 Giải phẫu &amp; Khu phản ứng Đổng Thị:</div>
          <p>${pt.reaction_area}</p>
        </div>` : ''}
        <div class="sinew-block sinew-pathology">
          <div class="sinew-block-title">🩺 Chủ trị lâm sàng:</div>
          <p>${pt.indications}</p>
        </div>
        <div class="sinew-block sinew-treatment">
          <div class="sinew-block-title">💉 Kỹ thuật châm, Động Khí &amp; Phối Đảo Mã:</div>
          <p>${pt.puncture_guide}</p>
          ${pt.depth_dongkhi && pt.depth_dongkhi !== pt.puncture_guide ? `<p style="margin-top:4px;opacity:0.9;"><strong>Độ sâu / Thao tác:</strong> ${pt.depth_dongkhi}</p>` : ''}
        </div>
        ${pt.safety ? `
        <div class="sinew-block" style="border-left:3px solid #f59e0b;background:rgba(245,158,11,0.08);">
          <div class="sinew-block-title" style="color:#fbbf24;">⚠️ Lưu ý an toàn &amp; Chống chỉ định:</div>
          <p>${pt.safety}</p>
        </div>` : ''}
      `
      : `
        <div class="vip-feature-gate">
          <div class="vip-gate-icon">👑</div>
          <div class="vip-gate-title">Hệ 84 Đổng Thị Kỳ Huyệt 3D (Đủ 11 Phân Khu)</div>
          <div class="vip-gate-desc">
            Xem định vị 3D bám da chuẩn xác của <strong>${pt.code} ${pt.name_vi} (${pt.name_cn})</strong>, chủ trị thực chiến &amp; kỹ thuật Đảo Mã dành cho tài khoản VIP.
          </div>
          <button type="button" class="btn-unlock-feature btn-unlock-ds-vip">
            ⭐ Mở Khóa VIP Ngay (299.000đ/Năm)
          </button>
        </div>
      `;

    card.innerHTML = `
      <div class="special-accordion-header">
        <div class="special-acc-left">
          <span class="ds-code-pill">${pt.code}</span>
          <div class="special-acc-info">
            <div class="special-acc-title">${pt.name_vi} <span class="sinew-cn">${pt.name_cn}</span></div>
            <div class="special-acc-sub">${pt.indications.slice(0, 68)}...</div>
          </div>
        </div>
        <div class="special-acc-right">
          <span class="special-acc-count">${badge}</span>
          <span class="special-acc-arrow">${isExpanded ? '▾' : '▸'}</span>
        </div>
      </div>
      <div class="special-accordion-body">${bodyHtml}</div>
    `;

    card.querySelector('.special-accordion-header').addEventListener('click', () => {
      const alreadyOpen = card.classList.contains('active-group');
      if (alreadyOpen) {
        card.classList.remove('active-group');
        card.classList.add('collapsed');
        const arr = card.querySelector('.special-acc-arrow');
        if (arr) arr.textContent = '▸';
        if (activeCode === pt.code) exitDongshiMode();
        return;
      }
      listEl.querySelectorAll('.ds-card').forEach((c) => {
        c.classList.remove('active-group');
        c.classList.add('collapsed');
        const arr = c.querySelector('.special-acc-arrow');
        if (arr) arr.textContent = '▸';
      });
      card.classList.remove('collapsed');
      card.classList.add('active-group');
      const arr = card.querySelector('.special-acc-arrow');
      if (arr) arr.textContent = '▾';
      if (canAccess) {
        activeCode = pt.code;
        activeComboId = null;
        showPointsOn3D([pt], `🟣 Đổng Thị ${pt.code} — ${pt.name_vi}`);
      }
    });

    card.querySelector('.btn-unlock-ds-vip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      api.openPricing('annual');
    });

    listEl.appendChild(card);
  });
}

function setupCanvasClickIntercept() {
  const canvas = document.getElementById('threeCanvas');
  if (!canvas || canvas.dataset.dsBound) return;
  canvas.dataset.dsBound = '1';
  canvas.addEventListener('click', (e) => {
    if (!dsMarkers.length) return;
    const api = window.__newAtlasApi;
    if (!api || !api.raycastObjects) return;
    const hits = api.raycastObjects(e.clientX, e.clientY, dsMarkers);
    if (hits && hits.length > 0) {
      const pt = hits[0].object?.userData?.dongshiPoint;
      if (pt) {
        e.stopImmediatePropagation();
        e.stopPropagation();
        e.preventDefault();
        activeCode = pt.code;
        renderDongshiTab().then(() => {
          const targetCard = document.querySelector(`.ds-card[data-code="${pt.code}"]`);
          targetCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    }
  }, true);
}

function initDongshiModule() {
  setupCanvasClickIntercept();
  window.__refreshDongshiTab = () => renderDongshiTab();
  window.__exitDongshiMode = () => exitDongshiMode();

  document.getElementById('btnExitDongshiMode')?.addEventListener('click', () => {
    exitDongshiMode();
    renderDongshiTab();
  });

  document.getElementById('dongshiSearchInput')?.addEventListener('input', (e) => {
    dsSearch = e.target.value || '';
    renderDongshiTab();
  });

  if (window.__newAtlasApi) {
    renderDongshiTab();
  } else {
    window.addEventListener('newatlas:ready', () => renderDongshiTab(), { once: true });
  }
}

initDongshiModule();
