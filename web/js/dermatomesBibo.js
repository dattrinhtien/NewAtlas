/**
 * 12 BÌ BỘ (十二皮部) & 14 TIẾT ĐOẠN THẦN KINH DA (DERMATOMES) 3D — NewAtlas / yhoc3d
 * Tô màu trực tiếp lên bề mặt da 3D (human-learning.glb) bằng Vertex Colors + Normal-Aware Filtering — 0 KB model thêm, 60fps
 */

let biboList = [];
let dermList = [];
let subMode = 'bibo'; // 'bibo' | 'dermatome'
let activeId = null;
let savedSkinProps = null;
let dermMarkers = [];
let dermLabelEls = [];
let dermLabelRaf = null;

async function ensureDermData() {
  if (biboList.length > 0) return;
  const res = await fetch('/data/dermatomes_bibo.json?v=master_z88');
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
    depthWrite: m.material.depthWrite !== false,
    roughness: m.material.roughness
  }));
}

function clearDermMarkers() {
  const api = window.__newAtlasApi;
  const scene = api?.getScene();
  if (scene) {
    dermMarkers.forEach((m) => scene.remove(m));
  }
  dermMarkers = [];
  dermLabelEls.forEach((o) => o.el.remove());
  dermLabelEls = [];
  if (dermLabelRaf) {
    cancelAnimationFrame(dermLabelRaf);
    dermLabelRaf = null;
  }
}

function startDermLabelLoop() {
  if (dermLabelRaf) cancelAnimationFrame(dermLabelRaf);
  const tick = () => {
    const api = window.__newAtlasApi;
    if (!api || !api.projectToScreen || dermLabelEls.length === 0) {
      dermLabelRaf = null;
      return;
    }
    dermLabelEls.forEach((o) => {
      const p = api.projectToScreen(o.x, o.y, o.z);
      if (p && p.visible) {
        o.el.style.display = 'inline-flex';
        o.el.style.left = `${Math.round(p.x + 12)}px`;
        o.el.style.top = `${Math.round(p.y - 12)}px`;
      } else {
        o.el.style.display = 'none';
      }
    });
    dermLabelRaf = requestAnimationFrame(tick);
  };
  dermLabelRaf = requestAnimationFrame(tick);
}

function spawnDermPointMarkers(api, item) {
  clearDermMarkers();
  const scene = api?.getScene();
  if (!scene || !item?.points?.length) return;
  const ptMap = new Map((api.getAcupoints() || []).map((p) => [p.code, p]));
  const vp = document.getElementById('canvasContainer');

  item.points.forEach((code) => {
    const pt = ptMap.get(code);
    if (!pt || !pt.position) return;
    const { x, y, z } = pt.position;
    const sides = Math.abs(x) < 0.005 ? [1] : [1, -1];
    sides.forEach((s) => {
      const m = api.createKnotMesh(x * s, y, z, '#facc15');
      m.scale.set(0.95, 0.95, 0.95);
      m.userData.dermCode = code;
      scene.add(m);
      dermMarkers.push(m);
      if (s === 1 && vp) {
        const el = document.createElement('div');
        el.className = 'ds-3d-label';
        el.style.pointerEvents = 'auto';
        el.style.cursor = 'pointer';
        el.style.borderColor = item.color || '#facc15';
        el.innerHTML = `<span class="ds-3d-code" style="background:${item.color || '#facc15'};color:#0f172a;">${code}</span><span>${pt.name_vi || code}</span>`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          highlightDermMarker(code);
          api.focusPoint(code);
        });
        vp.appendChild(el);
        dermLabelEls.push({ el, x: x * s, y, z, code });
      }
    });
  });
  if (dermLabelEls.length > 0) startDermLabelLoop();
}

function highlightDermMarker(code) {
  dermMarkers.forEach((m) => {
    const isHit = m.userData.dermCode === code;
    m.scale.set(isHit ? 1.55 : 0.95, isHit ? 1.55 : 0.95, isHit ? 1.55 : 0.95);
  });
  dermLabelEls.forEach((o) => {
    o.el.style.boxShadow = o.code === code ? '0 0 14px rgba(250,204,21,0.85)' : '';
  });
}

export function exitDermatomeMode() {
  activeId = null;
  clearDermMarkers();
  const api = window.__newAtlasApi;
  if (api && savedSkinProps) {
    savedSkinProps.forEach((st) => {
      st.mesh.material.color.setHex(st.colorHex);
      st.mesh.material.vertexColors = st.vertexColors;
      st.mesh.material.opacity = st.opacity;
      st.mesh.material.transparent = st.transparent;
      st.mesh.material.depthWrite = st.depthWrite;
      if (typeof st.roughness === 'number') st.mesh.material.roughness = st.roughness;
      st.mesh.material.needsUpdate = true;
    });
  }
  savedSkinProps = null;
  const banner = document.getElementById('dermActiveBanner');
  if (banner) banner.style.display = 'none';
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distToSegment(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const abLen2 = abx * abx + aby * aby + abz * abz;
  let t = abLen2 > 1e-8 ? (apx * abx + apy * aby + apz * abz) / abLen2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + abx * t - px;
  const cy = ay + aby * t - py;
  const cz = az + abz * t - pz;
  return Math.sqrt(cx * cx + cy * cy + cz * cz);
}

function paintSkinVertices(api, hexColor, testFn) {
  if (typeof window.__exitSinewMode === 'function') window.__exitSinewMode();
  if (typeof window.__exitTriggerMode === 'function') window.__exitTriggerMode();
  if (typeof window.__exitDongshiMode === 'function') window.__exitDongshiMode();

  snapshotSkin(api);
  const skin = api.getSkin();
  if (skin) skin.visible = true;

  // Nền da trung tính tối ấm (#47433f) giúp mọi vùng màu (xanh dương, cyan, vàng, cam, đỏ, tím) bật sáng rõ nét như bản đồ giải phẫu chuẩn!
  const baseCol = api.makeColor('#47433f');
  const hiCol = api.makeColor(hexColor || '#00d4ff');
  const meshes = getSkinMeshes(api);

  meshes.forEach((mesh) => {
    mesh.updateMatrixWorld(true);
    const pos = mesh.geometry.attributes.position;
    if (!pos) return;
    const norm = mesh.geometry.attributes.normal;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const e = mesh.matrixWorld.elements;

    for (let i = 0; i < count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
      const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
      const wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
      const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];

      let wnx = 0, wny = 0, wnz = 0;
      if (norm) {
        const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
        wnx = e[0] * nx + e[4] * ny + e[8] * nz;
        wny = e[1] * nx + e[5] * ny + e[9] * nz;
        wnz = e[2] * nx + e[6] * ny + e[10] * nz;
        const nLen = Math.sqrt(wnx * wnx + wny * wny + wnz * wnz) || 1;
        wnx /= nLen; wny /= nLen; wnz /= nLen;
      }

      const w = testFn(wx, wy, wz, wnx, wny, wnz); // 0..1 blend weight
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
    if (typeof mesh.material.roughness === 'number') mesh.material.roughness = 0.72;
    mesh.material.needsUpdate = true;
  });
}

function activateBibo(item) {
  const api = window.__newAtlasApi;
  if (!api) return;
  clearDermMarkers();
  const pts = (api.getAcupoints() || []).filter((p) => p.channel_id === item.channel_id);
  const coords = pts.map((p) => [Math.abs(p.position.x), p.position.y, p.position.z]);

  // Nối các huyệt liên tiếp cùng kinh (< 0.24m) thành dải liên tục thay vì chấm rời rạc
  const segs = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i], b = coords[i + 1];
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
    if (dx * dx + dy * dy + dz * dz < 0.24 * 0.24) {
      segs.push([a[0], a[1], a[2], b[0], b[1], b[2]]);
    }
  }

  paintSkinVertices(api, item.color, (wx, wy, wz) => {
    const ax = Math.abs(wx);
    let minD = 999;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const d = distToSegment(ax, wy, wz, s[0], s[1], s[2], s[3], s[4], s[5]);
      if (d < minD) minD = d;
    }
    for (let i = 0; i < coords.length; i++) {
      const dx = ax - coords[i][0], dy = wy - coords[i][1], dz = wz - coords[i][2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < minD) minD = d;
    }
    const r = (wy < 0.14 || ax > 0.23) ? 0.036 : 0.056;
    if (minD >= r) return 0;
    return smoothstep(0, 0.42, 1 - minD / r);
  });

  activeId = item.id;
  spawnDermPointMarkers(api, item);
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
  const z = item.zone;

  paintSkinVertices(api, item.color, (wx, wy, wz, wnx, wny, wnz) => {
    const ax = Math.abs(wx);
    const outX = wx >= 0 ? wnx : -wnx;

    if (z.minX !== undefined && ax < z.minX - 0.015) return 0;
    if (z.maxX !== undefined && ax > z.maxX + 0.015) return 0;
    if (z.minY !== undefined && wy < z.minY - 0.015) return 0;
    if (z.maxY !== undefined && wy > z.maxY + 0.015) return 0;

    let mask = 1;
    if (z.minX !== undefined) mask *= smoothstep(z.minX - 0.015, z.minX + 0.012, ax);
    if (z.maxX !== undefined) mask *= smoothstep(z.maxX + 0.015, z.maxX - 0.012, ax);
    if (z.minY !== undefined) mask *= smoothstep(z.minY - 0.015, z.minY + 0.012, wy);
    if (z.maxY !== undefined) mask *= smoothstep(z.maxY + 0.015, z.maxY - 0.012, wy);
    if (z.minOutX !== undefined) mask *= smoothstep(z.minOutX - 0.18, z.minOutX + 0.15, outX);
    if (z.minNz !== undefined) mask *= smoothstep(z.minNz - 0.18, z.minNz + 0.15, wnz);
    if (z.maxNz !== undefined) mask *= smoothstep(z.maxNz + 0.18, z.maxNz - 0.15, wnz);
    if (mask <= 0.001) return 0;

    let w = 0;
    if (z.type === 'band') {
      const yCenter = z.yBase + (z.zSlope || 0) * wz;
      const dy = Math.abs(wy - yCenter);
      const feather = 0.018;
      if (dy < z.halfH + feather) {
        w = smoothstep(z.halfH + feather, z.halfH - 0.008, dy);
      }
    } else if (z.type === 'segments') {
      const segs = z.segs || [];
      for (let i = 0; i < segs.length; i++) {
        const [a, b, r] = segs[i];
        const d = distToSegment(ax, wy, wz, a[0], a[1], a[2], b[0], b[1], b[2]);
        if (d < r) {
          const sw = smoothstep(0, 0.36, 1 - d / r);
          if (sw > w) w = sw;
        }
      }
    }
    return w * mask;
  });

  activeId = item.id;
  spawnDermPointMarkers(api, item);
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
  const ptMap = new Map((api.getAcupoints() || []).map((p) => [p.code, p]));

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
      : `<span class="derm-root-pill" style="background:${item.color};color:#0f172a;">${item.root}</span> ${item.region}`;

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
              ${item.points.map((c) => {
                const pt = ptMap.get(c);
                const lbl = pt?.name_vi ? `${c} • ${pt.name_vi}` : c;
                return `<button type="button" class="tp-point-btn referred" data-code="${c}">🎯 ${lbl}</button>`;
              }).join('')}
            </div>
          </div>
        `)
      : `
        <div class="vip-feature-gate">
          <div class="vip-gate-icon">👑</div>
          <div class="vip-gate-title">Bản Đồ 12 Bì Bộ &amp; 15 Tiết Đoạn TK Da Tiêu Biểu 3D</div>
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
        highlightDermMarker(btn.dataset.code);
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
