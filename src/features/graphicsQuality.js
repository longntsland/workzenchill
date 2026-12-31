// =========================================================================
// Graphics Quality Presets (Cao / Trung bình / Thấp cho Mobile & Laptop)
// ES Module: src/features/graphicsQuality.js
// =========================================================================

import { setGodRaysVisible } from './templeEnhancements.js';

const PRESETS = [
    { key: 'high',   label: '🖥️ Đồ họa: Cao',        maxDpr: 2.0,  shadows: true,  particles: true,  godRays: true  },
    { key: 'medium', label: '🖥️ Đồ họa: Trung bình', maxDpr: 1.25, shadows: true,  particles: true,  godRays: false },
    { key: 'low',    label: '🖥️ Đồ họa: Thấp (Pin)', maxDpr: 1.0,  shadows: false, particles: false, godRays: false }
];

let currentIdx = 0;

export function applyGraphicsQuality(presetKey, silent = false) {
    const idx = PRESETS.findIndex(p => p.key === presetKey);
    currentIdx = idx >= 0 ? idx : 0;
    const preset = PRESETS[currentIdx];

    if (window.renderer) {
        window.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxDpr));
        window.renderer.shadowMap.enabled = preset.shadows;
        window.renderer.shadowMap.needsUpdate = true;
    }
    if (window.templeFallingPetals) {
        window.templeFallingPetals.visible = preset.particles;
    }
    if (window.musicLoungeDiscoSparkles) {
        window.musicLoungeDiscoSparkles.visible = preset.particles;
    }
    setGodRaysVisible(preset.godRays);

    const btn = document.getElementById('btn-graphics-quality');
    if (btn) btn.textContent = preset.label;

    try { localStorage.setItem('wzc_graphicsQuality', preset.key); } catch (e) {}
    if (!silent && typeof window.showToast === 'function') {
        window.showToast(`⚙️ Đã chuyển chất lượng đồ họa: ${preset.label.replace('🖥️ Đồ họa: ', '')}`);
    }
}

export function cycleGraphicsQuality() {
    const next = PRESETS[(currentIdx + 1) % PRESETS.length];
    applyGraphicsQuality(next.key, false);
}

export function initGraphicsQuality() {
    let saved = 'high';
    try {
        saved = localStorage.getItem('wzc_graphicsQuality') || (window.innerWidth <= 900 ? 'medium' : 'high');
    } catch (e) {}
    applyGraphicsQuality(saved, true);
}
