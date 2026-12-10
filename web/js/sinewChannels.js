/**
 * 12 KINH CÂN 3D MODULE (十二经筋) — NewAtlas / yhoc3d
 * Thắp sáng trực tiếp chuỗi bó cơ 3D thật (177 cơ Z-Anatomy) + Điểm Cân Kết (筋结)
 */

let sinewData = [];
let anatDict = {};
let activeSinewId = null;
let activeMuscleKey = null;
let knotMeshes = [];
let savedSceneState = null;

function normKey(name) {
  return (name || '').toLowerCase().replace(/_/g, '-').replace(/^(left|right)-/, '');
}

async function ensureDataLoaded() {
  if (sinewData.length > 0) return;
  const [resSinew, resAnat] = await Promise.all([
    fetch('/data/sinew_channels.json?v=master_z92'),
    fetch('/data/anatomyDictionary.json')
  ]);
  if (resSinew.ok) sinewData = await resSinew.json();
  if (resAnat.ok) anatDict = await resAnat.json();
}

function clearKnotMarkers() {
  const api = window.__newAtlasApi;
  const scene = api?.getScene();
  if (!scene) return;
  knotMeshes.forEach((m) => scene.remove(m));
  knotMeshes = [];
}

function snapshotSceneState(api) {
  if (savedSceneState) return;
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
  savedSceneState = {
    skinOpacity: skinMat ? skinMat.opacity : 1,
    skinTransparent: skinMat ? !!skinMat.transparent : false,
    skinDepthWrite: skinMat ? skinMat.depthWrite !== false : true,
    musclesVisible: muscles ? muscles.visible : false,
    skelVisible: skel ? skel.visible : true,
    muscleStates
  };
}

export function exitSinewMode() {
  clearKnotMarkers();
  activeSinewId = null;
  activeMuscleKey = null;
  const api = window.__newAtlasApi;
  if (api && savedSceneState) {
    const skin = api.getSkin();
    if (skin) {
      skin.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material.opacity = savedSceneState.skinOpacity;
          o.material.transparent = savedSceneState.skinTransparent;
          o.material.depthWrite = savedSceneState.skinDepthWrite;
          o.material.needsUpdate = true;
        }
      });
    }
    const muscles = api.getMuscles();
    if (muscles) {
      muscles.visible = savedSceneState.musclesVisible;
      savedSceneState.muscleStates.forEach((st, obj) => {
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
    if (skel) skel.visible = savedSceneState.skelVisible;
  }
  savedSceneState = null;
  const banner = document.getElementById('sinewActiveBanner');
  if (banner) banner.style.display = 'none';
}

function applyMuscleHighlighting(api, sinew, focusMuscleKey = null) {
  const muscles = api.getMuscles();
  if (!muscles) return;
  const setKeys = new Set(sinew.muscles);
  const baseCol = api.makeColor(sinew.color || '#38bdf8');
  const focusCol = api.makeColor('#fbbf24');
  const ghostCol = api.makeColor('#475569');

  muscles.visible = true;
  muscles.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const key = normKey(obj.name);
    obj.visible = true;
    if (focusMuscleKey && key === focusMuscleKey) {
      obj.material.color.copy(focusCol);
      if (obj.material.emissive) obj.material.emissive.copy(focusCol);
      obj.material.emissiveIntensity = 0.65;
      obj.material.opacity = 1;
      obj.material.transparent = false;
      obj.material.depthWrite = true;
    } else if (setKeys.has(key)) {
      obj.material.color.copy(baseCol);
      if (obj.material.emissive) obj.material.emissive.copy(baseCol);
      obj.material.emissiveIntensity = focusMuscleKey ? 0.22 : 0.42;
      obj.material.opacity = focusMuscleKey ? 0.55 : 0.96;
      obj.material.transparent = !!focusMuscleKey;
      obj.material.depthWrite = !focusMuscleKey;
    } else {
      obj.material.color.copy(ghostCol);
      if (obj.material.emissive) obj.material.emissive.setHex(0x000000);
      obj.material.emissiveIntensity = 0;
      obj.material.opacity = 0.06;
      obj.material.transparent = true;
      obj.material.depthWrite = false;
    }
    obj.material.needsUpdate = true;
  });
}

function renderKnotMarkers(api, sinew) {
  clearKnotMarkers();
  const scene = api.getScene();
  const pts = api.getAcupoints() || [];
  const ptMap = new Map(pts.map((p) => [p.code, p]));
  if (!scene) return;

  sinew.knots.forEach((k) => {
    const pt = ptMap.get(k.code);
    if (!pt || !pt.position) return;
    const { x, y, z } = pt.position;
    const sides = Math.abs(x) < 0.005 ? [1] : [1, -1];
    sides.forEach((s) => {
      const m = api.createKnotMesh(x * s, y, z, '#f59e0b');
      scene.add(m);
      knotMeshes.push(m);
    });
  });
}

async function activateSinew(sinew) {
  const api = window.__newAtlasApi;
  if (!api) return;
  if (typeof window.__exitTriggerMode === "function") window.__exitTriggerMode();
  if (typeof window.__exitDongshiMode === "function") window.__exitDongshiMode();
  if (typeof window.__exitDermMode === "function") window.__exitDermMode();
  const loaded = await api.loadMuscles();
  if (!loaded) return;

  snapshotSceneState(api);
  activeSinewId = sinew.id;
  activeMuscleKey = null;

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

  applyMuscleHighlighting(api, sinew, null);
  renderKnotMarkers(api, sinew);

  if (sinew.camera?.target && sinew.camera?.pos) {
    api.tweenCamera(sinew.camera.target, sinew.camera.pos);
  }

  const banner = document.getElementById('sinewActiveBanner');
  if (banner) {
    banner.style.display = 'flex';
    const lbl = banner.querySelector('#sinewActiveBannerText');
    if (lbl) lbl.textContent = `Đang xem: ${sinew.name_vi} (${sinew.muscles.length} bó cơ)`;
  }
}

export async function renderSinewTab() {
  const listEl = document.getElementById('sinewChannelsList');
  const api = window.__newAtlasApi;
  if (!listEl || !api) return;

  await ensureDataLoaded();
  listEl.innerHTML = '';
  const vip = api.isVip();

  const groups = [
    { title: '🦶 6 Kinh Cân Chân (Túc Tam Dương & Túc Tam Âm)', filter: (s) => s.group.startsWith('foot') },
    { title: '✋ 6 Kinh Cân Tay (Thủ Tam Dương & Thủ Tam Âm)', filter: (s) => s.group.startsWith('hand') }
  ];

  let globalIdx = 0;
  groups.forEach((grp) => {
    const hdr = document.createElement('div');
    hdr.className = 'sinew-section-header';
    hdr.textContent = grp.title;
    listEl.appendChild(hdr);

    sinewData.filter(grp.filter).forEach((sc) => {
      const isFree = globalIdx === 0;
      const canAccess = vip || isFree;
      globalIdx += 1;

      const isExpanded = activeSinewId === sc.id;
      const card = document.createElement('div');
      card.className = `special-group-card special-accordion-card sinew-card ${isExpanded ? 'active-group' : 'collapsed'}`;
      card.dataset.id = sc.id;
      card.style.setProperty('--sinew-color', sc.color);

      const badge = !vip
        ? (isFree ? '<span class="free-trial-tag">🆓 Dùng thử</span>' : '<span class="vip-lock-tag">🔒 VIP</span>')
        : '';

      const bodyHtml = canAccess
        ? `
          <div class="sinew-train-badge">🧬 Chuỗi Tây y: <strong>${sc.anatomy_train}</strong></div>
          <div class="sinew-block">
            <div class="sinew-block-title">📜 Vận hành (Linh Khu – Kinh Cân):</div>
            <p>${sc.pathway}</p>
          </div>
          <div class="sinew-block sinew-pathology">
            <div class="sinew-block-title">🩺 Chứng bệnh Kinh Cân:</div>
            <p>${sc.pathology}</p>
          </div>
          <div class="sinew-block sinew-treatment">
            <div class="sinew-block-title">⚡ Pháp trị & Giải Cân Kết:</div>
            <p>${sc.treatment}</p>
          </div>
          <div class="sinew-block">
            <div class="sinew-block-title">🔥 Điểm Cân Kết trọng yếu (${sc.knots.length} điểm — bấm để zoom):</div>
            <div class="sinew-knots-list">
              ${sc.knots.map((k) => `
                <button type="button" class="sinew-knot-btn" data-code="${k.code}">
                  <span class="knot-dot"></span>
                  <span class="knot-main"><strong>${k.code} • ${k.label}</strong><small>${k.note}</small></span>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="sinew-block">
            <div class="sinew-block-title">💪 Chuỗi ${sc.muscles.length} bó cơ 3D thật (bấm để soi riêng 1 cơ):</div>
            <div class="sinew-muscles-wrap">
              ${sc.muscles.map((mk) => {
                const viName = anatDict[mk]?.name_vi || mk;
                const isAct = activeSinewId === sc.id && activeMuscleKey === mk;
                return `<button type="button" class="sinew-muscle-chip ${isAct ? 'active' : ''}" data-mkey="${mk}">${viName}</button>`;
              }).join('')}
            </div>
          </div>
        `
        : `
          <div class="vip-feature-gate">
            <div class="vip-gate-icon">👑</div>
            <div class="vip-gate-title">Module 12 Kinh Cân 3D Chuyên Sâu</div>
            <div class="vip-gate-desc">
              Thắp sáng trực tiếp chuỗi <strong>${sc.muscles.length} bó cơ Z-Anatomy thật</strong> của <strong>${sc.name_vi}</strong> kèm điểm Cân Kết (筋结) & đối chiếu Anatomy Trains dành riêng cho tài khoản VIP.
            </div>
            <button type="button" class="btn-unlock-feature btn-unlock-sinew-vip">
              ⭐ Mở Khóa VIP Ngay (299.000đ/Năm)
            </button>
          </div>
        `;

      card.innerHTML = `
        <div class="special-accordion-header">
          <div class="special-acc-left">
            <span class="sinew-color-dot" style="background:${sc.color};box-shadow:0 0 10px ${sc.color};"></span>
            <div class="special-acc-info">
              <div class="special-acc-title">${sc.name_vi} <span class="sinew-cn">${sc.name_cn}</span></div>
              <div class="special-acc-sub">${sc.subtitle}</div>
            </div>
          </div>
          <div class="special-acc-right">
            <span class="special-acc-count">${sc.muscles.length} cơ ${badge}</span>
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
          if (activeSinewId === sc.id) exitSinewMode();
          return;
        }
        listEl.querySelectorAll('.sinew-card').forEach((c) => {
          c.classList.remove('active-group');
          c.classList.add('collapsed');
          const arr = c.querySelector('.special-acc-arrow');
          if (arr) arr.textContent = '▸';
        });
        card.classList.remove('collapsed');
        card.classList.add('active-group');
        const arr = card.querySelector('.special-acc-arrow');
        if (arr) arr.textContent = '▾';
        if (canAccess) await activateSinew(sc);
      });

      card.querySelector('.btn-unlock-sinew-vip')?.addEventListener('click', (e) => {
        e.stopPropagation();
        api.openPricing('annual');
      });

      card.querySelectorAll('.sinew-knot-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          api.focusPoint(btn.dataset.code);
          if (window.innerWidth <= 768 && typeof window.toggleSidebar === 'function') {
            window.toggleSidebar(true);
          }
        });
      });

      card.querySelectorAll('.sinew-muscle-chip').forEach((chip) => {
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          const mk = chip.dataset.mkey;
          activeMuscleKey = activeMuscleKey === mk ? null : mk;
          card.querySelectorAll('.sinew-muscle-chip').forEach((c) =>
            c.classList.toggle('active', c.dataset.mkey === activeMuscleKey)
          );
          applyMuscleHighlighting(api, sc, activeMuscleKey);
        });
      });

      listEl.appendChild(card);
    });
  });
}

function initSinewModule() {
  window.__refreshSinewTab = () => renderSinewTab();
  window.__exitSinewMode = () => exitSinewMode();

  document.getElementById('btnExitSinewMode')?.addEventListener('click', () => {
    exitSinewMode();
    renderSinewTab();
  });

  if (window.__newAtlasApi) {
    renderSinewTab();
  } else {
    window.addEventListener('newatlas:ready', () => renderSinewTab(), { once: true });
  }
}

initSinewModule();
