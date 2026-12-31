// =========================================================================
// Persistence: Lưu hồ sơ người dùng & công đức tu tập Chùa vào localStorage
// ES Module: src/features/templePersistence.js
// =========================================================================

import { setInitialLanternCount } from './templeEnhancements.js';

const STORAGE_KEY = 'wzc_profile_stats_v1';

export function saveUserProgress() {
    try {
        const data = {
            playerName: typeof window.playerName === 'string' ? window.playerName : undefined,
            shirtColor: typeof window.playerShirtColor === 'number' ? window.playerShirtColor : undefined,
            avatarType: typeof window.playerAvatarType === 'string' ? window.playerAvatarType : undefined,
            bowCount: typeof window.bowCount === 'number' ? window.bowCount : 0,
            malaCount: typeof window.malaCount === 'number' ? window.malaCount : 0,
            woodfishCount: typeof window.woodfishCount === 'number' ? window.woodfishCount : 0,
            bellCount: typeof window.bellCount === 'number' ? window.bellCount : 0
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
}

export function initPersistence() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const saved = JSON.parse(raw);
            if (saved.playerName) {
                const inp = document.getElementById('player-name-input');
                if (inp) inp.value = saved.playerName;
                window.playerName = saved.playerName;
            }
            if (typeof saved.shirtColor === 'number') {
                const hexStr = '0x' + saved.shirtColor.toString(16).padStart(6, '0');
                const dot = document.querySelector(`.color-dot[data-color="${hexStr}"]`);
                if (dot && typeof window.selectAvatarColor === 'function') {
                    window.selectAvatarColor(dot);
                }
            }
            if (typeof saved.avatarType === 'string') {
                const pill = document.querySelector(`.mascot-pill[data-avatar="${saved.avatarType}"]`);
                if (pill && typeof window.selectAvatarType === 'function') {
                    window.selectAvatarType(pill);
                }
            }
            if (typeof saved.bowCount === 'number') {
                window.bowCount = saved.bowCount;
                const el = document.getElementById('hud-bows');
                if (el) el.textContent = String(saved.bowCount);
            }
            if (typeof saved.malaCount === 'number') {
                window.malaCount = saved.malaCount;
                const el1 = document.getElementById('hud-mala');
                const el2 = document.getElementById('modal-mala-val');
                if (el1) el1.textContent = String(saved.malaCount);
                if (el2) el2.textContent = String(saved.malaCount);
            }
            if (typeof saved.woodfishCount === 'number') {
                window.woodfishCount = saved.woodfishCount;
                const el = document.getElementById('hud-woodfish');
                if (el) el.textContent = String(saved.woodfishCount);
            }
            if (typeof saved.bellCount === 'number') {
                window.bellCount = saved.bellCount;
                const el = document.getElementById('hud-bell');
                if (el) el.textContent = String(saved.bellCount);
            }
        }
        const savedLanterns = localStorage.getItem('wzc_lanternCount');
        if (savedLanterns) setInitialLanternCount(savedLanterns);
    } catch (e) {}

    // Tự động lưu khi thực hiện hành động chùa, lần hạt hoặc đổi tên/màu
    if (typeof window.handleTempleAction === 'function') {
        const origTemple = window.handleTempleAction;
        window.handleTempleAction = function (...args) {
            const res = origTemple.apply(this, args);
            saveUserProgress();
            return res;
        };
    }
    if (typeof window.advanceMala === 'function') {
        const origMala = window.advanceMala;
        window.advanceMala = function (...args) {
            const res = origMala.apply(this, args);
            saveUserProgress();
            return res;
        };
    }
    if (typeof window.selectAvatarColor === 'function') {
        const origColor = window.selectAvatarColor;
        window.selectAvatarColor = function (...args) {
            const res = origColor.apply(this, args);
            saveUserProgress();
            return res;
        };
    }
    if (typeof window.selectAvatarType === 'function') {
        const origType = window.selectAvatarType;
        window.selectAvatarType = function (...args) {
            const res = origType.apply(this, args);
            saveUserProgress();
            return res;
        };
    }
    const nameInput = document.getElementById('player-name-input');
    if (nameInput) {
        nameInput.addEventListener('change', () => {
            const v = nameInput.value.trim();
            if (v) { window.playerName = v; saveUserProgress(); }
        });
    }
}
