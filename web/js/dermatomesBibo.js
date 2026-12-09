/**
 * 12 BÌ BỘ (十二皮部) & 14 TIẾT ĐOẠN THẦN KINH DA (DERMATOMES) 3D — NewAtlas / yhoc3d
 * Tô màu trực tiếp lên bề mặt da 3D (human-learning.glb) bằng Vertex Colors — 0 KB model thêm, 60fps
 */

let biboList = [];
let dermList = [];
let subMode = 'bibo'; // 'bibo' | 'dermatome'
let activeId = null;
let savedSkinProps = null;

async function ensureDermData() {
  if (biboList.length > 0) return;
  const res = await fetch('/data/dermatomes_bibo.json?v=master_z83');
  if (res.ok) {
    const json = await res.json();
    biboList = json.bibo || [];
    dermList = json.dermatomes || [];
  }
}

function getSkinMeshes(api) {
  const skin = api?.getSkin();
  const out = [];
  if (!skin) return out;
  skin.traverse((o) => {
    if (o.isMesh && o.geometry && o.material) out.push(o);
  });
  return out;
}

function snapshotSkin(api) {
  if (savedSkinProps) return;
  const meshes = getSkinMeshes(api);
  savedSkinProps = meshes.map((m) => ({
    mesh: m,
    colorHex: m.material.color.getHex(),
    vertexColors: !!m.material.vertexColors,
    opacity: m.material.opacity ?? 1,
    transparent: !!m.material.transparent,
    depthWrite: m.material.depthWrite !== false
  }));
}

export function exitDermatomeMode() {
  activeId = null;
  const api = window.__newAtlasApi;
  if (api && savedSkinProps) {
    savedSkinProps.forEach((st) => {
      st.mesh.material.color.setHex(st.colorHex);
      st.mesh.material.vertexColors = st.vertexColors;
      st.mesh.material.opacity = st.opacity;
      st.mesh.material.transparent = st.transparent;
      st.mesh.material.depthWrite = st.depthWrite;
      st.mesh.material.needsUpdate = true;
    });
  }
  savedSkinProps = null;
  const banner = document.getElementById('dermActiveBanner');
  if (banner) banner.style.display = 'none';
}

function paintSkinVertices(api, hexColor, testFn) {
  if (typeof window.__exitSinewMode === 'function') window.__exitSinewMode();
  if (typeof window.__exitTriggerMode === 'function') window.__exitTriggerMode();
  if (typeof window.__exitDongshiMode === 'function') window.__exitDongshiMode();

  snapshotSkin(api);
  const skin = api.getSkin();
  if (skin) skin.visible = true;

  const baseCol = api.makeColor('#9aa5b4');
  const hiCol = api.makeColor(hexColor || '#38bdf8');
  const meshes = getSkinMeshes(api);

  meshes.forEach((mesh) => {
    mesh.updateMatrixWorld(true);
    const pos = mesh.geometry.attributes.position;
    if (!pos) return;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const mw = mesh.matrixWorld;
    const e = mw.elements;

    for (let i = 0; i < count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
      const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
      const wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
      const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
      const w = testFn(wx, wy, wz); // 0..1 blend weight
      const k = i * 3;
      colors[k]     = baseCol.r + (hiCol.r - baseCol.r) * w;
      colors[k + 1] = baseCol.g + (hiCol.g - baseCol.g) * w;
      colors[k + 2] = baseCol.b + (hiCol.b - baseCol.b) * w;
    }

    mesh.geometry.setAttribute('color', api.createBufferAttr(colors, 3));
    mesh.material.color.setHex(0xffffff);
    mesh.material.vertexColors = true;
    mesh.material.transparent = false;
    mesh.material.opacity = 1;
    mesh.material.depthWrite = true;
    mesh.material.needsUpdate = true;
  });
}

function activateBibo(item) {
  const api = window.__newAtlasApi;
  if (!api) return;
  const pts = (api.getAcupoints() || []).filter((p) => p.channel_id === item.channel_id);
  const coords = pts.map((p) => [Math.abs(p.position.x), p.position.y, p.position.z]);

  paintSkinVertices(api, item.color, (wx, wy, wz) => {
    const ax = Math.abs(wx);
    let minD2 = 999;
    for (let i = 0; i < coords.length; i++) {
      const dx = ax - coords[i][0];
      const dy = wy - coords[i][1];
      const dz = wz - coords[i][2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    const r = wy < 0.14 || ax > 0.25 ? 0.038 : 0.062;
    const d = Math.sqrt(minD2);
    if (d >= r) return 0;
    const t = 1 - d / r;
    return Math.min(1, t * t * 1.65);
  });

  activeId = item.id;
  if (item.camera) api.tweenCamera(item.camera.target, item.camera.pos);
  const banner = document.getElementById('dermActiveBanner');
  if (banner) {
    banner.style.display = 'flex';
    const lbl = banner.querySelector('#dermActiveBannerText');
    if (lbl) lbl.textContent = `🧬 ${item.name_vi} (${item.classic_name})`;
  }
}

function activateDermatome(item) {
  const api = window.__newAtlasApi;
  if (!api) return;
  const b = item.box;
  const feather = 0.018;

  paintSkinVertices(api, item.color, (wx, wy, wz) => {
    const ax = Math.abs(wx);
    const dx = Math.max(b.minX - ax, 0, ax - b.maxX);
    const dy = Math.max(b.minY - wy, 0, wy - b.maxY);
    const dz = Math.max(b.minZ - wz, 0, wz - b.maxZ);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= feather) return 0;
    return 1 - d / feather;
  });

  activeId = item.id;
  if (item.camera) api.tweenCamera(item.camera.target, item.camera.pos);
  const banner = document.getElementById('dermActiveBanner');
  if (banner) {
    banner.style.display = 'flex';
    const lbl = banner.querySelector('#dermActiveBannerText');
    if (lbl) lbl.textContent = `⚡ Rễ ${item.root} — ${item.region}`;
  }
}

export async function renderDermatomeTab() {
  const listEl = document.getElementById('dermListContainer');
  const api = window.__newAtlasApi;
  if (!listEl || !api) return;

  await ensureDermData();
  const vip = api.isVip();

  document.querySelectorAll('.derm-mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === subMode);
  });

  listEl.innerHTML = '';
  const items = subMode === 'bibo' ? biboList : dermList;

  items.forEach((item) => {
    const canAccess = vip || item.free_trial;
    const isExpanded = activeId === item.id;
    const card = document.createElement('div');
    card.className = `special-group-card special-accordion-card sinew-card ${isExpanded ? 'active-group' : 'collapsed'}`;
    card.style.setProperty('--sinew-color', item.color);

    const badge = !vip
      ? (item.free_trial ? '<span class="free-trial-tag">🆓 Dùng thử</span>' : '<span class="vip-lock-tag">🔒 VIP</span>')
      : '';

    const titleHtml = subMode === 'bibo'
      ? `${item.name_vi} <span class="sinew-cn">${item.name_cn}</span>`
      : `<span class="derm-root-pill" style="background:${item.color};">${item.root}</span> ${item.region}`;

    const subHtml = subMode === 'bibo' ? `${item.classic_name} • ${item.zone_desc.slice(0, 56)}...` : item.disc;

    const bodyHtml = canAccess
      ? (subMode === 'bibo'
        ? `
          <div class="sinew-block"><div class="sinew-block-title">🗺️ Phạm vi phân bố da:</div><p>${item.zone_desc}</p></div>
          <div class="sinew-block sinew-pathology"><div class="sinew-block-title">🩺 Biểu hiện bệnh lý Bì Bộ:</div><p>${item.clinical}</p></div>
          <div class="sinew-block sinew-treatment"><div class="sinew-block-title">🔥 Ngoại trị (Cạo gió / Giác hơi / Cứu):</div><p>${item.therapy}</p></div>
        `
        : `
          <div class="sinew-block"><div class="sinew-block-title">🦴 Mốc đĩa đệm chèn ép:</div><p><strong>${item.disc}</strong> — ${item.territory}</p></div>
          <div class="sinew-block sinew-pathology"><div class="sinew-block-title">⚡ Yếu cơ &amp; Phản xạ gân xương:</div><p>${item.motor_reflex}</p></div>
          <div class="sinew-block sinew-treatment"><div class="sinew-block-title">🏮 Đối chiếu Kinh Lạc &amp; Huyệt YHCT:</div><p>${item.tcm_map}</p>
            <div class="tp-points-wrap" style="margin-top:6px;">
              ${item.points.map((c) => `<button type="button" class="tp-point-btn referred" data-code="${c}">🎯 ${c}</button>`).join('')}
            </div>
          </div>
        `)
      : `
        <div class="vip-feature-gate">
          <div class="vip-gate-icon">👑</div>
          <div class="vip-gate-title">Bản Đồ 12 Bì Bộ &amp; 14 Tiết Đoạn TK Da 3D</div>
          <div class="vip-gate-desc">Tô màu trực tiếp vùng da 3D chuẩn Z-Anatomy cho <strong>${subMode === 'bibo' ? item.name_vi : `Rễ ${item.root} (${item.region})`}</strong> dành cho tài khoản VIP.</div>
          <button type="button" class="btn-unlock-feature btn-unlock-derm-vip">⭐ Mở Khóa VIP Ngay (299.000đ/Năm)</button>
        </div>
      `;

    card.innerHTML = `
      <div class="special-accordion-header">
        <div class="special-acc-left">
          <span class="sinew-color-dot" style="background:${item.color};box-shadow:0 0 10px ${item.color};"></span>
          <div class="special-acc-info">
            <div class="special-acc-title">${titleHtml}</div>
            <div class="special-acc-sub">${subHtml}</div>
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
        if (activeId === item.id) exitDermatomeMode();
        return;
      }
      listEl.querySelectorAll('.special-accordion-card').forEach((c) => {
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
        subMode === 'bibo' ? activateBibo(item) : activateDermatome(item);
      }
    });

    card.querySelector('.btn-unlock-derm-vip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      api.openPricing('annual');
    });

    card.querySelectorAll('.tp-point-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        api.focusPoint(btn.dataset.code);
      });
    });

    listEl.appendChild(card);
  });
}

function initDermModule() {
  window.__refreshDermTab = () => renderDermatomeTab();
  window.__exitDermMode = () => exitDermatomeMode();

  document.querySelectorAll('.derm-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      subMode = btn.dataset.mode;
      exitDermatomeMode();
      renderDermatomeTab();
    });
  });

  document.getElementById('btnExitDermMode')?.addEventListener('click', () => {
    exitDermatomeMode();
    renderDermatomeTab();
  });

  if (window.__newAtlasApi) {
    renderDermatomeTab();
  } else {
    window.addEventListener('newatlas:ready', () => renderDermatomeTab(), { once: true });
  }
}

initDermModule();
