// =========================================================================
// WorkZenChill ES Module Entry Point — Feature Orchestrator
// ES Module: src/main.js
// =========================================================================

import {
    initTempleGodRays,
    openLanternModal,
    closeLanternModal,
    releaseLanternFromModal,
    startTempleEnhancementLoop
} from './features/templeEnhancements.js';
import { initGraphicsQuality, cycleGraphicsQuality } from './features/graphicsQuality.js';
import { initPersistence } from './features/templePersistence.js';
import { initVoiceAndChatUX, togglePushToTalkMode } from './features/voiceAndChatUX.js';

window.WorkZenFeatures = {
    openLanternModal,
    closeLanternModal,
    releaseLanternFromModal,
    cycleGraphicsQuality,
    togglePushToTalkMode
};

function syncLanternButtonVisibility() {
    const btn = document.getElementById('btn-lantern-wish');
    if (btn) {
        btn.style.display = (window.currentMode === 'temple') ? 'inline-flex' : 'none';
    }
}

function bootstrapEnhancements() {
    initPersistence();
    initVoiceAndChatUX();

    // Đợi initEngine() hoàn tất tạo scene & templeWorldGroup
    const waitReady = () => {
        if (window.renderer && window.templeWorldGroup) {
            initTempleGodRays();
            initGraphicsQuality();
            startTempleEnhancementLoop();
            syncLanternButtonVisibility();

            // Cập nhật hiển thị nút Thả Đèn Hoa Đăng mỗi lần chuyển không gian
            if (typeof window.setWorldMode === 'function') {
                const origSetWorld = window.setWorldMode;
                window.setWorldMode = function (...args) {
                    const res = origSetWorld.apply(this, args);
                    syncLanternButtonVisibility();
                    return res;
                };
            }
            return;
        }
        setTimeout(waitReady, 120);
    };
    waitReady();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapEnhancements);
} else {
    bootstrapEnhancements();
}
