// =========================================================================
// Zen & Chill Mascot Avatars (Mèo Công Sở, Cáo Chill, Gấu Trúc Thiền, ZenBot)
// Dynamic 2D CanvasTexture Expressions, Wagging Tail, Auto Zen Robe & Full Motion
// Module: src/avatar/humanoid.js
// =========================================================================

const MASCOT_PELVIS_Y = 0.62;
const TEMPLE_ROBE_HEX = 0x5c7084;
const TEMPLE_PANTS_HEX = 0x455668;
const VALID_AVATAR_TYPES = ['cat', 'fox', 'panda', 'bot'];

function normalizeAvatarType(type) {
    return VALID_AVATAR_TYPES.includes(type) ? type : 'cat';
}

function createNameTagSprite(name, role) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const isHost = (role === 'host');
    ctx.fillStyle = isHost ? 'rgba(120, 53, 15, 0.92)' : 'rgba(15, 23, 42, 0.88)';
    drawRoundRect(ctx, 16, 20, 480, 88, 44); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = isHost ? '#fbbf24' : '#38bdf8'; ctx.stroke();
    ctx.font = '800 33px "Be Vietnam Pro", sans-serif'; ctx.fillStyle = isHost ? '#fef08a' : '#f8fafc';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((isHost ? '👑 ' : '👤 ') + name, 256, 64);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat); sprite.scale.set(1.8, 0.45, 1); sprite.position.set(0, 0.98, 0);
    return { sprite, canvas, ctx, tex };
}

function updatePlayerNameTag() {
    if (!playerRig || !playerRig.nameTag) return;
    const { ctx, tex } = playerRig.nameTag; ctx.clearRect(0, 0, 512, 128);
    const isHost = (playerRole === 'host');
    ctx.fillStyle = isHost ? 'rgba(120, 53, 15, 0.92)' : 'rgba(15, 23, 42, 0.88)';
    drawRoundRect(ctx, 16, 20, 480, 88, 44); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = isHost ? '#fbbf24' : '#38bdf8'; ctx.stroke();
    ctx.font = '800 33px "Be Vietnam Pro", sans-serif'; ctx.fillStyle = isHost ? '#fef08a' : '#f8fafc';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((isHost ? '👑 ' : '👤 ') + playerName + ' (Bạn)', 256, 64);
    tex.needsUpdate = true;
}

function showChatBubble(rig, text) {
    if (!rig || !rig.root) return;
    const safeStr = String(text ?? '').trim();
    if (!safeStr) return;

    if (!rig.chatBubbleData) {
        const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
        const ctx = canvas.getContext('2d');
        const tex = new THREE.CanvasTexture(canvas);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(2.8, 1.4, 1);
        sprite.position.set(0, 2.22, 0);
        sprite.visible = false;
        rig.root.add(sprite);
        rig.chatBubbleData = { canvas, ctx, tex, mat, sprite };
        rig.chatBubble = sprite;
    }

    const { canvas, ctx, tex, sprite } = rig.chatBubbleData;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    drawRoundRect(ctx, 30, 20, 452, 160, 24); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#38bdf8'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(236, 180); ctx.lineTo(256, 210); ctx.lineTo(276, 180); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'; ctx.fillRect(238, 176, 36, 6);
    ctx.fillStyle = '#0f172a'; ctx.font = '700 30px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    const words = safeStr.split(/\s+/);
    let line = '', lines = [];
    for (let n = 0; n < words.length; n++) {
        let word = words[n];
        while (ctx.measureText(word).width > 410 && word.length > 1) {
            let cut = word.length - 1;
            while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > 410) cut--;
            if (line) { lines.push(line.trim()); line = ''; }
            lines.push(word.slice(0, cut));
            word = word.slice(cut);
        }
        const testLine = line ? (line + ' ' + word) : word;
        if (ctx.measureText(testLine).width > 410 && line) {
            lines.push(line.trim());
            line = word;
        } else {
            line = testLine;
        }
    }
    if (line) lines.push(line.trim());
    if (lines.length > 3) {
        lines = lines.slice(0, 3);
        lines[2] = lines[2].slice(0, Math.max(1, lines[2].length - 3)) + '...';
    }
    const startY = 100 - (lines.length - 1) * 20;
    lines.forEach((l, i) => { ctx.fillText(l, 256, startY + i * 40); });

    tex.needsUpdate = true;
    rig.chatBubbleActive = true;
    sprite.visible = !(rig === playerRig && cameraViewMode === '1st');

    if (rig.chatTimer) clearTimeout(rig.chatTimer);
    rig.chatTimer = setTimeout(() => {
        rig.chatBubbleActive = false;
        if (rig.chatBubble) rig.chatBubble.visible = false;
        rig.chatTimer = null;
    }, 6000);
}

// ================= VẼ KHUÔN MẶT BIỂU CẢM 2D SẮC NÉT (CANVAS TEXTURE) =================
function drawMascotFaceCanvas(ctx, type, expr) {
    const w = 512, h = 256;
    ctx.clearRect(0, 0, w, h);

    if (type === 'bot') {
        // Màn hình LED tối của Robot
        ctx.fillStyle = '#090d16';
        drawRoundRect(ctx, 18, 18, w - 36, h - 36, 42);
        ctx.fill();
        ctx.strokeStyle = expr === 'zen' ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 8;
        ctx.stroke();

        ctx.strokeStyle = expr === 'zen' ? '#fde047' : '#38bdf8';
        ctx.fillStyle = expr === 'zen' ? '#fde047' : '#7dd3fc';
        ctx.lineCap = 'round';
        ctx.shadowColor = expr === 'zen' ? '#f59e0b' : '#0ea5e9';
        ctx.shadowBlur = 16;

        if (expr === 'zen' || expr === 'blink') {
            ctx.lineWidth = 14;
            [-110, 110].forEach(ox => {
                ctx.beginPath();
                ctx.moveTo(256 + ox - 36, 116);
                ctx.quadraticCurveTo(256 + ox, 134, 256 + ox + 36, 116);
                ctx.stroke();
            });
        } else if (expr === 'happy') {
            ctx.lineWidth = 14;
            [-110, 110].forEach(ox => {
                ctx.beginPath();
                ctx.moveTo(256 + ox - 36, 128);
                ctx.quadraticCurveTo(256 + ox, 86, 256 + ox + 36, 128);
                ctx.stroke();
            });
        } else {
            [-110, 110].forEach(ox => {
                drawRoundRect(ctx, 256 + ox - 30, 82, 60, 66, 22);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(256 + ox - 10, 102, 10, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#7dd3fc';
            });
        }
        // Miệng pixel / nụ cười LED
        ctx.lineWidth = 10;
        ctx.beginPath();
        if (expr === 'happy') {
            ctx.arc(256, 168, 34, 0.1 * Math.PI, 0.9 * Math.PI);
        } else if (expr === 'zen') {
            ctx.moveTo(226, 178); ctx.quadraticCurveTo(256, 192, 286, 178);
        } else {
            ctx.moveTo(222, 178); ctx.quadraticCurveTo(256, 196, 290, 178);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Pin cà phê nhỏ góc trên phải màn hình Robot
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(422, 38, 34, 14);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.strokeRect(418, 34, 48, 22);
        return;
    }

    // Mèo / Cáo / Gấu Trúc
    // Mảng quầng mắt đen đặc trưng cho Gấu Trúc
    if (type === 'panda') {
        ctx.fillStyle = '#18181b';
        [-92, 92].forEach((ox, idx) => {
            ctx.save();
            ctx.translate(256 + ox, 118);
            ctx.rotate(idx === 0 ? -0.22 : 0.22);
            ctx.beginPath();
            ctx.ellipse(0, 0, 48, 38, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });
    }

    // Mảng má kem cho Cáo
    if (type === 'fox') {
        ctx.fillStyle = '#fff7ed';
        ctx.beginPath();
        ctx.ellipse(256, 186, 168, 66, 0, Math.PI, Math.PI * 2);
        ctx.fill();
    }

    // Má hồng dễ thương
    ctx.fillStyle = type === 'panda' ? 'rgba(251, 113, 133, 0.42)' : 'rgba(244, 114, 182, 0.36)';
    [-142, 142].forEach(ox => {
        ctx.beginPath();
        ctx.ellipse(256 + ox, 162, 28, 16, 0, 0, Math.PI * 2);
        ctx.fill();
    });

    // Đôi mắt
    const eyeY = 114;
    const eyeOffsets = [-92, 92];
    if (expr === 'zen' || expr === 'blink') {
        ctx.strokeStyle = type === 'panda' ? '#f8fafc' : '#1e1b18';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        eyeOffsets.forEach(ox => {
            ctx.beginPath();
            ctx.arc(256 + ox, eyeY - 4, 24, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
        });
    } else if (expr === 'happy') {
        ctx.strokeStyle = type === 'panda' ? '#f8fafc' : '#1e1b18';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        eyeOffsets.forEach(ox => {
            ctx.beginPath();
            ctx.arc(256 + ox, eyeY + 12, 24, 1.15 * Math.PI, 1.85 * Math.PI);
            ctx.stroke();
        });
    } else {
        eyeOffsets.forEach(ox => {
            // Tròng trắng nhẹ cho Panda để nổi trên nền đen
            if (type === 'panda') {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(256 + ox, eyeY, 24, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = '#181412';
            ctx.beginPath();
            ctx.arc(256 + ox, eyeY, type === 'panda' ? 17 : 23, 0, Math.PI * 2);
            ctx.fill();

            // Đốm sáng long lanh
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(256 + ox - 7, eyeY - 7, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(256 + ox + 7, eyeY + 6, 3.8, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // Mũi nhỏ
    ctx.fillStyle = type === 'cat' ? '#fb7185' : '#1e1b18';
    ctx.beginPath();
    ctx.moveTo(256 - 14, 150);
    ctx.lineTo(256 + 14, 150);
    ctx.lineTo(256, 166);
    ctx.closePath();
    ctx.fill();

    // Miệng ":3" đáng yêu
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(256 - 14, 174, 14, 0.05 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256 + 14, 174, 14, 0.1 * Math.PI, 0.95 * Math.PI);
    ctx.stroke();

    // Râu mèo / cáo
    if (type === 'cat' || type === 'fox') {
        ctx.strokeStyle = 'rgba(30, 27, 24, 0.45)';
        ctx.lineWidth = 4.5;
        [-1, 1].forEach(side => {
            [-10, 8].forEach(dy => {
                ctx.beginPath();
                ctx.moveTo(256 + side * 124, 158 + dy);
                ctx.lineTo(256 + side * 188, 152 + dy * 1.4);
                ctx.stroke();
            });
        });
    }
}

function updateMascotFaceExpression(rig, expr) {
    if (!rig || !rig.faceCtx || !rig.faceTex) return;
    if (rig.lastFaceExpr === expr) return;
    rig.lastFaceExpr = expr;
    drawMascotFaceCanvas(rig.faceCtx, rig.avatarType, expr);
    rig.faceTex.needsUpdate = true;
}

function createSmoothLimbSegment(rTop, rBot, length, mat, hideList) {
    const group = new THREE.Group();
    const cylLen = Math.max(0.01, length);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, cylLen, 20, 1, false), mat);
    cyl.position.y = -cylLen * 0.5;
    cyl.castShadow = true;
    cyl.receiveShadow = true;

    const topCap = new THREE.Mesh(new THREE.SphereGeometry(rTop, 16, 12), mat);
    topCap.position.y = 0;
    topCap.castShadow = true;

    const botCap = new THREE.Mesh(new THREE.SphereGeometry(rBot, 16, 12), mat);
    botCap.position.y = -cylLen;
    botCap.castShadow = true;

    group.add(cyl, topCap, botCap);
    if (hideList) hideList.push(cyl, topCap, botCap);
    return group;
}

let sharedBlobShadowTex = null;
function getBlobShadowTexture() {
    if (sharedBlobShadowTex) return sharedBlobShadowTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.26)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    sharedBlobShadowTex = new THREE.CanvasTexture(c);
    sharedBlobShadowTex.userData = { shared: true };
    sharedBlobShadowTex.needsUpdate = true;
    return sharedBlobShadowTex;
}

let sharedSparkleSpriteTex = null;
function getSparkleSpriteTexture() {
    if (sharedSparkleSpriteTex) return sharedSparkleSpriteTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 255, 240, 1.0)');
    g.addColorStop(0.22, 'rgba(255, 165, 50, 0.92)');
    g.addColorStop(0.55, 'rgba(255, 75, 10, 0.45)');
    g.addColorStop(1, 'rgba(255, 40, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 42; i++) {
        const ang = (i * 2.39996);
        const r = 14 + (i % 7) * 6.2;
        const px = 64 + Math.cos(ang) * r;
        const py = 64 + Math.sin(ang) * r;
        ctx.fillStyle = (i % 2 === 0) ? 'rgba(255, 240, 180, 0.95)' : 'rgba(255, 120, 30, 0.9)';
        ctx.beginPath();
        ctx.arc(px, py, (i % 3 === 0) ? 2.2 : 1.4, 0, Math.PI * 2);
        ctx.fill();
    }
    sharedSparkleSpriteTex = new THREE.CanvasTexture(c);
    sharedSparkleSpriteTex.userData = { shared: true };
    sharedSparkleSpriteTex.needsUpdate = true;
    return sharedSparkleSpriteTex;
}

const SPECIES_PALETTES = {
    cat:   { fur: 0xfdf6e9, earOuter: 0xfde6c4, earInner: 0xfda4af, tailTip: 0xf59e0b },
    fox:   { fur: 0xea580c, earOuter: 0xea580c, earInner: 0x292524, tailTip: 0xfff7ed },
    panda: { fur: 0xf8fafc, earOuter: 0x18181b, earInner: 0x27272a, tailTip: 0x18181b },
    bot:   { fur: 0x334155, earOuter: 0x38bdf8, earInner: 0x0ea5e9, tailTip: 0x38bdf8 }
};

function createArticulatedHumanoid(config = {}) {
    const avatarType = normalizeAvatarType(config.avatarType);
    const pal = SPECIES_PALETTES[avatarType];
    const root = new THREE.Group();
    const baseShirtHex = config.shirtColor || 0x2563eb;
    const basePantsHex = config.pantsColor || 0x1e293b;

    const furMat = new THREE.MeshStandardMaterial({ color: pal.fur, roughness: avatarType === 'bot' ? 0.32 : 0.72, metalness: avatarType === 'bot' ? 0.45 : 0.03 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: pal.earInner, roughness: 0.65 });
    const earOuterMat = new THREE.MeshStandardMaterial({ color: pal.earOuter, roughness: 0.7 });
    const tailTipMat = new THREE.MeshStandardMaterial({ color: pal.tailTip, roughness: 0.65 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: baseShirtHex, roughness: 0.56, metalness: 0.05 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: basePantsHex, roughness: 0.72, metalness: 0.03 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.08 });
    const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
    const collarWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    const robeTrimMat = new THREE.MeshStandardMaterial({ color: 0x3b4d5e, roughness: 0.75 });
    const beadMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.42, metalness: 0.08 });

    const firstPersonHideList = [];
    const modernOutfitParts = [];
    const templeOutfitParts = [];

    // 0. Đĩa bóng đổ tròn mềm dưới chân
    const blobShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.96),
        new THREE.MeshBasicMaterial({
            map: getBlobShadowTexture(),
            transparent: true,
            depthWrite: false,
            fog: false
        })
    );
    blobShadow.rotation.x = -Math.PI / 2;
    blobShadow.position.y = 0.012;
    root.add(blobShadow);
    firstPersonHideList.push(blobShadow);

    // 1. KHUNG CHẬU (Pelvis: y = 0.62m)
    const pelvis = new THREE.Group();
    pelvis.position.set(0, MASCOT_PELVIS_Y, 0);
    root.add(pelvis);

    const pelvisMesh = new THREE.Mesh(new THREE.SphereGeometry(0.155, 22, 16), pantsMat);
    pelvisMesh.scale.set(1.12, 0.78, 0.88);
    pelvisMesh.castShadow = true;
    pelvis.add(pelvisMesh);
    firstPersonHideList.push(pelvisMesh);

    // Đuôi linh vật (Mèo / Cáo / Gấu Trúc) biết vẫy khi đi hoặc nhảy!
    let tailPivot = null;
    if (avatarType !== 'bot') {
        tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.02, -0.14);
        pelvis.add(tailPivot);
        firstPersonHideList.push(tailPivot);

        if (avatarType === 'panda') {
            const puffTail = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), tailTipMat);
            puffTail.position.set(0, 0.02, -0.04);
            tailPivot.add(puffTail);
        } else {
            const tailLen = avatarType === 'fox' ? 0.42 : 0.36;
            const tailR = avatarType === 'fox' ? 0.072 : 0.044;
            const tailBody = new THREE.Mesh(new THREE.CylinderGeometry(tailR * 0.65, tailR, tailLen, 14), furMat);
            tailBody.rotation.x = -Math.PI * 0.36;
            tailBody.position.set(0, 0.12, -0.14);
            tailBody.castShadow = true;
            const tailTip = new THREE.Mesh(new THREE.SphereGeometry(tailR * 0.95, 14, 12), tailTipMat);
            tailTip.position.set(0, 0.22, -0.28);
            tailPivot.add(tailBody, tailTip);
        }
    }

    // Vạt dưới Áo Tràng Lam khi vào Chùa
    const robeSkirtGroup = new THREE.Group();
    const robeSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.245, 0.36, 22, 1, false), shirtMat);
    robeSkirt.scale.set(1.08, 1.0, 0.88);
    robeSkirt.position.y = -0.12;
    robeSkirt.castShadow = true;
    const robeHem = new THREE.Mesh(new THREE.CylinderGeometry(0.242, 0.248, 0.032, 22, 1, false), robeTrimMat);
    robeHem.scale.set(1.08, 1.0, 0.88);
    robeHem.position.y = -0.29;
    robeSkirtGroup.add(robeSkirt, robeHem);
    robeSkirtGroup.visible = false;
    pelvis.add(robeSkirtGroup);
    templeOutfitParts.push(robeSkirtGroup);
    firstPersonHideList.push(robeSkirtGroup);

    // 2. THÂN TRÊN (Torso gọn xinh kiểu Vinyl Toy)
    const torso = new THREE.Group();
    torso.position.set(0, 0.04, 0);
    pelvis.add(torso);

    const torsoH = 0.34;
    const chestBody = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.156, torsoH, 24, 1, false), shirtMat);
    chestBody.scale.set(1.08, 1.0, 0.84);
    chestBody.position.set(0, torsoH * 0.5, 0);
    chestBody.castShadow = true;
    chestBody.receiveShadow = true;

    const chestTopDome = new THREE.Mesh(new THREE.SphereGeometry(0.162, 22, 14), shirtMat);
    chestTopDome.scale.set(1.08, 0.45, 0.84);
    chestTopDome.position.set(0, torsoH, 0);
    chestTopDome.castShadow = true;
    torso.add(chestBody, chestTopDome);
    firstPersonHideList.push(chestBody, chestTopDome);

    // Trang phục công sở hiện đại (Cổ áo sơ mi + Cà vạt cho thú, Lõi phát sáng cho Bot)
    const modernTorsoDetail = new THREE.Group();
    if (avatarType === 'bot') {
        const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 10, 20), earOuterMat);
        coreRing.position.set(0, torsoH * 0.58, 0.136);
        const coreDot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
        coreDot.position.set(0, torsoH * 0.58, 0.138);
        modernTorsoDetail.add(coreRing, coreDot);
    } else {
        const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.045, 0.025), collarWhiteMat);
        collarL.position.set(-0.042, torsoH + 0.01, 0.118);
        collarL.rotation.z = -0.35;
        const collarR = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.045, 0.025), collarWhiteMat);
        collarR.position.set(0.042, torsoH + 0.01, 0.118);
        collarR.rotation.z = 0.35;
        const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.025), tieMat);
        tieKnot.position.set(0, torsoH - 0.005, 0.132);
        const tieBody = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18, 4), tieMat);
        tieBody.position.set(0, torsoH - 0.11, 0.134);
        tieBody.rotation.x = Math.PI;
        tieBody.rotation.y = Math.PI / 4;
        tieBody.scale.set(1, 1, 0.35);
        modernTorsoDetail.add(collarL, collarR, tieKnot, tieBody);
    }
    torso.add(modernTorsoDetail);
    modernOutfitParts.push(modernTorsoDetail);
    firstPersonHideList.push(modernTorsoDetail);

    // Chi tiết Áo Tràng Lam + Chuỗi Tràng Hạt khi vào Chùa
    const templeTorsoDetail = new THREE.Group();
    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.022), robeTrimMat);
    lapelL.position.set(-0.036, torsoH - 0.07, 0.128);
    lapelL.rotation.z = -0.36;
    const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.022), robeTrimMat);
    lapelR.position.set(0.036, torsoH - 0.07, 0.128);
    lapelR.rotation.z = 0.36;
    templeTorsoDetail.add(lapelL, lapelR);
    const beadGeo = new THREE.SphereGeometry(0.014, 8, 8);
    for (let b = 0; b < 14; b++) {
        const ang = (b / 14) * Math.PI * 2;
        const bead = new THREE.Mesh(beadGeo, beadMat);
        bead.position.set(Math.sin(ang) * 0.095, torsoH + 0.01 - Math.max(0, Math.cos(ang)) * 0.085, Math.cos(ang) * 0.105 + 0.02);
        templeTorsoDetail.add(bead);
    }
    templeTorsoDetail.visible = false;
    torso.add(templeTorsoDetail);
    templeOutfitParts.push(templeTorsoDetail);
    firstPersonHideList.push(templeTorsoDetail);

    // 3. CỔ & ĐẦU LINH VẬT (Tạo hình riêng theo từng loài + CanvasTexture Mặt Sắc Nét)
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.055, 18), furMat);
    neckMesh.position.set(0, torsoH + 0.035, 0);
    torso.add(neckMesh);
    firstPersonHideList.push(neckMesh);

    const head = new THREE.Group();
    head.position.set(0, torsoH + 0.06, 0);
    torso.add(head);

    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 512;
    faceCanvas.height = 256;
    const faceCtx = faceCanvas.getContext('2d');
    drawMascotFaceCanvas(faceCtx, avatarType, 'normal');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true });

    let earLeft = null, earRight = null, antennaGroup = null;

    if (avatarType === 'bot') {
        // Đầu Robot màn hình bo tròn
        const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.34), furMat);
        headBox.position.set(0, 0.18, 0);
        headBox.castShadow = true;
        const visorPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.22), faceMat);
        visorPlane.position.set(0, 0.18, 0.172);
        // Hai chụp tai tròn
        [-1, 1].forEach(side => {
            const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 16), earOuterMat);
            earPod.rotation.z = Math.PI / 2;
            earPod.position.set(side * 0.22, 0.18, 0);
            head.add(earPod);
        });
        // Ăng-ten trên đỉnh đầu
        antennaGroup = new THREE.Group();
        antennaGroup.position.set(0, 0.34, 0);
        const antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.12, 8), earOuterMat);
        antStem.position.y = 0.06;
        const antBulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        antBulb.position.y = 0.13;
        antennaGroup.add(antStem, antBulb);
        head.add(headBox, visorPlane, antennaGroup);
        firstPersonHideList.push(headBox, visorPlane, antennaGroup);
    } else {
        // Đầu Thú tròn bầu bĩnh dễ thương
        const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.205, 30, 22), furMat);
        headBall.scale.set(1.08, 0.96, 1.0);
        headBall.position.set(0, 0.185, 0);
        headBall.castShadow = true;
        head.add(headBall);
        firstPersonHideList.push(headBall);

        // Mặt cong ôm sát phía trước đầu để hiển thị CanvasTexture sắc nét
        const faceGeo = new THREE.SphereGeometry(0.208, 28, 20, Math.PI * 0.20, Math.PI * 0.60, Math.PI * 0.24, Math.PI * 0.52);
        const facePlate = new THREE.Mesh(faceGeo, faceMat);
        facePlate.scale.set(1.08, 0.96, 1.0);
        facePlate.position.set(0, 0.185, 0.002);
        // Xoay để mặt hướng thẳng trục +Z (THREE.SphereGeometry phi=PI/2 là +Z)
        facePlate.rotation.y = 0;
        head.add(facePlate);
        firstPersonHideList.push(facePlate);

        // Tai theo loài
        if (avatarType === 'panda') {
            [-1, 1].forEach((side, idx) => {
                const ear = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), earOuterMat);
                ear.scale.set(1.0, 1.0, 0.65);
                ear.position.set(side * 0.175, 0.345, -0.01);
                head.add(ear);
                firstPersonHideList.push(ear);
                if (idx === 0) earLeft = ear; else earRight = ear;
            });
        } else {
            // Tai nhọn Mèo hoặc Cáo
            const earH = avatarType === 'fox' ? 0.17 : 0.135;
            const earR = avatarType === 'fox' ? 0.072 : 0.068;
            [-1, 1].forEach((side, idx) => {
                const earGrp = new THREE.Group();
                earGrp.position.set(side * 0.145, 0.33, -0.01);
                earGrp.rotation.z = side * -0.32;
                const outer = new THREE.Mesh(new THREE.ConeGeometry(earR, earH, 4), earOuterMat);
                outer.rotation.y = Math.PI / 4;
                outer.scale.set(1, 1, 0.55);
                outer.position.y = earH * 0.45;
                const inner = new THREE.Mesh(new THREE.ConeGeometry(earR * 0.55, earH * 0.68, 4), earInnerMat);
                inner.rotation.y = Math.PI / 4;
                inner.scale.set(1, 1, 0.35);
                inner.position.set(0, earH * 0.40, 0.018);
                earGrp.add(outer, inner);
                head.add(earGrp);
                firstPersonHideList.push(earGrp);
                if (idx === 0) earLeft = earGrp; else earRight = earGrp;
            });
        }
    }

    // 4. HAI CÁNH TAY (Tay áo + Cẳng tay lông/vỏ + Bàn tay tròn mềm)
    const buildArm = (isLeft) => {
        const sign = isLeft ? -1 : 1;
        const sh = new THREE.Group();
        sh.rotation.order = 'ZXY';
        sh.position.set(sign * 0.205, torsoH - 0.03, 0);
        torso.add(sh);

        const upperLen = 0.20;
        const foreLen = 0.185;
        const upperArm = createSmoothLimbSegment(0.056, 0.048, upperLen, shirtMat, firstPersonHideList);
        sh.add(upperArm);

        const el = new THREE.Group();
        el.rotation.order = 'XYZ';
        el.position.set(0, -upperLen, 0);
        sh.add(el);

        const sleeveFore = createSmoothLimbSegment(0.046, 0.042, foreLen * 0.56, shirtMat, firstPersonHideList);
        const pawFore = createSmoothLimbSegment(0.041, 0.036, foreLen * 0.48, furMat, firstPersonHideList);
        pawFore.position.y = -foreLen * 0.52;
        el.add(sleeveFore, pawFore);

        const zenSleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.072, foreLen * 0.88, 16), shirtMat);
        zenSleeveCuff.position.y = -foreLen * 0.44;
        zenSleeveCuff.visible = false;
        el.add(zenSleeveCuff);
        templeOutfitParts.push(zenSleeveCuff);
        firstPersonHideList.push(zenSleeveCuff);

        const hand = new THREE.Group();
        hand.position.set(0, -foreLen, 0);
        el.add(hand);

        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 14), furMat);
        paw.scale.set(0.95, 1.05, 0.95);
        paw.position.set(0, -0.02, 0);
        paw.castShadow = true;
        hand.add(paw);
        firstPersonHideList.push(paw);

        return { shoulder: sh, elbow: el, hand };
    };
    const leftArm = buildArm(true), rightArm = buildArm(false);

    // 5. ĐẠO CỤ CẦM TAY PHẢI (Lightstick / Quạt xếp / Khăn lụa)
    const propsHolder = new THREE.Group();
    propsHolder.position.set(0, -0.028, 0.025);
    rightArm.hand.add(propsHolder);

    const lightstickProp = new THREE.Group();
    const lsHandle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.015, 0.18, 14),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
    );
    lsHandle.rotation.x = Math.PI / 2.2;
    lsHandle.position.set(0, -0.01, 0.035);
    const lsCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 18, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff7ed, fog: false, toneMapped: false })
    );
    lsCore.position.set(0, 0.045, 0.12);
    const lsGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: getSparkleSpriteTexture(),
            color: 0xff6a1a,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false
        })
    );
    lsGlowSprite.scale.set(0.50, 0.50, 1);
    lsGlowSprite.position.set(0, 0.045, 0.12);
    lightstickProp.add(lsHandle, lsCore, lsGlowSprite);
    lightstickProp.visible = false;
    propsHolder.add(lightstickProp);

    const fanProp = new THREE.Group();
    const fanPivot = new THREE.Group();
    fanPivot.position.set(0, 0.01, 0.035);
    const numRibs = 11;
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 });
    const fanRibGeo = new THREE.BoxGeometry(0.008, 0.24, 0.005);
    for (let i = 0; i < numRibs; i++) {
        const u = (i / (numRibs - 1)) - 0.5;
        const rib = new THREE.Mesh(fanRibGeo, ribMat);
        rib.position.y = 0.12;
        const ribGrp = new THREE.Group();
        ribGrp.rotation.z = u * 2.15;
        ribGrp.add(rib);
        fanPivot.add(ribGrp);
    }
    const fanPaperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, side: THREE.DoubleSide });
    const fanPaper = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.25, 24, 1, Math.PI * 0.5 - 1.075, 2.15), fanPaperMat);
    fanPaper.position.z = 0.003;
    const fanGoldRim = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.255, 24, 1, Math.PI * 0.5 - 1.075, 2.15),
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })
    );
    fanGoldRim.position.z = 0.004;
    fanPivot.add(fanPaper, fanGoldRim);
    fanPivot.rotation.x = 0.35;
    fanProp.add(fanPivot);
    fanProp.visible = false;
    propsHolder.add(fanProp);

    const towelProp = new THREE.Group();
    const towelMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38, side: THREE.DoubleSide });
    const knotTop = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), towelMat);
    towelProp.add(knotTop);
    towelProp.visible = false;
    propsHolder.add(towelProp);

    const ribbonPointCount = 26;
    const ribbonGeo = new THREE.BufferGeometry();
    const ribbonPositions = new Float32Array(ribbonPointCount * 2 * 3);
    const ribbonIndices = [];
    for (let i = 0; i < ribbonPointCount - 1; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        ribbonIndices.push(a, b, c, b, d, c);
    }
    ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPositions, 3));
    ribbonGeo.setIndex(ribbonIndices);
    ribbonGeo.userData.ribbonPointCount = ribbonPointCount;
    const ribbonMesh = new THREE.Mesh(ribbonGeo, towelMat);
    ribbonMesh.frustumCulled = false;
    ribbonMesh.castShadow = true;
    ribbonMesh.visible = false;
    root.add(ribbonMesh);

    // 6. HAI CHÂN & GIÀY NĂNG ĐỘNG
    const buildLeg = (isLeft) => {
        const sign = isLeft ? -1 : 1;
        const h = new THREE.Group();
        h.rotation.order = 'ZXY';
        h.position.set(sign * 0.095, -0.03, 0);
        pelvis.add(h);
        firstPersonHideList.push(h);

        const thighLen = 0.265;
        const shinLen = 0.255;

        const thighSeg = createSmoothLimbSegment(0.070, 0.056, thighLen, pantsMat, firstPersonHideList);
        h.add(thighSeg);

        const k = new THREE.Group();
        k.rotation.order = 'XYZ';
        k.position.set(0, -thighLen, 0);
        h.add(k);

        const shinSeg = createSmoothLimbSegment(0.055, 0.045, shinLen, pantsMat, firstPersonHideList);
        k.add(shinSeg);

        const f = new THREE.Group();
        f.position.set(0, -shinLen, 0);
        k.add(f);

        const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.055, 0.195), shoeMat);
        shoeUpper.position.set(0, -0.022, 0.035);
        shoeUpper.castShadow = true;
        const shoeToe = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), shoeMat);
        shoeToe.scale.set(0.98, 0.62, 1.12);
        shoeToe.position.set(0, -0.026, 0.125);
        const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.100, 0.022, 0.220), shoeSoleMat);
        shoeSole.position.set(0, -0.054, 0.044);
        f.add(shoeUpper, shoeToe, shoeSole);
        firstPersonHideList.push(shoeUpper, shoeToe, shoeSole);

        const sole = new THREE.Object3D();
        sole.position.set(0, -0.066, 0.044);
        f.add(sole);

        return { hip: h, knee: k, foot: f, sole };
    };
    const leftLeg = buildLeg(true), rightLeg = buildLeg(false);

    // 7. VÒNG HÀO QUANG THIỀN, VÒNG MICRO & BẢNG TÊN
    let halo = null, micRing = null, nameTag = null;
    if (config.isPlayer) {
        halo = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.34, 36),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0 })
        );
        halo.position.set(0, torsoH + 0.24, -0.22);
        torso.add(halo);
        firstPersonHideList.push(halo);

        micRing = new THREE.Mesh(
            new THREE.RingGeometry(0.45, 0.58, 32),
            new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
        );
        micRing.rotation.x = Math.PI / 2;
        micRing.position.y = 0.04;
        micRing.visible = false;
        root.add(micRing);
    }

    if (config.labelName) {
        nameTag = createNameTagSprite(config.labelName, config.labelRole || 'guest');
        nameTag.lastRole = config.labelRole || 'guest';
        nameTag.lastName = config.labelName;
        nameTag.sprite.position.set(0, 0.98, 0);
        torso.add(nameTag.sprite);
        firstPersonHideList.push(nameTag.sprite);
    }

    root.traverse(obj => { if (obj.isMesh) obj.renderOrder = 2; });

    const rig = {
        root, pelvis, torso, head,
        avatarType,
        tailPivot, earLeft, earRight, antennaGroup,
        faceCanvas, faceCtx, faceTex, lastFaceExpr: 'normal',
        shirtMat, pantsMat,
        baseShirtHex, basePantsHex,
        outfitMode: 'meeting',
        modernOutfitParts, templeOutfitParts,
        blinkSeed: Math.random() * 10,
        nameTag, blobShadow,
        leftShoulder: leftArm.shoulder, leftElbow: leftArm.elbow, leftHand: leftArm.hand,
        rightShoulder: rightArm.shoulder, rightElbow: rightArm.elbow, rightHand: rightArm.hand,
        leftHip: leftLeg.hip, leftKnee: leftLeg.knee, leftFoot: leftLeg.foot, leftSole: leftLeg.sole,
        rightHip: rightLeg.hip, rightKnee: rightLeg.knee, rightFoot: rightLeg.foot, rightSole: rightLeg.sole,
        lightstickProp, fanProp, towelProp, ribbonMesh, lsGlowSprite, firstPersonHideList,
        halo, micRing
    };

    setRigOutfitMode(rig, (typeof currentMode === 'string' && currentMode === 'temple') ? 'temple' : 'meeting');
    return rig;
}

function setRigOutfitMode(rig, mode) {
    if (!rig) return;
    const isTemple = (mode === 'temple');
    rig.outfitMode = isTemple ? 'temple' : 'meeting';

    if (rig.modernOutfitParts) {
        rig.modernOutfitParts.forEach(p => { p.visible = !isTemple; });
    }
    if (rig.templeOutfitParts) {
        rig.templeOutfitParts.forEach(p => { p.visible = isTemple; });
    }
    if (rig.shirtMat) {
        rig.shirtMat.color.setHex(isTemple ? TEMPLE_ROBE_HEX : (rig.baseShirtHex || 0x2563eb));
    }
    if (rig.pantsMat) {
        rig.pantsMat.color.setHex(isTemple ? TEMPLE_PANTS_HEX : (rig.basePantsHex || 0x1e293b));
    }
}

function setRigShirtColor(rig, hexColor) {
    if (!rig || typeof hexColor !== 'number') return;
    rig.baseShirtHex = hexColor;
    if (rig.outfitMode !== 'temple' && rig.shirtMat) {
        rig.shirtMat.color.setHex(hexColor);
    }
}

// Cập nhật biểu cảm khuôn mặt & chuyển động đuôi/tai/ăng-ten
function updateMascotSecondaryMotion(rig, elapsed, mood = 'normal', activity = 0.2) {
    if (!rig) return;
    let expr = mood;
    if (mood === 'normal') {
        const phase = (elapsed + (rig.blinkSeed || 0)) % 4.0;
        if (phase < 0.14) expr = 'blink';
    }
    updateMascotFaceExpression(rig, expr);

    if (rig.tailPivot) {
        const wagFreq = activity > 0.6 ? 9.5 : 3.2;
        const wagAmp = activity > 0.6 ? 0.42 : 0.16;
        rig.tailPivot.rotation.y = Math.sin(elapsed * wagFreq) * wagAmp;
        rig.tailPivot.rotation.x = Math.cos(elapsed * wagFreq * 0.5) * 0.08;
    }
    if (rig.antennaGroup) {
        rig.antennaGroup.rotation.z = Math.sin(elapsed * (activity > 0.6 ? 8.0 : 2.5)) * 0.14;
    }
}

function setRigPropVisible(rig, propType) {
    if (!rig) return;
    if (rig.lightstickProp) rig.lightstickProp.visible = (propType === 'lightstick');
    if (rig.fanProp) rig.fanProp.visible = (propType === 'fan');
    if (rig.towelProp) rig.towelProp.visible = (propType === 'towel');
    if (rig.ribbonMesh) rig.ribbonMesh.visible = (propType === 'towel');
}

const _soleVecL = new THREE.Vector3();
const _soleVecR = new THREE.Vector3();
const _rootVec = new THREE.Vector3();
const _handRibbonVec = new THREE.Vector3();

function pinRigFeetToGround(rig, extraLift = 0) {
    if (!rig || !rig.leftSole || !rig.rightSole) return;
    rig.root.updateMatrixWorld(true);
    const rootY = rig.root.getWorldPosition(_rootVec).y;
    const lY = rig.leftSole.getWorldPosition(_soleVecL).y - rootY;
    const rY = rig.rightSole.getWorldPosition(_soleVecR).y - rootY;
    const lowestSoleY = Math.min(lY, rY);
    rig.pelvis.position.y += (0.008 + extraLift - lowestSoleY);
    if (rig.blobShadow) {
        rig.blobShadow.position.x = rig.pelvis.position.x;
        rig.blobShadow.position.z = rig.pelvis.position.z;
        const sFactor = Math.max(0.55, 1.0 - extraLift * 1.15);
        rig.blobShadow.scale.set(sFactor, sFactor, 1);
    }
}

function preventArmHeadCollision(rig) {
    if (!rig || !rig.head || !rig.leftShoulder || !rig.rightShoulder) return;
    if (rig.leftShoulder.rotation.x < -1.1) {
        const liftFactor = Math.min(1.0, (-rig.leftShoulder.rotation.x - 1.1) / 0.85);
        const minOutwardZ = -0.44 * liftFactor;
        if (rig.leftShoulder.rotation.z > minOutwardZ) rig.leftShoulder.rotation.z = minOutwardZ;
    }
    if (rig.rightShoulder.rotation.x < -1.1) {
        const liftFactor = Math.min(1.0, (-rig.rightShoulder.rotation.x - 1.1) / 0.85);
        const minOutwardZ = 0.44 * liftFactor;
        if (rig.rightShoulder.rotation.z < minOutwardZ) rig.rightShoulder.rotation.z = minOutwardZ;
    }
}

function updateBabyDynamicRibbon(rig, t) {
    if (!rig || !rig.ribbonMesh || !rig.ribbonMesh.visible || !rig.rightHand) return;
    const geom = rig.ribbonMesh.geometry;
    const posAttr = geom && geom.attributes && geom.attributes.position;
    if (!posAttr) return;
    rig.root.updateMatrixWorld(true);
    rig.rightHand.getWorldPosition(_handRibbonVec);
    rig.root.worldToLocal(_handRibbonVec);

    const arr = posAttr.array;
    const count = geom.userData.ribbonPointCount || 26;
    const halfW = 0.034;
    for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const lag = i * 0.11;
        const swirlR = u * (0.48 + 0.11 * Math.sin(t * 3.0));
        const angle = t * 6.2 - lag * 1.85;
        const rx = lerpVal(_handRibbonVec.x, Math.cos(angle) * swirlR, Math.min(1, u * 1.7));
        const ry = lerpVal(_handRibbonVec.y, 0.85 - u * 0.60 + Math.sin(t * 4.5 - lag) * 0.09, Math.min(1, u * 1.4));
        const rz = lerpVal(_handRibbonVec.z, Math.sin(angle) * swirlR + 0.10, Math.min(1, u * 1.7));
        const taper = (1 - u * 0.45) * halfW;
        const twistX = -Math.sin(angle) * taper;
        const twistY = Math.cos(angle * 0.7) * taper * 0.85;
        const twistZ = Math.cos(angle) * taper;
        const idx = i * 6;
        arr[idx]     = rx - twistX;
        arr[idx + 1] = ry - twistY;
        arr[idx + 2] = rz - twistZ;
        arr[idx + 3] = rx + twistX;
        arr[idx + 4] = ry + twistY;
        arr[idx + 5] = rz + twistZ;
    }
    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
}

function dampEuler(rot, tx, ty, tz, alpha) {
    rot.x += (tx - rot.x) * alpha;
    rot.y += (ty - rot.y) * alpha;
    rot.z += (tz - rot.z) * alpha;
}
function dampVec3(pos, tx, ty, tz, alpha) {
    pos.x += (tx - pos.x) * alpha;
    pos.y += (ty - pos.y) * alpha;
    pos.z += (tz - pos.z) * alpha;
}
function dampAngle(current, target, alpha) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * alpha;
}
function smoothWindow(t, start, end, total, fade = 0.45) {
    if (total <= 0 || fade <= 0) return 0;
    const c = ((t % total) + total) % total;
    const sIn = Math.max(0, Math.min(1, (c - start + fade) / (fade * 2)));
    const sOut = Math.max(0, Math.min(1, (end - c + fade) / (fade * 2)));
    const w = Math.min(sIn, sOut);
    return 0.5 - 0.5 * Math.cos(Math.PI * w);
}
function lerpVal(a, b, u) { return a + (b - a) * u; }

function applyRaisedHandOverlay(rig, elapsed, alpha) {
    const wave = Math.sin(elapsed * 3.8) * 0.08;
    dampEuler(rig.rightShoulder.rotation, -2.55, 0.08, 0.28 + wave, alpha);
    dampEuler(rig.rightElbow.rotation, -0.35 + Math.cos(elapsed * 3.8) * 0.08, 0, 0, alpha);
}

function applyIdlePoseToRig(rig, elapsed, delta, handRaised = false) {
    const a = 1 - Math.exp(-10 * delta);
    const breath = Math.sin(elapsed * 2.1);
    dampVec3(rig.pelvis.position, 0, MASCOT_PELVIS_Y + breath * 0.008, 0, a);
    dampEuler(rig.pelvis.rotation, 0, Math.sin(elapsed * 0.9) * 0.025, 0, a);
    dampEuler(rig.torso.rotation, 0.02 + breath * 0.018, -Math.sin(elapsed * 0.9) * 0.025, 0, a);
    dampEuler(rig.head.rotation, -0.01 + Math.sin(elapsed * 1.4) * 0.025, Math.cos(elapsed * 0.85) * 0.06, Math.sin(elapsed * 0.7) * 0.02, a);
    dampEuler(rig.leftHip.rotation, -0.03, 0, -0.04, a);
    dampEuler(rig.rightHip.rotation, -0.03, 0, 0.04, a);
    dampEuler(rig.leftKnee.rotation, 0.06, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, 0.06, 0, 0, a);
    if (rig.leftFoot) dampEuler(rig.leftFoot.rotation, -0.03, 0, 0, a);
    if (rig.rightFoot) dampEuler(rig.rightFoot.rotation, -0.03, 0, 0, a);

    dampEuler(rig.leftShoulder.rotation, -0.08 + breath * 0.02, 0, -0.14, a);
    dampEuler(rig.leftElbow.rotation, -0.26 - breath * 0.02, 0, 0, a);
    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, -0.08 - breath * 0.02, 0, 0.14, a);
        dampEuler(rig.rightElbow.rotation, -0.26 + breath * 0.02, 0, 0, a);
    } else {
        applyRaisedHandOverlay(rig, elapsed, a);
    }
    preventArmHeadCollision(rig);
    pinRigFeetToGround(rig, 0);
    updateMascotSecondaryMotion(rig, elapsed, 'normal', 0.2);
}

function applyWalkRunPoseToRig(rig, elapsed, delta, moveMag = 1.0, isRunning = false, turnBank = 0, handRaised = false) {
    const a = 1 - Math.exp(-(isRunning ? 18 : 14) * delta);
    const freq = isRunning ? 13.0 : 9.4;
    const t = elapsed * freq;
    const stride = (isRunning ? 0.82 : 0.56) * moveMag;
    const legSwing = Math.sin(t) * stride;
    const kneeBendL = Math.max(0, -Math.sin(t - 0.35)) * (isRunning ? 1.25 : 0.72) * moveMag;
    const kneeBendR = Math.max(0,  Math.sin(t - 0.35)) * (isRunning ? 1.25 : 0.72) * moveMag;
    const bounce = Math.abs(Math.cos(t)) * (isRunning ? 0.060 : 0.025) * moveMag;
    const forwardLean = (isRunning ? 0.20 : 0.06) * moveMag;

    dampVec3(rig.pelvis.position, 0, MASCOT_PELVIS_Y + bounce, 0, a);
    dampEuler(rig.pelvis.rotation, 0.03 * moveMag, Math.sin(t) * (isRunning ? 0.14 : 0.09) * moveMag, Math.cos(t) * 0.035 * moveMag + turnBank * 0.35, a);
    dampEuler(rig.torso.rotation, forwardLean, -Math.sin(t) * (isRunning ? 0.18 : 0.11) * moveMag, turnBank * 0.55, a);
    dampEuler(rig.head.rotation, -forwardLean * 0.5, Math.sin(t) * 0.03, -turnBank * 0.25, a);

    dampEuler(rig.leftHip.rotation, legSwing, 0, -0.02, a);
    dampEuler(rig.rightHip.rotation, -legSwing, 0, 0.02, a);
    dampEuler(rig.leftKnee.rotation, kneeBendL, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, kneeBendR, 0, 0, a);
    if (rig.leftFoot) dampEuler(rig.leftFoot.rotation, Math.cos(t) * 0.22 * moveMag, 0, 0, a);
    if (rig.rightFoot) dampEuler(rig.rightFoot.rotation, -Math.cos(t) * 0.22 * moveMag, 0, 0, a);

    const armSwing = legSwing * (isRunning ? 0.95 : 0.68);
    const baseElbow = isRunning ? -1.25 : -0.28;
    dampEuler(rig.leftShoulder.rotation, -armSwing, 0, -0.14, a);
    dampEuler(rig.leftElbow.rotation, baseElbow - Math.max(0, -armSwing) * 0.30, 0, 0, a);
    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, armSwing, 0, 0.14, a);
        dampEuler(rig.rightElbow.rotation, baseElbow - Math.max(0, armSwing) * 0.30, 0, 0, a);
    } else {
        applyRaisedHandOverlay(rig, elapsed, a);
    }
    preventArmHeadCollision(rig);
    pinRigFeetToGround(rig, bounce);
    updateMascotSecondaryMotion(rig, elapsed, isRunning ? 'happy' : 'normal', isRunning ? 1.0 : 0.7);
}

function applyJumpOverlay(rig, jumpY, jumpVel, delta) {
    if (jumpY <= 0.02) return;
    const a = 1 - Math.exp(-16 * delta);
    const airFactor = Math.min(1, jumpY * 1.4);
    const tuck = jumpVel > 0 ? 0.52 * airFactor : 0.26 * airFactor;
    dampEuler(rig.leftHip.rotation, -tuck, 0, -0.08, a);
    dampEuler(rig.rightHip.rotation, -tuck, 0, 0.08, a);
    dampEuler(rig.leftKnee.rotation, tuck * 1.65, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, tuck * 1.65, 0, 0, a);
    dampEuler(rig.leftShoulder.rotation, -1.2 * airFactor, 0, -0.45 * airFactor, a);
    dampEuler(rig.rightShoulder.rotation, -1.2 * airFactor, 0, 0.45 * airFactor, a);
    dampEuler(rig.leftElbow.rotation, -0.55, 0, 0, a);
    dampEuler(rig.rightElbow.rotation, -0.55, 0, 0, a);
    updateMascotFaceExpression(rig, 'happy');
}

function applySittingPoseToRig(rig, elapsed = 0, delta = 0.016, handRaised = false) {
    setRigPropVisible(rig, 'none');
    const a = delta > 0 ? (1 - Math.exp(-14 * delta)) : 1.0;
    const breath = Math.sin(elapsed * 2.0);
    dampVec3(rig.pelvis.position, 0, 0.50, 0.02, a);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, a);
    dampEuler(rig.leftHip.rotation, -Math.PI / 2 + 0.06, 0.06, -0.08, a);
    dampEuler(rig.rightHip.rotation, -Math.PI / 2 + 0.06, -0.06, 0.08, a);
    dampEuler(rig.leftKnee.rotation, Math.PI / 2 - 0.06, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, Math.PI / 2 - 0.06, 0, 0, a);
    if (rig.leftFoot) dampEuler(rig.leftFoot.rotation, 0, 0, 0, a);
    if (rig.rightFoot) dampEuler(rig.rightFoot.rotation, 0, 0, 0, a);
    dampEuler(rig.torso.rotation, 0.05 + breath * 0.015, 0, 0, a);
    dampEuler(rig.head.rotation, -0.02 + Math.sin(elapsed * 1.1) * 0.02, Math.cos(elapsed * 0.7) * 0.04, 0, a);
    dampEuler(rig.leftShoulder.rotation, -0.42, 0.08, -0.18, a);
    dampEuler(rig.leftElbow.rotation, -0.78, 0, 0, a);
    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, -0.42, -0.08, 0.18, a);
        dampEuler(rig.rightElbow.rotation, -0.78, 0, 0, a);
    } else {
        applyRaisedHandOverlay(rig, elapsed, a);
    }
    if (rig.blobShadow) {
        rig.blobShadow.position.set(0, 0.012, 0);
        rig.blobShadow.scale.set(0.85, 0.85, 1);
    }
    updateMascotSecondaryMotion(rig, elapsed, 'normal', 0.15);
}

function applyMeditatePoseToRig(rig, elapsed, delta) {
    setRigPropVisible(rig, 'none');
    const a = 1 - Math.exp(-8 * delta);
    const breath = Math.sin(elapsed * 1.35);
    dampVec3(rig.pelvis.position, 0, 0.24 + breath * 0.008, 0, a);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, a);
    dampEuler(rig.leftHip.rotation, -1.35, 0.55, -0.52, a);
    dampEuler(rig.rightHip.rotation, -1.35, -0.55, 0.52, a);
    dampEuler(rig.leftKnee.rotation, 2.20, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, 2.20, 0, 0, a);
    if (rig.leftFoot) dampEuler(rig.leftFoot.rotation, 0.30, 0, 0, a);
    if (rig.rightFoot) dampEuler(rig.rightFoot.rotation, 0.30, 0, 0, a);

    dampEuler(rig.torso.rotation, 0.02 + breath * 0.015, 0, 0, a);
    dampEuler(rig.head.rotation, 0.04 + breath * 0.01, 0, 0, a);
    dampEuler(rig.leftShoulder.rotation, -0.45, 0.30, -0.26, a);
    dampEuler(rig.rightShoulder.rotation, -0.45, -0.30, 0.26, a);
    dampEuler(rig.leftElbow.rotation, -1.05, 0, 0, a);
    dampEuler(rig.rightElbow.rotation, -1.05, 0, 0, a);

    if (rig.halo) {
        rig.halo.material.opacity = 0.72 + breath * 0.14;
        rig.halo.rotation.z = elapsed * 0.45;
    }
    if (rig.blobShadow) {
        rig.blobShadow.position.set(0, 0.012, 0);
        rig.blobShadow.scale.set(1.05, 1.05, 1);
    }
    updateMascotSecondaryMotion(rig, elapsed, 'zen', 0.1);
}

function applyBowPoseToRig(rig, timer, elapsed, delta) {
    setRigPropVisible(rig, 'none');
    const a = 1 - Math.exp(-12 * delta);
    const p = Math.max(0, Math.min(1, timer));
    let kneel = 0, prostrate = 0, gassho = 0;
    if (p < 0.22) {
        gassho = Math.sin((p / 0.22) * Math.PI * 0.5);
        kneel = (p / 0.22) * 0.35;
    } else if (p < 0.42) {
        const u = (p - 0.22) / 0.20;
        gassho = 1 - u;
        kneel = 0.35 + 0.65 * u;
        prostrate = u;
    } else if (p < 0.62) {
        kneel = 1.0;
        prostrate = 1.0;
    } else if (p < 0.85) {
        const u = (p - 0.62) / 0.23;
        kneel = 1.0 - 0.65 * u;
        prostrate = 1.0 - u;
        gassho = u;
    } else {
        const u = (p - 0.85) / 0.15;
        kneel = 0.35 * (1 - u);
        gassho = 1 - u;
    }

    const pelY = MASCOT_PELVIS_Y - kneel * 0.34;
    dampVec3(rig.pelvis.position, 0, pelY, -kneel * 0.06, a);
    dampEuler(rig.pelvis.rotation, kneel * 0.22, 0, 0, a);
    dampEuler(rig.leftHip.rotation, -kneel * 1.40, 0, -0.06, a);
    dampEuler(rig.rightHip.rotation, -kneel * 1.40, 0, 0.06, a);
    dampEuler(rig.leftKnee.rotation, kneel * 2.30, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, kneel * 2.30, 0, 0, a);
    if (rig.leftFoot) dampEuler(rig.leftFoot.rotation, kneel * 0.60, 0, 0, a);
    if (rig.rightFoot) dampEuler(rig.rightFoot.rotation, kneel * 0.60, 0, 0, a);

    dampEuler(rig.torso.rotation, gassho * 0.16 + prostrate * 1.15, 0, 0, a);
    dampEuler(rig.head.rotation, gassho * 0.12 + prostrate * 0.22, 0, 0, a);

    const shX = -0.80 * gassho - 1.50 * prostrate;
    const shY =  0.48 * gassho;
    const shZ = -0.24 * gassho - 0.14 * prostrate;
    const elX = -1.55 * gassho - 0.55 * prostrate;
    dampEuler(rig.leftShoulder.rotation, shX, shY, shZ, a);
    dampEuler(rig.rightShoulder.rotation, shX, -shY, -shZ, a);
    dampEuler(rig.leftElbow.rotation, elX, 0, 0, a);
    dampEuler(rig.rightElbow.rotation, elX, 0, 0, a);

    updateMascotSecondaryMotion(rig, elapsed, kneel > 0.25 ? 'zen' : 'normal', 0.1);
}

function applyGasshoPoseToRig(rig, timer, elapsed, delta) {
    setRigPropVisible(rig, 'none');
    const a = 1 - Math.exp(-12 * delta);
    const dip = Math.sin(Math.max(0, Math.min(1, timer)) * Math.PI);
    dampVec3(rig.pelvis.position, 0, MASCOT_PELVIS_Y, 0, a);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, a);
    dampEuler(rig.leftHip.rotation, -0.04, 0, -0.04, a);
    dampEuler(rig.rightHip.rotation, -0.04, 0, 0.04, a);
    dampEuler(rig.leftKnee.rotation, 0.08, 0, 0, a);
    dampEuler(rig.rightKnee.rotation, 0.08, 0, 0, a);
    dampEuler(rig.torso.rotation, 0.22 * dip, 0, 0, a);
    dampEuler(rig.head.rotation, 0.18 * dip, 0, 0, a);
    dampEuler(rig.leftShoulder.rotation, -0.82 * dip, 0.52 * dip, -0.22 * dip, a);
    dampEuler(rig.rightShoulder.rotation, -0.82 * dip, -0.52 * dip, 0.22 * dip, a);
    dampEuler(rig.leftElbow.rotation, -1.65 * dip, 0, 0, a);
    dampEuler(rig.rightElbow.rotation, -1.65 * dip, 0, 0, a);
    pinRigFeetToGround(rig, 0);
    updateMascotSecondaryMotion(rig, elapsed, dip > 0.4 ? 'zen' : 'normal', 0.1);
}

function resetStandingPose(rig) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    rig.pelvis.position.set(0, MASCOT_PELVIS_Y, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.leftHip.rotation.set(-0.03, 0, -0.04);
    rig.rightHip.rotation.set(-0.03, 0, 0.04);
    rig.leftKnee.rotation.set(0.06, 0, 0);
    rig.rightKnee.rotation.set(0.06, 0, 0);
    if (rig.leftFoot) rig.leftFoot.rotation.set(-0.03, 0, 0);
    if (rig.rightFoot) rig.rightFoot.rotation.set(-0.03, 0, 0);
    rig.torso.rotation.set(0.02, 0, 0);
    rig.head.rotation.set(-0.01, 0, 0);
    rig.leftShoulder.rotation.set(-0.08, 0, -0.14);
    rig.leftElbow.rotation.set(-0.26, 0, 0);
    rig.rightShoulder.rotation.set(-0.08, 0, 0.14);
    rig.rightElbow.rotation.set(-0.26, 0, 0);
    pinRigFeetToGround(rig, 0);
}

// ================= HỆ THỐNG 7 ĐIỆU NHẢY BAR =================
const DANCE_LABELS = {
    lightstick: '🪄 Vẫy lightstick',
    fan: '🪭 Phẩy quạt',
    towel: '🧣 Vẫy khăn',
    hiphop: '🕺 Hip hop',
    run: '🏃 Chạy tại chỗ',
    breakdance: '🌪️ Breakdance',
    dieu_no: '✨ Điệu nợ'
};

function triggerDanceMove(danceKey) {
    if (currentMode !== 'meeting' || currentRoomType !== 'music_lounge') {
        showToast('⚠️ Điệu nhảy chỉ khả dụng trong phòng BAR!');
        return;
    }
    if (!DANCE_LABELS[danceKey]) return;
    if (charState.action === 'DANCE' && charState.dance === danceKey) {
        charState.action = 'IDLE';
        charState.dance = 'none';
        resetStandingPose(playerRig);
        showToast('⏹️ Đã dừng điệu nhảy');
    } else {
        if (charState.action === 'SIT') handleMeetingAction('sit');
        charState.seatedChair = null;
        charState.action = 'DANCE';
        charState.dance = danceKey;
        resetStandingPose(playerRig);
        showToast(`🔥 Đang quẩy: ${DANCE_LABELS[danceKey]}`);
    }
    if (typeof autoCollapseMenusOnSelect === 'function') autoCollapseMenusOnSelect();
    renderDockButtons();
    broadcastMyState(true);
}

function triggerAvatarJump() {
    if (currentMode !== 'meeting' || currentRoomType !== 'music_lounge') {
        showToast('⚠️ Nhảy bật hiện chỉ dùng trong phòng BAR!');
        return;
    }
    if (charState.action === 'SIT') handleMeetingAction('sit');
    if (charState.jumpY <= 0.01) {
        charState.jumpVel = 5.6;
        showToast('⬆️ Nhảy bật lên!');
    }
}

function applyDanceAnimationToRig(rig, danceMode, t, dt = 0.016) {
    const alpha = 1 - Math.exp(-13.0 * dt);
    if (danceMode === 'fan') {
        setRigPropVisible(rig, 'fan');
    } else if (danceMode === 'towel') {
        setRigPropVisible(rig, 'towel');
    } else if (danceMode === 'lightstick' || danceMode === 'dieu_no') {
        setRigPropVisible(rig, 'lightstick');
        if (rig.lsGlowSprite) {
            const sPulse = 0.48 + Math.sin(t * 12.0) * 0.06;
            rig.lsGlowSprite.scale.set(sPulse, sPulse, 1);
        }
    } else {
        setRigPropVisible(rig, 'none');
    }

    const basePy = MASCOT_PELVIS_Y;
    let px = 0, py = basePy, pz = 0;
    let prx = 0, pry = 0, prz = 0;
    let trx = 0, try_ = 0, trz = 0;
    let hrx = 0, hry = 0, hrz = 0;
    let lsx = -0.08, lsy = 0, lsz = -0.16, lex = -0.26;
    let rsx = -0.08, rsy = 0, rsz = 0.16, rex = -0.26;
    let lhx = 0, lhz = -0.04, lkx = 0.06, lfx = 0;
    let rhx = 0, rhz = 0.04, rkx = 0.06, rfx = 0;
    let customGroundPin = true;
    let extraFootLift = 0;

    switch (danceMode) {
        case 'lightstick': {
            const uHigh = smoothWindow(t, 0.2, 2.6, 5.2, 0.55);
            const beat = t * 6.0;
            const bounce = Math.abs(Math.sin(beat));
            px = Math.sin(beat * 0.5) * 0.06;
            py = basePy - bounce * 0.05;
            pry = Math.sin(beat * 0.5) * 0.18;
            trx = -0.04 + bounce * 0.05;
            try_ = -pry * 0.6;
            trz = Math.sin(beat * 0.5) * 0.09;
            hrx = Math.sin(beat) * 0.10;
            hrz = -trz * 0.5;
            lsx = -0.35 + Math.sin(beat) * 0.25; lsz = -0.28; lex = -0.95;
            rsx = lerpVal(-1.75, -2.65, uHigh) + Math.sin(beat) * 0.22;
            rsz = 0.38 + Math.sin(beat * 0.5) * 0.42;
            rex = -0.22 + Math.cos(beat) * 0.18;
            lhx = -bounce * 0.22; lkx = bounce * 0.44;
            rhx = -bounce * 0.22; rkx = bounce * 0.44;
            break;
        }
        case 'fan': {
            const beat = t * 4.4;
            const uOpen = smoothWindow(t, 0.4, 3.6, 5.6, 0.6);
            px = Math.sin(beat) * 0.08;
            py = basePy - Math.abs(Math.sin(beat)) * 0.04;
            pry = Math.sin(beat) * 0.28;
            trz = Math.sin(beat) * 0.12;
            try_ = Math.cos(beat) * 0.24;
            hry = -try_ * 0.45;
            lsx = -0.65 - uOpen * 0.55; lsz = -0.58; lex = -0.75;
            rsx = -1.45 - uOpen * 0.55 + Math.sin(beat * 2) * 0.18;
            rsy = Math.sin(beat * 3) * 0.45;
            rsz = 0.54 + Math.cos(beat) * 0.25;
            rex = -0.45 + Math.sin(beat * 2) * 0.25;
            lhx = -0.14 - Math.max(0, Math.sin(beat)) * 0.22; lkx = 0.28 + Math.max(0, Math.sin(beat)) * 0.36;
            rhx = -0.14 - Math.max(0, -Math.sin(beat)) * 0.22; rkx = 0.28 + Math.max(0, -Math.sin(beat)) * 0.36;
            break;
        }
        case 'towel': {
            const beat = t * 5.8;
            px = Math.sin(beat * 0.5) * 0.08;
            py = basePy - Math.abs(Math.sin(beat)) * 0.045;
            pry = Math.sin(beat * 0.5) * 0.24;
            trz = Math.cos(beat * 0.5) * 0.11;
            hrz = -trz * 0.4;
            lsx = -0.55 + Math.sin(beat) * 0.25; lsz = -0.42; lex = -0.88;
            rsx = -2.25 + Math.sin(beat) * 0.35;
            rsy = Math.cos(beat) * 0.45;
            rsz = 0.50 + Math.cos(beat) * 0.35;
            rex = -0.25 + Math.sin(beat * 2) * 0.18;
            lhx = -0.12 + Math.sin(beat * 0.5) * 0.18; lkx = 0.24 + Math.abs(Math.sin(beat)) * 0.25;
            rhx = -0.12 - Math.sin(beat * 0.5) * 0.18; rkx = 0.24 + Math.abs(Math.sin(beat)) * 0.25;
            break;
        }
        case 'hiphop': {
            const beat = t * 6.4;
            const bounce = Math.pow(Math.abs(Math.sin(beat)), 1.3);
            px = Math.sin(beat * 0.5) * 0.10;
            py = basePy - 0.04 - bounce * 0.09;
            pry = Math.sin(beat * 0.5) * 0.28;
            trx = 0.18 + bounce * 0.12;
            try_ = -pry * 0.65;
            trz = Math.sin(beat * 0.5) * 0.14;
            hrx = -0.12 + bounce * 0.20;
            lsx = -0.95 + Math.sin(beat) * 0.55; lsz = -0.35 - Math.abs(Math.cos(beat)) * 0.25; lex = -1.15;
            rsx = -0.95 - Math.sin(beat) * 0.55; rsz = 0.35 + Math.abs(Math.cos(beat)) * 0.25; rex = -1.15;
            lhx = -0.32 - Math.max(0, Math.sin(beat)) * 0.40; lhz = -0.12; lkx = 0.62 + Math.max(0, Math.sin(beat)) * 0.50;
            rhx = -0.32 - Math.max(0, -Math.sin(beat)) * 0.40; rhz = 0.12; rkx = 0.62 + Math.max(0, -Math.sin(beat)) * 0.50;
            break;
        }
        case 'run': {
            const beat = t * 11.5;
            const swing = Math.sin(beat);
            const hop = Math.abs(Math.cos(beat)) * 0.075;
            py = basePy + hop;
            pry = swing * 0.16;
            trx = 0.20;
            try_ = -swing * 0.22;
            hrx = -0.12;
            lsx = -swing * 0.95; lsz = -0.16; lex = -1.35;
            rsx = swing * 0.95; rsz = 0.16; rex = -1.35;
            lhx = swing * 0.85; lkx = Math.max(0.08, -Math.sin(beat - 0.35) * 1.30); lfx = Math.cos(beat) * 0.25;
            rhx = -swing * 0.85; rkx = Math.max(0.08, Math.sin(beat - 0.35) * 1.30); rfx = -Math.cos(beat) * 0.25;
            extraFootLift = hop;
            break;
        }
        case 'breakdance': {
            const uFloor = smoothWindow(t, 1.2, 4.4, 6.4, 0.55);
            const beat = t * 7.4;
            if (uFloor > 0.32) {
                customGroundPin = false;
                py = 0.28;
                prx = -Math.PI * 0.44;
                prz = (t * 6.5) % (Math.PI * 2);
                trx = 0.18;
                lsx = -1.2; lsz = -0.75; lex = -0.6;
                rsx = -1.2; rsz = 0.75; rex = -0.6;
                lhx = -0.55 + Math.sin(beat) * 0.45; lhz = -0.58; lkx = 0.85;
                rhx = -0.55 - Math.sin(beat) * 0.45; rhz = 0.58; rkx = 0.85;
                if (rig.blobShadow) { rig.blobShadow.position.set(0, 0.012, 0); rig.blobShadow.scale.set(1.2, 1.2, 1); }
            } else {
                const bounce = Math.abs(Math.sin(beat));
                px = Math.sin(beat * 0.5) * 0.14;
                py = basePy - 0.04 - bounce * 0.08;
                pry = Math.sin(beat * 0.5) * 0.38;
                trx = 0.15;
                lsx = -1.1 + Math.sin(beat) * 0.55; lsz = -0.45; lex = -1.0;
                rsx = -1.1 - Math.sin(beat) * 0.55; rsz = 0.45; rex = -1.0;
                lhx = -0.35 + Math.sin(beat) * 0.35; lkx = 0.65;
                rhx = -0.35 - Math.sin(beat) * 0.35; rkx = 0.65;
            }
            break;
        }
        case 'dieu_no':
        default: {
            const beat = t * 5.6;
            const bounce = Math.abs(Math.sin(beat));
            px = Math.sin(beat * 0.5) * 0.10;
            py = basePy - bounce * 0.06;
            pry = Math.sin(beat * 0.5) * 0.25;
            trz = Math.sin(beat * 0.5) * 0.14;
            hrz = -trz * 0.55;
            lsx = -1.85 + Math.sin(beat) * 0.32; lsz = -0.48 - Math.cos(beat * 0.5) * 0.22; lex = -0.45;
            rsx = -1.85 - Math.sin(beat) * 0.32; rsz = 0.48 + Math.cos(beat * 0.5) * 0.22; rex = -0.45;
            lhx = -0.18 + Math.sin(beat) * 0.22; lkx = 0.36 + bounce * 0.25;
            rhx = -0.18 - Math.sin(beat) * 0.22; rkx = 0.36 + bounce * 0.25;
            break;
        }
    }

    dampVec3(rig.pelvis.position, px, py, pz, alpha);
    rig.pelvis.rotation.x += (prx - rig.pelvis.rotation.x) * alpha;
    rig.pelvis.rotation.y += (pry - rig.pelvis.rotation.y) * alpha;
    rig.pelvis.rotation.z = customGroundPin
        ? dampAngle(rig.pelvis.rotation.z, prz, alpha)
        : prz;

    dampEuler(rig.torso.rotation, trx, try_, trz, alpha);
    dampEuler(rig.head.rotation, hrx, hry, hrz, alpha);
    dampEuler(rig.leftShoulder.rotation, lsx, lsy, lsz, alpha);
    dampEuler(rig.leftElbow.rotation, lex, 0, 0, alpha);
    dampEuler(rig.rightShoulder.rotation, rsx, rsy, rsz, alpha);
    dampEuler(rig.rightElbow.rotation, rex, 0, 0, alpha);
    dampEuler(rig.leftHip.rotation, lhx, 0, lhz, alpha);
    dampEuler(rig.leftKnee.rotation, lkx, 0, 0, alpha);
    dampEuler(rig.rightHip.rotation, rhx, 0, rhz, alpha);
    dampEuler(rig.rightKnee.rotation, rkx, 0, 0, alpha);
    if (rig.leftFoot) dampEuler(rig.leftFoot.rotation, lfx, 0, 0, alpha);
    if (rig.rightFoot) dampEuler(rig.rightFoot.rotation, rfx, 0, 0, alpha);

    preventArmHeadCollision(rig);
    if (customGroundPin) {
        pinRigFeetToGround(rig, extraFootLift);
    }
    updateBabyDynamicRibbon(rig, t);
    updateMascotSecondaryMotion(rig, t, 'happy', 1.0);
}

// Chuyển đổi giữa Góc nhìn thứ nhất (1st Person POV) và Góc nhìn thứ ba ("Nhìn từ phía sau")
function toggleCameraViewMode() {
    cameraViewMode = (cameraViewMode === '3rd') ? '1st' : '3rd';
    if (cameraViewMode === '1st') {
        camPitch = 0.0;
        if (occludedMeshesMap && occludedMeshesMap.size > 0) {
            occludedMeshesMap.forEach((orig, mesh) => restoreOccludedMaterial(mesh, orig));
            occludedMeshesMap.clear();
        }
        showToast('🥽 Đã chuyển sang Góc nhìn thứ nhất (Nhập vai POV)');
    } else {
        camPitch = 0.22;
        showToast('👁️ Đã chuyển sang Góc nhìn thứ ba (Nhìn từ phía sau)');
    }
    const topBtn = document.getElementById('btn-camera-pov');
    if (topBtn) {
        topBtn.innerText = cameraViewMode === '1st' ? '🥽 Góc nhìn: Thứ 1 (POV)' : '👁️ Góc nhìn: Thứ 3 (Sau lưng)';
    }
    renderDockButtons();
}
