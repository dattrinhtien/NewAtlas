/**
 * KỲ KINH BÁT MẠCH (8 Mạch: Nhâm, Đốc + 6 Kỳ Kinh đa nhánh chuẩn Linh Khu / Tố Vấn)
 * Gộp trực tiếp vào Tab "Kinh Lạc" — NewAtlas / yhoc3d
 */

let evData = [];
let activeExtraId = null;
let extraMeshes = [];
let extraLabelEls = [];
let extraRaf = null;
let cachedSkinVerts = null;

function getSkinVerts(skinObj) {
  if (cachedSkinVerts) return cachedSkinVerts;
  if (!skinObj) return null;
  const pts = [];
  skinObj.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    o.updateMatrixWorld(true);
    const pos = o.geometry.attributes.position;
    const nrm = o.geometry.attributes.normal;
    const e = o.matrixWorld.elements;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
      const wx = e[0]*lx + e[4]*ly + e[8]*lz + e[12];
      const wy = e[1]*lx + e[5]*ly + e[9]*lz + e[13];
      const wz = e[2]*lx + e[6]*ly + e[10]*lz + e[14];
      let wnx = 0, wny = 0, wnz = 0;
      if (nrm) {
        const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
        wnx = e[0]*nx + e[4]*ny + e[8]*nz;
        wny = e[1]*nx + e[5]*ny + e[9]*nz;
        wnz = e[2]*nx + e[6]*ny + e[10]*nz;
        const nl = Math.hypot(wnx, wny, wnz) || 1;
        wnx /= nl; wny /= nl; wnz /= nl;
      }
      pts.push(wx, wy, wz, wnx, wny, wnz);
    }
  });
  cachedSkinVerts = new Float32Array(pts);
  return cachedSkinVerts;
}

function snapPathToSkin(rawPts, skinObj, offset = 0.0055) {
  const sv = getSkinVerts(skinObj);
  if (!sv || sv.length === 0 || rawPts.length < 2) return rawPts;
  const n = sv.length;
  const snapOne = (px, py, pz) => {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < n; i += 6) {
      const dx = sv[i] - px, dy = sv[i+1] - py, dz = sv[i+2] - pz;
      const d2 = dx*dx + dy*dy + dz*dz;
      if (d2 < bd) { bd = d2; bi = i; }
    }
    return [sv[bi] + sv[bi+3]*offset, sv[bi+1] + sv[bi+4]*offset, sv[bi+2] + sv[bi+5]*offset];
  };
  const out = [];
  const pushUnique = (pt) => {
    if (!out.length) { out.push(pt); return; }
    const prev = out[out.length - 1];
    if (Math.hypot(pt[0]-prev[0], pt[1]-prev[1], pt[2]-prev[2]) >= 0.006) out.push(pt);
  };
  for (let i = 0; i < rawPts.length - 1; i++) {
    const a = rawPts[i], b = rawPts[i+1];
    const dist = Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.012)));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      pushUnique(snapOne(a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t));
    }
  }
  const last = rawPts[rawPts.length - 1];
  pushUnique(snapOne(last[0], last[1], last[2]));
  return out.length >= 2 ? out : rawPts;
}

async function ensureExtraData() {
  if (evData.length > 0) return;
  const res = await fetch('/data/extra_meridians.json?v=master_z100');
  if (res.ok) {
    const j = await res.json();
    evData = j.extra_vessels || [];
  }
}

function clearExtra3D() {
  const api = window.__newAtlasApi;
  const scene = api?.getScene();
  if (scene) extraMeshes.forEach((m) => scene.remove(m));
  extraMeshes = [];
  extraLabelEls.forEach((o) => o.el.remove());
  extraLabelEls = [];
  if (extraRaf) {
    cancelAnimationFrame(extraRaf);
    extraRaf = null;
  }
}

export function exitExtraMeridians() {
  activeExtraId = null;
  clearExtra3D();
}

function startExtraLabelLoop() {
  if (extraRaf) cancelAnimationFrame(extraRaf);
  const tick = () => {
    const api = window.__newAtlasApi;
    if (!api || !api.projectToScreen || extraLabelEls.length === 0) {
      extraRaf = null;
      return;
    }
    extraLabelEls.forEach((o) => {
      const p = api.projectToScreen(o.x, o.y, o.z);
      if (p) {
        o.el.style.display = 'inline-flex';
        o.el.style.left = `${Math.round(p.x + 11)}px`;
        o.el.style.top = `${Math.round(p.y - 11)}px`;
      } else {
        o.el.style.display = 'none';
      }
    });
    extraRaf = requestAnimationFrame(tick);
  };
  extraRaf = requestAnimationFrame(tick);
}

function renderExtraVessel3D(api, ev) {
  if (typeof window.__exitSinewMode === 'function') window.__exitSinewMode();
  if (typeof window.__exitTriggerMode === 'function') window.__exitTriggerMode();
  if (typeof window.__exitDongshiMode === 'function') window.__exitDongshiMode();
  if (typeof window.__exitDermMode === 'function') window.__exitDermMode();
  clearExtra3D();

  const scene = api.getScene();
  const ptMap = new Map((api.getAcupoints() || []).map((p) => [p.code, p]));
  const vp = document.getElementById('canvasContainer');
  const branches = ev.branches || [{ type: 'main', points: ev.points || [] }];
  const labelCodes = ev.label_points || [ev.master_point];
  if (!scene) return;

  const addedLabels = new Set();
  const addedKnots = new Set();

  branches.forEach((br) => {
    const isMain = br.type !== 'sub';
    const validPts = (br.points || []).map((c) => ptMap.get(c)).filter((p) => p && p.position);
    if (!validPts.length) return;

    const isMidlineOnly = validPts.every((p) => Math.abs(p.position.x) < 0.008);
    const sides = isMidlineOnly ? [1] : [1, -1];

    sides.forEach((s) => {
      const pathPts = validPts.map((p) => [
        Math.abs(p.position.x) < 0.005 ? 0 : Math.abs(p.position.x) * s,
        p.position.y,
        p.position.z
      ]);
      if (pathPts.length >= 2 && api.createCurveTube) {
        const snappedPts = snapPathToSkin(pathPts, api.getSkin(), isMain ? 0.0058 : 0.0044);
        const tube = api.createCurveTube(snappedPts, isMain ? 0.0045 : 0.0029, ev.color, isMain ? 0.94 : 0.60);
        scene.add(tube);
        extraMeshes.push(tube);
      }

      validPts.forEach((p, idx) => {
        const px = pathPts[idx][0], py = pathPts[idx][1], pz = pathPts[idx][2];
        const knotKey = `${p.code}_${px >= 0 ? 1 : -1}`;
        const isKey = labelCodes.includes(p.code);
        if (!addedKnots.has(knotKey) && isKey) {
          addedKnots.add(knotKey);
          const km = api.createKnotMesh(px, py, pz, '#facc15');
          km.scale.set(1.05, 1.05, 1.05);
          scene.add(km);
          extraMeshes.push(km);
        }

        if (s === 1 && isKey && vp && !addedLabels.has(p.code)) {
          addedLabels.add(p.code);
          const el = document.createElement('div');
          el.className = 'ds-3d-label';
          el.style.pointerEvents = 'auto';
          el.style.cursor = 'pointer';
          el.style.borderColor = ev.color;
          el.innerHTML = `<span class="ds-3d-code" style="background:${ev.color};color:#0f172a;">${p.code}</span><span>${p.name_vi || p.code}</span>`;
          el.addEventListener('click', (evClick) => {
            evClick.stopPropagation();
            evClick.preventDefault();
            api.focusPoint(p.code);
          });
          vp.appendChild(el);
          extraLabelEls.push({ el, x: px, y: py, z: pz });
        }
      });
    });
  });

  if (extraLabelEls.length > 0) startExtraLabelLoop();

  // Camera framing: bao quát toàn thân cho Mạch Xung / Kiều / Duy, cận eo cho Đới Mạch
  if (ev.id === 'ev_dai') {
    api.tweenCamera([0, 0.98, 0], [0.55, 1.06, 1.55]);
  } else {
    api.tweenCamera([0, 0.95, 0], [0.42, 1.05, 2.55]);
  }
}

async function renderExtraVesselsSection() {
  const api = window.__newAtlasApi;
  const tab = document.getElementById('tabMeridians');
  if (!tab || !api) return;

  await ensureExtraData();
  let wrap = document.getElementById('extraVesselsMergedSection');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'extraVesselsMergedSection';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(148,163,184,0.22);';
    tab.appendChild(wrap);
  }

  const vip = api.isVip();
  const ptMap = new Map((api.getAcupoints() || []).map((p) => [p.code, p]));
  const ptLbl = (c) => {
    const p = ptMap.get(c);
    return p?.name_vi ? `${c} • ${p.name_vi}` : c;
  };

  const mainList = document.getElementById('meridianList');
  if (mainList && !document.getElementById('main12Heading')) {
    const h12 = document.createElement('div');
    h12.id = 'main12Heading';
    h12.style.cssText = 'font-size:11px;font-weight:800;color:#94a3b8;letter-spacing:0.4px;text-transform:uppercase;padding:2px 2px 6px;';
    h12.textContent = '🌊 12 Chính Kinh';
    mainList.parentElement.insertBefore(h12, mainList);
  }

  const cvCard = (mainList && mainList.querySelector('.meridian-card[data-id="CV"]')) || wrap.querySelector('.meridian-card[data-id="CV"]');
  const gvCard = (mainList && mainList.querySelector('.meridian-card[data-id="GV"]')) || wrap.querySelector('.meridian-card[data-id="GV"]');

  wrap.innerHTML = `<div style="font-size:11px;font-weight:800;color:#7dd3fc;letter-spacing:0.4px;text-transform:uppercase;padding:0 2px;">☯️ Kỳ Kinh Bát Mạch (8 Mạch)</div>`;
  if (cvCard) wrap.appendChild(cvCard);
  if (gvCard) wrap.appendChild(gvCard);

  evData.forEach((ev) => {
    const canAccess = vip || ev.free_trial;
    const isExp = activeExtraId === ev.id;
    const card = document.createElement('div');
    card.className = `special-group-card special-accordion-card sinew-card ${isExp ? 'active-group' : 'collapsed'}`;
    card.style.setProperty('--sinew-color', ev.color);
    const badge = !vip ? (ev.free_trial ? '<span class="free-trial-tag">🆓 Dùng thử</span>' : '<span class="vip-lock-tag">🔒 VIP</span>') : '';
    const branchListHtml = (ev.branches || []).map((b) =>
      `<div style="font-size:11px;margin-top:3px;color:${b.type === 'sub' ? '#94a3b8' : '#e2e8f0'};">${b.type === 'sub' ? '┄' : '━'} ${b.label}</div>`
    ).join('');

    const bodyHtml = canAccess
      ? `
        <div class="sinew-block"><div class="sinew-block-title">🗺️ Phân nhánh Lộ trình 3D (${(ev.branches || []).length} nhánh):</div><p>${ev.pathway}</p>${branchListHtml}</div>
        <div class="sinew-block sinew-pathology"><div class="sinew-block-title">🩺 Chứng bệnh chủ trị:</div><p>${ev.clinical}</p></div>
        <div class="sinew-block sinew-treatment"><div class="sinew-block-title">☯️ Bát Mạch Giao Hội &amp; Huyệt trọng yếu:</div><p>${ev.treatment}</p>
          <div class="tp-points-wrap" style="margin-top:6px;">
            <button type="button" class="tp-point-btn anchor" data-code="${ev.master_point}">🔑 Mở: ${ptLbl(ev.master_point)}</button>
            <button type="button" class="tp-point-btn referred" data-code="${ev.coupled_point}">🔗 Phối: ${ptLbl(ev.coupled_point)}</button>
          </div>
        </div>
      `
      : `<div class="vip-feature-gate"><div class="vip-gate-icon">👑</div><div class="vip-gate-title">Kỳ Kinh Bát Mạch 3D</div><div class="vip-gate-desc">Mở khóa lộ trình đa nhánh 3D của <strong>${ev.name_vi}</strong> dành cho tài khoản VIP.</div><button type="button" class="btn-unlock-feature btn-unlock-ev">⭐ Mở Khóa VIP (299k/Năm)</button></div>`;

    card.innerHTML = `
      <div class="special-accordion-header">
        <div class="special-acc-left">
          <span class="sinew-color-dot" style="background:${ev.color};box-shadow:0 0 10px ${ev.color};"></span>
          <div class="special-acc-info">
            <div class="special-acc-title">${ev.name_vi} <span class="sinew-cn">${ev.name_cn}</span></div>
            <div class="special-acc-sub">Huyệt mở: ${ptLbl(ev.master_point)} ⇄ ${ptLbl(ev.coupled_point)}</div>
          </div>
        </div>
        <div class="special-acc-right"><span class="special-acc-count">${badge}</span><span class="special-acc-arrow">${isExp ? '▾' : '▸'}</span></div>
      </div>
      <div class="special-accordion-body">${bodyHtml}</div>
    `;

    card.querySelector('.special-accordion-header').addEventListener('click', () => {
      const open = card.classList.contains('active-group');
      if (open) {
        card.classList.replace('active-group', 'collapsed');
        card.querySelector('.special-acc-arrow').textContent = '▸';
        if (activeExtraId === ev.id) exitExtraMeridians();
        return;
      }
      wrap.querySelectorAll('.special-accordion-card').forEach((c) => {
        c.classList.remove('active-group'); c.classList.add('collapsed');
        const a = c.querySelector('.special-acc-arrow'); if (a) a.textContent = '▸';
      });
      card.classList.replace('collapsed', 'active-group');
      card.querySelector('.special-acc-arrow').textContent = '▾';
      if (canAccess) {
        activeExtraId = ev.id;
        renderExtraVessel3D(api, ev);
      }
    });

    card.querySelectorAll('.tp-point-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); api.focusPoint(btn.dataset.code); });
    });
    card.querySelector('.btn-unlock-ev')?.addEventListener('click', (e) => { e.stopPropagation(); api.openPricing('annual'); });
    wrap.appendChild(card);
  });
}

function initExtraMeridians() {
  window.__exitExtraMeridians = () => exitExtraMeridians();
  window.__refreshExtraMeridians = () => renderExtraVesselsSection();
  if (window.__newAtlasApi) renderExtraVesselsSection();
  else window.addEventListener('newatlas:ready', () => renderExtraVesselsSection(), { once: true });
}

initExtraMeridians();
