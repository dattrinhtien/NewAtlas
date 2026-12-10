/**
 * 6 KỲ KINH BÁT MẠCH (Ngoài Nhâm – Đốc) 3D — Gộp trực tiếp vào cuối Tab "Kinh Lạc"
 * (Bỏ 15 Lạc Mạch vì đã có 12 Nguyên & 15 Lạc trong tab Đặc Hiệu)
 */

let evData = [];
let activeExtraId = null;
let extraMeshes = [];
let extraLabelEls = [];
let extraRaf = null;

async function ensureExtraData() {
  if (evData.length > 0) return;
  const res = await fetch('/data/extra_meridians.json?v=master_z95');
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

function render3DPath(api, codes, color, labelCodes) {
  if (typeof window.__exitSinewMode === 'function') window.__exitSinewMode();
  if (typeof window.__exitTriggerMode === 'function') window.__exitTriggerMode();
  if (typeof window.__exitDongshiMode === 'function') window.__exitDongshiMode();
  if (typeof window.__exitDermMode === 'function') window.__exitDermMode();
  if (typeof window.__exitMicroAnatomyMode === 'function') window.__exitMicroAnatomyMode();
  clearExtra3D();

  const scene = api.getScene();
  const ptMap = new Map((api.getAcupoints() || []).map((p) => [p.code, p]));
  const vp = document.getElementById('canvasContainer');
  const validPts = codes.map((c) => ptMap.get(c)).filter((p) => p && p.position);
  if (!scene || !validPts.length) return;

  [1, -1].forEach((s) => {
    const pathPts = validPts.map((p) => [
      Math.abs(p.position.x) < 0.005 ? 0 : Math.abs(p.position.x) * s,
      p.position.y,
      p.position.z
    ]);
    if (pathPts.length >= 2 && api.createCurveTube) {
      const tube = api.createCurveTube(pathPts, 0.0046, color, 0.92);
      scene.add(tube);
      extraMeshes.push(tube);
    }
    validPts.forEach((p, idx) => {
      const px = pathPts[idx][0], py = pathPts[idx][1], pz = pathPts[idx][2];
      const isKey = labelCodes.includes(p.code);
      const km = api.createKnotMesh(px, py, pz, isKey ? '#facc15' : color);
      km.scale.set(isKey ? 1.1 : 0.72, isKey ? 1.1 : 0.72, isKey ? 1.1 : 0.72);
      scene.add(km);
      extraMeshes.push(km);

      if (s === 1 && isKey && vp) {
        const el = document.createElement('div');
        el.className = 'ds-3d-label';
        el.style.pointerEvents = 'auto';
        el.style.cursor = 'pointer';
        el.style.borderColor = color;
        el.innerHTML = `<span class="ds-3d-code" style="background:${color};color:#0f172a;">${p.code}</span><span>${p.name_vi || p.code}</span>`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          api.focusPoint(p.code);
        });
        vp.appendChild(el);
        extraLabelEls.push({ el, x: px, y: py, z: pz });
      }
    });
  });

  if (extraLabelEls.length > 0) startExtraLabelLoop();

  const mid = validPts[Math.floor(validPts.length / 2)].position;
  const zDir = mid.z >= -0.02 ? 1 : -1;
  api.tweenCamera([0, mid.y, 0], [0.35, Math.min(1.6, mid.y + 0.08), zDir * 2.15]);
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

  wrap.innerHTML = `<div style="font-size:11px;font-weight:800;color:#7dd3fc;letter-spacing:0.4px;text-transform:uppercase;padding:0 2px;">☯️ Kỳ Kinh Bát Mạch (8 Mạch)</div>`;

  // Di chuyển nguyên vẹn 2 thẻ Mạch Nhâm (CV) & Mạch Đốc (GV) từ danh sách 14 kinh xuống đầu nhóm Kỳ Kinh Bát Mạch
  if (mainList) {
    ['CV', 'GV'].forEach((code) => {
      const cardEl = mainList.querySelector(`.meridian-card[data-id="${code}"]`) || document.querySelector(`#extraVesselsMergedSection .meridian-card[data-id="${code}"]`);
      if (cardEl) wrap.appendChild(cardEl);
    });
  }

  evData.forEach((ev) => {
    const canAccess = vip || ev.free_trial;
    const isExp = activeExtraId === ev.id;
    const card = document.createElement('div');
    card.className = `special-group-card special-accordion-card sinew-card ${isExp ? 'active-group' : 'collapsed'}`;
    card.style.setProperty('--sinew-color', ev.color);
    const badge = !vip ? (ev.free_trial ? '<span class="free-trial-tag">🆓 Dùng thử</span>' : '<span class="vip-lock-tag">🔒 VIP</span>') : '';

    const bodyHtml = canAccess
      ? `
        <div class="sinew-block"><div class="sinew-block-title">🗺️ Lộ trình Kỳ Kinh 3D:</div><p>${ev.pathway}</p></div>
        <div class="sinew-block sinew-pathology"><div class="sinew-block-title">🩺 Chứng bệnh chủ trị:</div><p>${ev.clinical}</p></div>
        <div class="sinew-block sinew-treatment"><div class="sinew-block-title">☯️ Bát Mạch Giao Hội &amp; Huyệt trọng yếu:</div><p>${ev.treatment}</p>
          <div class="tp-points-wrap" style="margin-top:6px;">
            <button type="button" class="tp-point-btn anchor" data-code="${ev.master_point}">🔑 Mở: ${ptLbl(ev.master_point)}</button>
            <button type="button" class="tp-point-btn referred" data-code="${ev.coupled_point}">🔗 Phối: ${ptLbl(ev.coupled_point)}</button>
          </div>
        </div>
      `
      : `<div class="vip-feature-gate"><div class="vip-gate-icon">👑</div><div class="vip-gate-title">Kỳ Kinh Bát Mạch 3D</div><div class="vip-gate-desc">Mở khóa lộ trình 3D của <strong>${ev.name_vi}</strong> dành cho tài khoản VIP.</div><button type="button" class="btn-unlock-feature btn-unlock-ev">⭐ Mở Khóa VIP (299k/Năm)</button></div>`;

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
        const labels = [ev.master_point, ev.points[0], ev.points[ev.points.length - 1]];
        render3DPath(api, ev.points, ev.color, labels);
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
