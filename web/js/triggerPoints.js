/**
 * 60 TRIGGER POINTS & REFERRED PAIN 3D MODULE (激痛点) — NewAtlas / yhoc3d
 * Thắp sáng bó cơ 3D thật + Điểm kích phát đỏ + Vùng đau lan ↔ Huyệt YHCT
 */

let tpData = [];
let activeTpId = null;
let activeRegion = 'all';
let searchQuery = '';
let tpMarkers = [];
let savedTpState = null;

const REGIONS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'head_neck', label: 'Đầu & Cổ' },
  { id: 'shoulder_arm', label: 'Vai & Tay' },
  { id: 'forearm_hand', label: 'Khuỷu & Bàn tay' },
  { id: 'back_abdomen', label: 'Lưng & Bụng' },
  { id: 'hip_thigh', label: 'Mông & Đùi' },
  { id: 'leg_foot', label: 'Gối & Chân' }
];

function normStr(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function normMeshKey(name) {
  return (name || '').toLowerCase().replace(/_/g, '-').replace(/^(left|right)-/, '');
}

async function ensureTpData() {
  if (tpData.length > 0) return;
  const res = await fetch('/data/trigger_points.json?v=master_z78');
  if (res.ok) tpData = await res.json();
}

function clearTpMarkers() {
  const scene = window.__newAtlasApi?.getScene();
  if (!scene) return;
  tpMarkers.forEach((m) => scene.remove(m));
  tpMarkers = [];
}

function snapshotTpState(api) {
  if (savedTpState) return;
  const skinMat = api.getSkinMat();
  const muscles = api.getMuscles();
  const skel = api.getSkeleton();
  const muscleStates = new Map();
  if (muscles) {
    muscles.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        muscleStates.set(obj, {
          visible: obj.visible,
          color: obj.material.color.getHex(),
          emissive: obj.material.emissive ? obj.material.emissive.getHex() : 0x000000,
          emissiveIntensity: obj.material.emissiveIntensity ?? 0,
          opacity: obj.material.opacity ?? 1,
          transparent: !!obj.material.transparent,
          depthWrite: obj.material.depthWrite !== false
        });
      }
    });
  }
  savedTpState = {
    skinOpacity: skinMat ? skinMat.opacity : 1,
    skinTransparent: skinMat ? !!skinMat.transparent : false,
    skinDepthWrite: skinMat ? skinMat.depthWrite !== false : true,
    musclesVisible: muscles ? muscles.visible : false,
    skelVisible: skel ? skel.visible : true,
    muscleStates
  };
}

export function exitTriggerMode() {
  clearTpMarkers();
  activeTpId = null;
  const api = window.__newAtlasApi;
  if (api && savedTpState) {
    const skin = api.getSkin();
    if (skin) {
      skin.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material.opacity = savedTpState.skinOpacity;
          o.material.transparent = savedTpState.skinTransparent;
          o.material.depthWrite = savedTpState.skinDepthWrite;
          o.material.needsUpdate = true;
        }
      });
    }
    const muscles = api.getMuscles();
    if (muscles) {
      muscles.visible = savedTpState.musclesVisible;
      savedTpState.muscleStates.forEach((st, obj) => {
        obj.visible = st.visible;
        if (obj.material) {
          obj.material.color.setHex(st.color);
          if (obj.material.emissive) obj.material.emissive.setHex(st.emissive);
          obj.material.emissiveIntensity = st.emissiveIntensity;
          obj.material.opacity = st.opacity;
          obj.material.transparent = st.transparent;
          obj.material.depthWrite = st.depthWrite;
          obj.material.needsUpdate = true;
        }
      });
    }
    const skel = api.getSkeleton();
    if (skel) skel.visible = savedTpState.skelVisible;
  }
  savedTpState = null;
  const banner = document.getElementById('triggerActiveBanner');
  if (banner) banner.style.display = 'none';
}

async function activateTriggerPoint(tp) {
  const api = window.__newAtlasApi;
  if (!api) return;
  if (typeof window.__exitSinewMode === 'function') window.__exitSinewMode();
  if (typeof window.__exitDongshiMode === "function") window.__exitDongshiMode();
  if (typeof window.__exitDermMode === "function") window.__exitDermMode();

  const loaded = await api.loadMuscles();
  if (!loaded) return;

  snapshotTpState(api);
  activeTpId = tp.id;

  const skin = api.getSkin();
  if (skin) {
    skin.visible = true;
    skin.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material.transparent = true;
        o.material.opacity = 0.12;
        o.material.depthWrite = false;
        o.material.needsUpdate = true;
      }
    });
  }
  const skel = api.getSkeleton();
  if (skel) skel.visible = true;

  const muscles = api.getMuscles();
  const hitCol = api.makeColor('#ff3b30');
  const hitEmissive = api.makeColor('#ff2d55');
  if (muscles) {
    muscles.visible = true;
    muscles.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const key = normMeshKey(obj.name);
      if (key === tp.muscle) {
        obj.visible = true;
        obj.material.color.copy(hitCol);
        if (obj.material.emissive) obj.material.emissive.copy(hitEmissive);
        obj.material.emissiveIntensity = 0.92;
        obj.material.opacity = 1;
        obj.material.transparent = false;
        obj.material.depthWrite = true;
        obj.material.needsUpdate = true;
      } else {
        obj.visible = false;
      }
    });
  }

  // Render Trigger Point core (red) & Referred Pain markers (orange-amber)
  clearTpMarkers();
  const scene = api.getScene();
  const pts = api.getAcupoints() || [];
  const ptMap = new Map(pts.map((p) => [p.code, p]));
  const anchorPt = ptMap.get(tp.anchor_point);

  if (scene && anchorPt?.position) {
    const { x, y, z } = anchorPt.position;
    const sides = Math.abs(x) < 0.005 ? [1] : [1, -1];
    sides.forEach((s) => {
      const m = api.createKnotMesh(x * s, y, z, '#ef4444');
      m.scale.set(1.3, 1.3, 1.3);
      scene.add(m);
      tpMarkers.push(m);
    });
    // Referred pain zone markers
    tp.referred_points.forEach((code) => {
      const rp = ptMap.get(code);
      if (!rp?.position) return;
      const rsides = Math.abs(rp.position.x) < 0.005 ? [1] : [1, -1];
      rsides.forEach((s) => {
        const rm = api.createKnotMesh(rp.position.x * s, rp.position.y, rp.position.z, '#fb923c');
        rm.scale.set(0.9, 0.9, 0.9);
        scene.add(rm);
        tpMarkers.push(rm);
      });
    });

    // Smooth camera framing facing the Trigger Point side
    const zDir = z >= -0.01 ? 1 : -1;
    const xCam = x > 0.12 ? x + 0.95 : (x < -0.12 ? x - 0.95 : 0.35);
    api.tweenCamera([x * 0.5, y, z * 0.3], [xCam, Math.min(1.65, y + 0.08), zDir * 1.45]);
  }

  const banner = document.getElementById('triggerActiveBanner');
  if (banner) {
    banner.style.display = 'flex';
    const lbl = banner.querySelector('#triggerActiveBannerText');
    if (lbl) lbl.textContent = `🎯 ${tp.muscle_vi} (${tp.anchor_point}) • ${tp.referred_points.length} vùng đau lan`;
  }
}

function renderFilterChips() {
  const bar = document.getElementById('triggerRegionBar');
  if (!bar) return;
  bar.innerHTML = REGIONS.map((r) => {
    const cnt = r.id === 'all' ? tpData.length : tpData.filter((t) => t.region === r.id).length;
    return `<button type="button" class="tp-filter-chip ${activeRegion === r.id ? 'active' : ''}" data-reg="${r.id}">${r.label} (${cnt})</button>`;
  }).join('');

  bar.querySelectorAll('.tp-filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRegion = btn.dataset.reg;
      renderTriggerTab();
    });
  });
}

export async function renderTriggerTab() {
  const listEl = document.getElementById('triggerPointsList');
  const api = window.__newAtlasApi;
  if (!listEl || !api) return;

  await ensureTpData();
  renderFilterChips();

  const vip = api.isVip();
  const q = normStr(searchQuery.trim());
  const filtered = tpData.filter((t) => {
    if (activeRegion !== 'all' && t.region !== activeRegion) return false;
    if (!q) return true;
    const hay = normStr(`${t.name_vi} ${t.muscle_vi} ${t.muscle_lat} ${t.anchor_point} ${t.pain_pattern} ${t.causes} ${t.sinew_name}`);
    return hay.includes(q);
  });

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    listEl.innerHTML = '<div class="tp-empty-state">Không tìm thấy điểm đau phù hợp. Thử từ khóa khác như: <em>đau vai, đau đầu, thần kinh tọa, khuỷu tay, gót chân...</em></div>';
    return;
  }

  const ptMap = new Map((api.getAcupoints() || []).map((p) => [p.code, p]));

  filtered.forEach((tp) => {
    const canAccess = vip || tp.free_trial;
    const isExpanded = activeTpId === tp.id;
    const card = document.createElement('div');
    card.className = `special-group-card special-accordion-card tp-card ${isExpanded ? 'active-group' : 'collapsed'}`;
    card.dataset.id = tp.id;

    const badge = !vip
      ? (tp.free_trial ? '<span class="free-trial-tag">🆓 Dùng thử</span>' : '<span class="vip-lock-tag">🔒 VIP</span>')
      : '';

    const anchorInfo = ptMap.get(tp.anchor_point);
    const anchorLabel = anchorInfo ? `${tp.anchor_point} ${anchorInfo.name_vi}` : tp.anchor_point;

    const bodyHtml = canAccess
      ? `
        <div class="tp-meta-row">
          <span class="tp-meta-pill muscle">💪 ${tp.muscle_vi}</span>
          <span class="tp-meta-pill sinew">🧬 ${tp.sinew_name}</span>
        </div>
        <div class="sinew-block sinew-pathology">
          <div class="sinew-block-title">🔥 Vùng đau lan đặc trưng (Referred Pain):</div>
          <p>${tp.pain_pattern}</p>
        </div>
        <div class="sinew-block">
          <div class="sinew-block-title">⚡ Nguyên nhân thường gặp:</div>
          <p>${tp.causes}</p>
        </div>
        <div class="sinew-block sinew-treatment">
          <div class="sinew-block-title">💉 Xử trí lâm sàng & An toàn:</div>
          <p>${tp.clinical_tip}</p>
        </div>
        <div class="sinew-block">
          <div class="sinew-block-title">🏮 Huyệt YHCT trùng khớp & Vùng đau lan (bấm để xem huyệt):</div>
          <div class="tp-points-wrap">
            <button type="button" class="tp-point-btn anchor" data-code="${tp.anchor_point}">🎯 ${anchorLabel}</button>
            ${tp.referred_points.map((code) => {
              const rp = ptMap.get(code);
              const lbl = rp ? `${code} ${rp.name_vi}` : code;
              return `<button type="button" class="tp-point-btn referred" data-code="${code}">${lbl}</button>`;
            }).join('')}
          </div>
        </div>
      `
      : `
        <div class="vip-feature-gate">
          <div class="vip-gate-icon">👑</div>
          <div class="vip-gate-title">Bản Đồ 60 Trigger Points & Đau Lan 3D</div>
          <div class="vip-gate-desc">
            Xem trực tiếp <strong>${tp.name_vi}</strong> trên bó cơ Z-Anatomy thật, bản đồ vùng đau lan (Travell &amp; Simons) và huyệt YHCT đối chiếu dành cho tài khoản VIP.
          </div>
          <button type="button" class="btn-unlock-feature btn-unlock-tp-vip">
            ⭐ Mở Khóa VIP Ngay (299.000đ/Năm)
          </button>
        </div>
      `;

    card.innerHTML = `
      <div class="special-accordion-header">
        <div class="special-acc-left">
          <span class="tp-dot-icon">🎯</span>
          <div class="special-acc-info">
            <div class="special-acc-title">${tp.name_vi}</div>
            <div class="special-acc-sub">${tp.muscle_vi} • Huyệt ${tp.anchor_point}</div>
          </div>
        </div>
        <div class="special-acc-right">
          <span class="special-acc-count">${badge}</span>
          <span class="special-acc-arrow">${isExpanded ? '▾' : '▸'}</span>
        </div>
      </div>
      <div class="special-accordion-body">${bodyHtml}</div>
    `;

    card.querySelector('.special-accordion-header').addEventListener('click', async () => {
      const alreadyOpen = card.classList.contains('active-group');
      if (alreadyOpen) {
        card.classList.remove('active-group');
        card.classList.add('collapsed');
        const arr = card.querySelector('.special-acc-arrow');
        if (arr) arr.textContent = '▸';
        if (activeTpId === tp.id) exitTriggerMode();
        return;
      }
      listEl.querySelectorAll('.tp-card').forEach((c) => {
        c.classList.remove('active-group');
        c.classList.add('collapsed');
        const arr = c.querySelector('.special-acc-arrow');
        if (arr) arr.textContent = '▸';
      });
      card.classList.remove('collapsed');
      card.classList.add('active-group');
      const arr = card.querySelector('.special-acc-arrow');
      if (arr) arr.textContent = '▾';
      if (canAccess) await activateTriggerPoint(tp);
    });

    card.querySelector('.btn-unlock-tp-vip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      api.openPricing('annual');
    });

    card.querySelectorAll('.tp-point-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        api.focusPoint(btn.dataset.code);
        if (window.innerWidth <= 768 && typeof window.toggleSidebar === 'function') {
          window.toggleSidebar(true);
        }
      });
    });

    listEl.appendChild(card);
  });
}

function initTriggerModule() {
  window.__refreshTriggerTab = () => renderTriggerTab();
  window.__exitTriggerMode = () => exitTriggerMode();

  document.getElementById('btnExitTriggerMode')?.addEventListener('click', () => {
    exitTriggerMode();
    renderTriggerTab();
  });

  document.getElementById('triggerSearchInput')?.addEventListener('input', (e) => {
    searchQuery = e.target.value || '';
    renderTriggerTab();
  });

  if (window.__newAtlasApi) {
    renderTriggerTab();
  } else {
    window.addEventListener('newatlas:ready', () => renderTriggerTab(), { once: true });
  }
}

initTriggerModule();
