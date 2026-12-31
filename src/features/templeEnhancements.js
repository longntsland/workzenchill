// =========================================================================
// Temple Enhancements: Volumetric God Rays & Floating Lotus Lanterns (Đèn Hoa Đăng)
// ES Module: src/features/templeEnhancements.js
// =========================================================================

const floatingLanterns = [];
let godRaysGroup = null;
let lanternCount = 0;
let rafId = null;

function createWishSprite(wishText) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(28, 25, 23, 0.82)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(12, 12, 488, 72, 36);
    else ctx.rect(12, 12, 488, 72);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.font = '600 22px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = wishText.length > 34 ? wishText.slice(0, 31) + '...' : wishText;
    ctx.fillText('🏮 ' + label, 256, 48);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2.4, 0.45, 1);
    sp.position.set(0, 0.65, 0);
    return sp;
}

export function initTempleGodRays() {
    if (godRaysGroup || !window.templeWorldGroup || !window.THREE) return;

    godRaysGroup = new THREE.Group();
    const rayConfigs = [
        { x: -18, y: 18, z: -26, rTop: 2.2, rBot: 7.5, h: 48, rz: -0.32, rx: 0.22, op: 0.055 },
        { x: 0,   y: 21, z: -32, rTop: 3.0, rBot: 9.5, h: 54, rz: -0.26, rx: 0.25, op: 0.065 },
        { x: 20,  y: 19, z: -24, rTop: 2.0, rBot: 6.8, h: 46, rz: -0.36, rx: 0.18, op: 0.05 }
    ];

    rayConfigs.forEach((cfg, idx) => {
        const geo = new THREE.CylinderGeometry(cfg.rTop, cfg.rBot, cfg.h, 16, 1, true);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xfff3c4,
            transparent: true,
            opacity: cfg.op,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
            fog: false
        });
        const shaft = new THREE.Mesh(geo, mat);
        shaft.position.set(cfg.x, cfg.y, cfg.z);
        shaft.rotation.set(cfg.rx, 0, cfg.rz);
        shaft.userData = { baseOpacity: cfg.op, phase: idx * 1.9 };
        godRaysGroup.add(shaft);
    });

    window.templeWorldGroup.add(godRaysGroup);
}

export function spawnLotusLantern(wishText = 'Bình an & Tĩnh tâm') {
    if (!window.templeWorldGroup || !window.THREE) return;

    const grp = new THREE.Group();
    const petalMat = new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0xbe123c,
        emissiveIntensity: 0.45,
        roughness: 0.4
    });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false });

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.04, 14), baseMat);
    grp.add(pad);

    const petalGeo = new THREE.ConeGeometry(0.08, 0.22, 6);
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const p = new THREE.Mesh(petalGeo, petalMat);
        p.position.set(Math.sin(ang) * 0.14, 0.10, Math.cos(ang) * 0.14);
        p.rotation.x = Math.cos(ang) * 0.55;
        p.rotation.z = -Math.sin(ang) * 0.55;
        grp.add(p);
    }

    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), flameMat);
    flame.position.y = 0.14;
    grp.add(flame);

    if (wishText && wishText.trim()) {
        grp.add(createWishSprite(wishText.trim()));
    }

    // Thả trên mặt hồ sen (pondZ = 28, tránh cầu đá trung tâm x ∈ [-2.6, 2.6])
    const side = Math.random() < 0.5 ? -1 : 1;
    const startX = side * (3.5 + Math.random() * 8.5);
    const startZ = 24.5 + Math.random() * 7.0;
    grp.position.set(startX, 0.14, startZ);

    window.templeWorldGroup.add(grp);
    floatingLanterns.push({
        group: grp,
        flame,
        vx: side * (0.04 + Math.random() * 0.05),
        vz: (Math.random() - 0.5) * 0.05,
        phase: Math.random() * Math.PI * 2
    });

    // Giới hạn tối đa 24 đèn hoa đăng trên mặt hồ để giữ hiệu năng mượt
    if (floatingLanterns.length > 24) {
        const oldest = floatingLanterns.shift();
        window.templeWorldGroup.remove(oldest.group);
        if (typeof window.disposeObject3D === 'function') {
            window.disposeObject3D(oldest.group);
        }
    }

    lanternCount++;
    updateLanternHUD();
    try { localStorage.setItem('wzc_lanternCount', String(lanternCount)); } catch (e) {}
}

export function setInitialLanternCount(val) {
    lanternCount = Math.max(0, parseInt(val, 10) || 0);
    updateLanternHUD();
}

function updateLanternHUD() {
    const el = document.getElementById('hud-lanterns');
    if (el) el.textContent = String(lanternCount);
}

export function openLanternModal() {
    if (window.currentMode !== 'temple') {
        if (typeof window.showToast === 'function') {
            window.showToast('🏯 Hãy sang không gian PAGODA (Chùa) để thả đèn hoa đăng lên hồ sen!');
        }
        return;
    }
    const modal = document.getElementById('lantern-modal');
    const inp = document.getElementById('lantern-wish-input');
    if (modal) modal.style.display = 'flex';
    if (inp) { inp.value = ''; inp.focus(); }
}

export function closeLanternModal() {
    const modal = document.getElementById('lantern-modal');
    if (modal) modal.style.display = 'none';
}

export function releaseLanternFromModal() {
    const inp = document.getElementById('lantern-wish-input');
    const wish = (inp ? inp.value.trim() : '') || 'Tâm an trí sáng · Mọi sự hanh thông';
    closeLanternModal();
    spawnLotusLantern(wish);
    if (typeof window.playBellSound === 'function') window.playBellSound();
    if (typeof window.showToast === 'function') {
        window.showToast(`🏮 Đã thả đèn hoa đăng cầu an: "${wish}"`);
    }
}

export function setGodRaysVisible(visible) {
    if (godRaysGroup) godRaysGroup.visible = !!visible;
}

export function startTempleEnhancementLoop() {
    if (rafId) return;
    const tick = (nowMs) => {
        rafId = requestAnimationFrame(tick);
        if (!window.templeWorldGroup || !window.templeWorldGroup.visible) return;
        const t = nowMs * 0.001;

        if (godRaysGroup && godRaysGroup.visible) {
            godRaysGroup.children.forEach(shaft => {
                const { baseOpacity, phase } = shaft.userData;
                shaft.material.opacity = baseOpacity * (0.78 + 0.22 * Math.sin(t * 0.65 + phase));
            });
        }

        for (let i = 0; i < floatingLanterns.length; i++) {
            const l = floatingLanterns[i];
            l.group.position.x += l.vx * 0.016;
            l.group.position.z += l.vz * 0.016;
            l.group.position.y = 0.14 + Math.sin(t * 2.2 + l.phase) * 0.018;
            l.group.rotation.y += 0.003;
            l.flame.scale.setScalar(0.92 + Math.sin(t * 9.0 + l.phase) * 0.12);
            // Đảo chiều nhẹ nếu trôi gần mép hồ
            if (Math.abs(l.group.position.x) > 13.0 || Math.abs(l.group.position.x) < 3.0) l.vx *= -1;
            if (l.group.position.z > 32.5 || l.group.position.z < 23.8) l.vz *= -1;
        }
    };
    rafId = requestAnimationFrame(tick);
}
