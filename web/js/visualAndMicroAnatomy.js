/**
 * NÂNG CẤP CHẤT LƯỢNG ĐỒ HỌA SINH HỌC PBR (0 KB tải thêm — 60fps)
 * - Lớp Da: tông da ấm lì tự nhiên, khử bóng nhựa
 * - 177 Bó Cơ: Triplanar Muscle Fiber Shader tạo vân thớ cơ dọc sinh học
 * - 136 Tạng Phủ: phân tách màu sắc & độ bóng ẩm sinh học theo từng tạng
 */

function enhanceSkinMaterial(api) {
  const skin = api.getSkin();
  if (!skin || skin.userData.__pbrUpgraded) return;
  skin.userData.__pbrUpgraded = true;
  skin.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = o.material;
    if (m.color && !m.vertexColors) m.color.set('#d2a286');
    if (typeof m.roughness === 'number') m.roughness = 0.74;
    if (typeof m.metalness === 'number') m.metalness = 0.0;
    m.needsUpdate = true;
  });
}

function enhanceMusclesMaterial(muscles) {
  if (!muscles || muscles.userData.__pbrUpgraded) return;
  muscles.userData.__pbrUpgraded = true;
  muscles.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = o.material;
    if (typeof m.roughness === 'number') m.roughness = 0.56;
    if (typeof m.metalness === 'number') m.metalness = 0.04;
    if (!m.userData.__fiberShader && typeof m.onBeforeCompile === 'function') {
      m.userData.__fiberShader = true;
      const prevCompile = m.onBeforeCompile;
      m.onBeforeCompile = (shader, renderer) => {
        if (typeof prevCompile === 'function') prevCompile(shader, renderer);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vFiberPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFiberPos = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vFiberPos;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float f1 = sin(vFiberPos.x * 290.0 + sin(vFiberPos.y * 26.0) * 1.6) * 0.5 + 0.5;
            float f2 = sin(vFiberPos.z * 260.0 + cos(vFiberPos.y * 22.0) * 1.4) * 0.5 + 0.5;
            float f3 = sin((vFiberPos.x + vFiberPos.z) * 520.0) * 0.5 + 0.5;
            float fiber = mix(0.76, 1.15, (f1 * 0.45 + f2 * 0.35 + f3 * 0.20));
            float redness = clamp((diffuseColor.r - diffuseColor.g) * 2.6, 0.0, 1.0);
            diffuseColor.rgb *= mix(1.0, fiber, redness * 0.92);`
          );
      };
      m.customProgramCacheKey = () => 'vian-muscle-fiber-v2';
      m.needsUpdate = true;
    }
  });
}

function enhanceOrgansMaterial(organs) {
  if (!organs || organs.userData.__pbrUpgraded) return;
  organs.userData.__pbrUpgraded = true;
  organs.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const nm = (o.name || '').toLowerCase();
    const m = o.material;
    if (nm.includes('liver') || nm.includes('segment of liver')) {
      m.color.set('#7d2b29'); m.roughness = 0.28; m.metalness = 0.05;
    } else if (nm.includes('gallbladder') || nm.includes('bile')) {
      m.color.set('#3e6e3c'); m.roughness = 0.34; m.metalness = 0.04;
    } else if (nm.includes('lung') || nm.includes('pleura')) {
      m.color.set('#d18287'); m.roughness = 0.76; m.metalness = 0.0;
    } else if (nm.includes('valve') || nm.includes('leaflet')) {
      m.color.set('#eadfc9'); m.roughness = 0.38; m.metalness = 0.02;
    } else if (nm.includes('atrium') || nm.includes('ventricle') || nm.includes('papillary')) {
      m.color.set('#9e252d'); m.roughness = 0.40; m.metalness = 0.06;
    } else if (nm.includes('kidney') || nm.includes('suprarenal')) {
      m.color.set('#803235'); m.roughness = 0.36; m.metalness = 0.04;
    } else if (nm.includes('omentum') || nm.includes('mesocolon') || nm.includes('meso-appendix') || nm.includes('taenia')) {
      m.color.set('#e0bd82'); m.roughness = 0.56; m.metalness = 0.0;
    } else if (nm.includes('stomach') || nm.includes('colon') || nm.includes('duodenum') || nm.includes('jejunum') || nm.includes('oesophagus') || nm.includes('appendix')) {
      m.color.set('#d48375'); m.roughness = 0.44; m.metalness = 0.02;
    } else if (nm.includes('pancreas') || nm.includes('thyroid') || nm.includes('parotid') || nm.includes('submandibular')) {
      m.color.set('#d9a47c'); m.roughness = 0.60; m.metalness = 0.0;
    } else if (nm.includes('trachea') || nm.includes('bronchus') || nm.includes('epiglottis')) {
      m.color.set('#d8c7bd'); m.roughness = 0.54; m.metalness = 0.0;
    } else if (nm.includes('tongue') || nm.includes('pharynx') || nm.includes('palate')) {
      m.color.set('#c96b70'); m.roughness = 0.48; m.metalness = 0.02;
    }
    m.needsUpdate = true;
  });
}

function watchAndUpgradeModels() {
  const api = window.__newAtlasApi;
  if (!api) return;
  enhanceSkinMaterial(api);
  const m = api.getMuscles();
  if (m) enhanceMusclesMaterial(m);
  const org = api.getOrgans();
  if (org) enhanceOrgansMaterial(org);
}

function initVisualMaterials() {
  const boot = () => {
    watchAndUpgradeModels();
    let ticks = 0;
    const iv = setInterval(() => {
      watchAndUpgradeModels();
      if (++ticks > 15) clearInterval(iv);
    }, 1500);
    document.addEventListener('click', () => setTimeout(watchAndUpgradeModels, 500), { passive: true });
  };
  if (window.__newAtlasApi) boot();
  else window.addEventListener('newatlas:ready', boot, { once: true });
}

initVisualMaterials();
