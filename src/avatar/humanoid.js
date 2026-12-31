// =========================================================================
// TẠO HÌNH NHÂN VẬT 3D BLANK HUMANOID TỐI GIẢN (MATTE WHITE CLAY ~1.47m)
// =========================================================================

const BLANK_PELVIS_Y = 0.52;
const DEFAULT_AVATAR_COLOR = 0xf5f5f4;

function normalizeAvatarType() {
    return 'blank';
}

function createNameTagSprite(name, role) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = role === 'host' ? 'rgba(180, 83, 9, 0.85)' : 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(24, 24, 464, 80, 40);
    ctx.fill();
    ctx.strokeStyle = role === 'host' ? '#fbbf24' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const displayText = role === 'host' ? `👑 ${name}` : name;
    ctx.fillText(displayText.slice(0, 22), 256, 65);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.4, 0.35, 1);
    sprite.renderOrder = 999;
    return sprite;
}

function updatePlayerNameTag() {
    if (!playerRig || !playerRig.nameTag) return;
    if (playerRig.nameTag.material) {
        if (playerRig.nameTag.material.map) playerRig.nameTag.material.map.dispose();
        playerRig.nameTag.material.dispose();
    }
    playerRig.root.remove(playerRig.nameTag);
    const tag = createNameTagSprite(playerName, playerRole);
    tag.position.set(0, 1.78, 0);
    playerRig.root.add(tag);
    playerRig.nameTag = tag;
}

function showChatBubble(rig, text) {
    if (!rig || !rig.root) return;
    if (rig.chatBubble) {
        if (rig.chatBubble.material) {
            if (rig.chatBubble.material.map) rig.chatBubble.material.map.dispose();
            rig.chatBubble.material.dispose();
        }
        rig.root.remove(rig.chatBubble);
        rig.chatBubble = null;
    }
    if (rig.chatTimer) clearTimeout(rig.chatTimer);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 160);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.roundRect(16, 16, 480, 108, 28);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(236, 124);
    ctx.lineTo(256, 150);
    ctx.lineTo(276, 124);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const display = text.length > 32 ? `${text.slice(0, 30)}...` : text;
    ctx.fillText(display, 256, 70);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.75, 0.55, 1);
    sprite.position.set(0, 2.15, 0);
    sprite.renderOrder = 1000;
    rig.root.add(sprite);
    rig.chatBubble = sprite;

    rig.chatTimer = setTimeout(() => {
        if (rig.chatBubble) {
            if (rig.chatBubble.material) {
                if (rig.chatBubble.material.map) rig.chatBubble.material.map.dispose();
                rig.chatBubble.material.dispose();
            }
            rig.root.remove(rig.chatBubble);
            rig.chatBubble = null;
        }
    }, 5500);
}

// Helper dựng đoạn tay/chân thuôn trơn khớp đầu-cuối tuyệt đối (không lộ khấc)
function buildSmoothTaperLimb(rTop, rBot, length, mat, includeTopCap, bottomScaleZ) {
    const group = new THREE.Group();
    const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, length, 24, 1, false),
        mat
    );
    cyl.position.y = -length * 0.5;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);

    if (includeTopCap) {
        const topCap = new THREE.Mesh(new THREE.SphereGeometry(rTop, 22, 16), mat);
        topCap.castShadow = true;
        topCap.receiveShadow = true;
        group.add(topCap);
    }

    const botCap = new THREE.Mesh(new THREE.SphereGeometry(rBot, 24, 16), mat);
    botCap.position.y = -length;
    if (bottomScaleZ) {
        botCap.scale.set(1.0, bottomScaleZ.y, bottomScaleZ.z);
    }
    botCap.castShadow = true;
    botCap.receiveShadow = true;
    group.add(botCap);
    return group;
}

// Helper tạo hình thân liền khối thuôn từ vai -> hông (LatheGeometry)
function createSmoothTorsoGeometry() {
    // Profile từ đáy hông (y = -0.02) lên đỉnh vai/cổ (y = 0.39)
    // Khớp mịn với pelvis cap ở đáy và rãnh cổ mềm ở đỉnh
    const pts = [
        new THREE.Vector2(0.001, -0.03),
        new THREE.Vector2(0.115, -0.02),
        new THREE.Vector2(0.168,  0.02),
        new THREE.Vector2(0.172,  0.07),
        new THREE.Vector2(0.162,  0.14),
        new THREE.Vector2(0.150,  0.22),
        new THREE.Vector2(0.142,  0.28),
        new THREE.Vector2(0.132,  0.33),
        new THREE.Vector2(0.110,  0.365),
        new THREE.Vector2(0.074,  0.382),
        new THREE.Vector2(0.001,  0.390)
    ];
    const geo = new THREE.LatheGeometry(pts, 32);
    geo.computeVertexNormals();
    return geo;
}

function createArticulatedHumanoid(config = {}) {
    const baseColor = typeof config.shirtColor === 'number' ? config.shirtColor : DEFAULT_AVATAR_COLOR;
    const isPlayer = !!config.isPlayer;
    const root = new THREE.Group();

    // Chất liệu sứ trắng lì mịn (matte clay porcelain) phản chiếu ánh sáng dịu tự nhiên
    const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.62,
        metalness: 0.02
    });
    const shirtMat = bodyMat; // Tương thích API đổi màu

    // 1. Bóng đổ mềm dưới chân (blob shadow)
    const blobCanvas = document.createElement('canvas');
    blobCanvas.width = 128;
    blobCanvas.height = 128;
    const bCtx = blobCanvas.getContext('2d');
    const bGrad = bCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
    bGrad.addColorStop(0, 'rgba(15, 23, 42, 0.36)');
    bGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.14)');
    bGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, 0, 128, 128);
    const blobShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.56),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobCanvas), transparent: true, depthWrite: false })
    );
    blobShadow.rotation.x = -Math.PI / 2;
    blobShadow.position.y = 0.008;
    root.add(blobShadow);

    // 2. Xương chậu (Pelvis) — khối cầu dẹt liền mạch ở phần hông
    const pelvis = new THREE.Group();
    pelvis.position.set(0, BLANK_PELVIS_Y, 0);
    root.add(pelvis);

    const pelvisCap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 20), bodyMat);
    pelvisCap.scale.set(1.08, 0.62, 0.78);
    pelvisCap.position.y = 0.02;
    pelvisCap.castShadow = true;
    pelvisCap.receiveShadow = true;
    pelvis.add(pelvisCap);

    // 3. Thân trên (Torso) — 1 khối thuôn vai-hông mềm mại
    const torso = new THREE.Group();
    torso.position.set(0, 0.01, 0);
    pelvis.add(torso);

    const torsoMesh = new THREE.Mesh(createSmoothTorsoGeometry(), bodyMat);
    torsoMesh.scale.set(1.08, 1.0, 0.78);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torso.add(torsoMesh);

    // Rãnh cổ tinh tế nối đầu với vai
    const neck = new THREE.Group();
    neck.position.set(0, 0.382, 0);
    torso.add(neck);

    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.078, 0.055, 22), bodyMat);
    neckMesh.position.y = 0.01;
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    neck.add(neckMesh);

    // 4. Đầu cầu lớn mịn tuyệt đối (không mắt/mũi/miệng/tai — đúng mẫu 3D trắng trơn)
    const head = new THREE.Group();
    head.position.set(0, 0.275, 0);
    neck.add(head);

    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.275, 36, 28), bodyMat);
    headSphere.scale.set(1.0, 1.02, 0.99);
    headSphere.castShadow = true;
    headSphere.receiveShadow = true;
    head.add(headSphere);

    // 5. Tay (A-pose tự nhiên ~19°, thuôn rộng dần nhẹ về đầu bàn tay bo tròn)
    function buildArm(side) {
        const sign = side === 'left' ? -1 : 1;
        const shoulder = new THREE.Group();
        shoulder.position.set(sign * 0.148, 0.295, 0);
        shoulder.rotation.z = sign * 0.33;
        torso.add(shoulder);

        // Khớp vai -> khuỷu: thuôn từ r=0.056 sang r=0.064
        const upperArmGroup = buildSmoothTaperLimb(0.056, 0.064, 0.20, bodyMat, true, null);
        shoulder.add(upperArmGroup);

        const elbow = new THREE.Group();
        elbow.position.set(0, -0.20, 0);
        shoulder.add(elbow);

        // Cẳng tay -> bàn tay: thuôn từ r=0.064 sang r=0.074 với đầu bàn tay tròn mịn
        const forearmGroup = buildSmoothTaperLimb(0.064, 0.074, 0.195, bodyMat, false, null);
        elbow.add(forearmGroup);

        const hand = new THREE.Group();
        hand.position.set(0, -0.195, 0);
        elbow.add(hand);

        return { shoulder, elbow, hand };
    }
    const leftArm = buildArm('left');
    const rightArm = buildArm('right');

    // 6. Đạo cụ quẩy gắn tay phải & eo (chỉ hiện khi bật dance mode tương ứng)
    const lightstickProp = new THREE.Group();
    const lsHandle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.016, 0.12, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    lsHandle.rotation.x = Math.PI / 2;
    lightstickProp.add(lsHandle);
    const lsBlade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.018, 0.26, 12),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0x38bdf8, emissiveIntensity: 3.2, roughness: 0.1 })
    );
    lsBlade.rotation.x = Math.PI / 2;
    lsBlade.position.z = 0.18;
    lightstickProp.add(lsBlade);

    const lsGlowCanvas = document.createElement('canvas');
    lsGlowCanvas.width = 128;
    lsGlowCanvas.height = 128;
    const lgCtx = lsGlowCanvas.getContext('2d');
    const lgGrad = lgCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
    lgGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
    lgGrad.addColorStop(0.35, 'rgba(56,189,248,0.65)');
    lgGrad.addColorStop(1, 'rgba(56,189,248,0)');
    lgCtx.fillStyle = lgGrad;
    lgCtx.fillRect(0, 0, 128, 128);
    const lsGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lsGlowCanvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    lsGlowSprite.scale.set(0.45, 0.45, 1);
    lsGlowSprite.position.z = 0.26;
    lightstickProp.add(lsGlowSprite);
    lightstickProp.position.set(0, -0.02, 0.05);
    lightstickProp.visible = false;
    rightArm.hand.add(lightstickProp);

    const fanProp = new THREE.Group();
    const fanMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x881337, emissiveIntensity: 0.4, side: THREE.DoubleSide, roughness: 0.4 });
    const fanMesh = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16, 0, Math.PI * 0.78), fanMat);
    fanMesh.rotation.z = -Math.PI * 0.39;
    fanProp.add(fanMesh);
    const fanRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.01), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
    fanRib.position.y = 0.04;
    fanProp.add(fanRib);
    fanProp.position.set(0, -0.02, 0.05);
    fanProp.rotation.x = Math.PI / 2;
    fanProp.visible = false;
    rightArm.hand.add(fanProp);

    const towelProp = new THREE.Group();
    const towelGeo = new THREE.PlaneGeometry(0.28, 0.14, 6, 3);
    towelGeo.translate(0.14, 0, 0);
    const towelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.8 });
    const towelMesh = new THREE.Mesh(towelGeo, towelMat);
    towelProp.add(towelMesh);
    towelProp.position.set(0, -0.02, 0.04);
    towelProp.visible = false;
    rightArm.hand.add(towelProp);

    const ribbonGeo = new THREE.PlaneGeometry(0.055, 0.44, 2, 10);
    ribbonGeo.translate(0, -0.22, 0);
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.4, side: THREE.DoubleSide, roughness: 0.5 });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.position.set(0, 0.06, -0.13);
    ribbonMesh.visible = false;
    pelvis.add(ribbonMesh);

    // 7. Chân trụ dày liền mạch, hơi xoạc tự nhiên (~5°) như tượng mẫu
    function buildLeg(side) {
        const sign = side === 'left' ? -1 : 1;
        const hip = new THREE.Group();
        hip.position.set(sign * 0.102, -0.03, 0);
        hip.rotation.z = sign * 0.085;
        pelvis.add(hip);

        // Đùi: thuôn từ r=0.084 sang r=0.092
        const thighGroup = buildSmoothTaperLimb(0.084, 0.092, 0.22, bodyMat, true, null);
        hip.add(thighGroup);

        const knee = new THREE.Group();
        knee.position.set(0, -0.22, 0);
        hip.add(knee);

        // Ống chân -> bàn chân bo tròn chạm sàn êm (r=0.092 -> r=0.102, gót chân scaleY=0.50 -> chạm y=0)
        const shinGroup = buildSmoothTaperLimb(0.092, 0.102, 0.22, bodyMat, false, { y: 0.50, z: 1.08 });
        knee.add(shinGroup);

        const foot = new THREE.Group();
        foot.position.set(0, -0.22, 0);
        knee.add(foot);

        const sole = new THREE.Object3D();
        sole.position.set(0, -0.051, 0);
        foot.add(sole);

        return { hip, knee, foot, sole };
    }
    const leftLeg = buildLeg('left');
    const rightLeg = buildLeg('right');

    // 8. Hào quang Thiền & vòng Mic nói chuyện
    const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.015, 12, 32),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0 })
    );
    halo.position.set(0, 1.56, 0);
    halo.rotation.x = Math.PI / 2;
    halo.visible = true;
    root.add(halo);

    const micRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.48, 32),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    micRing.rotation.x = -Math.PI / 2;
    micRing.position.y = 0.025;
    micRing.visible = false;
    root.add(micRing);

    let nameTag = null;
    if (!isPlayer && config.labelName) {
        nameTag = createNameTagSprite(config.labelName, config.labelRole || 'guest');
        nameTag.position.set(0, 1.78, 0);
        root.add(nameTag);
    }

    const firstPersonHideList = [head, neckMesh];

    const rig = {
        root,
        avatarType: 'blank',
        pelvis,
        torso,
        head,
        neck,
        shirtMat,
        bodyMat,
        nameTag,
        blobShadow,
        leftShoulder: leftArm.shoulder,
        leftElbow: leftArm.elbow,
        leftHand: leftArm.hand,
        rightShoulder: rightArm.shoulder,
        rightElbow: rightArm.elbow,
        rightHand: rightArm.hand,
        leftHip: leftLeg.hip,
        leftKnee: leftLeg.knee,
        leftFoot: leftLeg.foot,
        leftSole: leftLeg.sole,
        rightHip: rightLeg.hip,
        rightKnee: rightLeg.knee,
        rightFoot: rightLeg.foot,
        rightSole: rightLeg.sole,
        lightstickProp,
        fanProp,
        towelProp,
        ribbonMesh,
        lsGlowSprite,
        firstPersonHideList,
        halo,
        micRing
    };

    if (typeof currentMode === 'string') {
        setRigOutfitMode(rig, currentMode === 'temple' ? 'temple' : 'meeting');
    }
    return rig;
}

function setRigOutfitMode() {
    // Giữ nguyên tạo hình trắng trơn tinh giản ở cả chế độ Họp và Chùa
}

function setRigShirtColor(rig, hexColor) {
    if (!rig || typeof hexColor !== 'number') return;
    if (rig.bodyMat) rig.bodyMat.color.setHex(hexColor);
}

function setRigPropVisible(rig, propType) {
    if (!rig) return;
    if (rig.lightstickProp) rig.lightstickProp.visible = (propType === 'lightstick');
    if (rig.fanProp) rig.fanProp.visible = (propType === 'fan');
    if (rig.towelProp) rig.towelProp.visible = (propType === 'towel');
    if (rig.ribbonMesh) rig.ribbonMesh.visible = (propType === 'ribbon');
}

function pinRigFeetToGround(rig, extraLift = 0) {
    if (!rig || !rig.leftSole || !rig.rightSole || !rig.root || !rig.pelvis) return;
    rig.root.updateMatrixWorld(true);
    const lY = rig.leftSole.getWorldPosition(new THREE.Vector3()).y;
    const rY = rig.rightSole.getWorldPosition(new THREE.Vector3()).y;
    const minSoleY = Math.min(lY, rY);
    const targetGroundY = rig.root.position.y + extraLift;
    const err = minSoleY - targetGroundY;
    rig.pelvis.position.y -= err;
    if (rig.blobShadow) {
        rig.blobShadow.position.y = Math.max(0.008, extraLift * 0.08);
        const s = Math.max(0.55, 1.0 - extraLift * 0.45);
        rig.blobShadow.scale.set(s, s, 1);
    }
}

// Khử xuyên đầu to (headR ~ 0.275) khi giơ tay / nhảy / múa quạt
function preventArmHeadCollision(rig) {
    if (!rig) return;
    [rig.leftShoulder, rig.rightShoulder].forEach((sh, idx) => {
        if (!sh) return;
        const sign = idx === 0 ? -1 : 1;
        // Giữ cánh tay mở ra khi giơ cao qua vai để không đâm vào đầu cầu
        if (Math.abs(sh.rotation.x) > 1.2 || sh.rotation.z * sign > 1.35) {
            sh.rotation.z += sign * 0.12;
        }
    });
}

function updateBabyDynamicRibbon(rig, t) {
    if (!rig || !rig.ribbonMesh || !rig.ribbonMesh.visible) return;
    rig.ribbonMesh.rotation.z = Math.sin(t * 7.2) * 0.35;
    rig.ribbonMesh.rotation.x = 0.24 + Math.cos(t * 5.6) * 0.16;
}

// =========================================================================
// DAMPING & HÀM CHUYỂN ĐỘNG HÌNH THỂ (POSES & ANIMATION)
// =========================================================================

function dampEuler(euler, tx, ty, tz, speed, dt) {
    const f = 1 - Math.exp(-speed * Math.min(dt, 0.05));
    euler.x += (tx - euler.x) * f;
    euler.y += (ty - euler.y) * f;
    euler.z += (tz - euler.z) * f;
}

function dampVec3(vec, tx, ty, tz, speed, dt) {
    const f = 1 - Math.exp(-speed * Math.min(dt, 0.05));
    vec.x += (tx - vec.x) * f;
    vec.y += (ty - vec.y) * f;
    vec.z += (tz - vec.z) * f;
}

function dampAngle(cur, target, speed, dt) {
    const f = 1 - Math.exp(-speed * Math.min(dt, 0.05));
    let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * f;
}

function smoothWindow(x, start, end) {
    if (x <= start || x >= end) return 0;
    const mid = (start + end) * 0.5;
    const half = (end - start) * 0.5;
    const u = 1 - Math.abs(x - mid) / half;
    return u * u * (3 - 2 * u);
}

function lerpVal(a, b, t) {
    return a + (b - a) * t;
}

function applyIdlePoseToRig(rig, elapsed = 0, delta = 0.016, handRaised = false) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    const breath = Math.sin(elapsed * 2.1);
    const sway = Math.sin(elapsed * 1.15);

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + breath * 0.006, 0, 12, delta);
    dampEuler(rig.pelvis.rotation, 0, sway * 0.025, 0, 10, delta);
    dampEuler(rig.torso.rotation, breath * 0.018, 0, sway * 0.016, 10, delta);
    dampEuler(rig.head.rotation, breath * 0.02 + Math.sin(elapsed * 0.8) * 0.025, Math.sin(elapsed * 0.65) * 0.04, sway * 0.018, 8, delta);

    dampEuler(rig.leftShoulder.rotation, 0.05 + breath * 0.02, 0, -0.33 - breath * 0.015, 11, delta);
    dampEuler(rig.leftElbow.rotation, -0.10, 0, 0, 11, delta);

    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, 0.05 + breath * 0.02, 0, 0.33 + breath * 0.015, 11, delta);
        dampEuler(rig.rightElbow.rotation, -0.10, 0, 0, 11, delta);
    }

    dampEuler(rig.leftHip.rotation, 0, 0, -0.085, 12, delta);
    dampEuler(rig.leftKnee.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.leftFoot.rotation, 0, 0, 0, 12, delta);

    dampEuler(rig.rightHip.rotation, 0, 0, 0.085, 12, delta);
    dampEuler(rig.rightKnee.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.rightFoot.rotation, 0, 0, 0, 12, delta);

    pinRigFeetToGround(rig);
}

function applyWalkRunPoseToRig(rig, elapsed = 0, delta = 0.016, moveMag = 1, isRunning = false, turnBank = 0, handRaised = false) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;

    const freq = isRunning ? 11.2 : 7.6;
    const phase = elapsed * freq;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const blend = Math.min(1, moveMag);

    const strideAmp = (isRunning ? 0.68 : 0.44) * blend;
    const kneeAmp = (isRunning ? 0.92 : 0.56) * blend;
    const armAmp = (isRunning ? 0.72 : 0.42) * blend;
    const bounce = Math.abs(s) * (isRunning ? 0.036 : 0.018) * blend;
    const leanFwd = (isRunning ? 0.16 : 0.06) * blend;
    const bank = Math.max(-0.18, Math.min(0.18, turnBank || 0));

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + bounce, 0, 18, delta);
    dampEuler(rig.pelvis.rotation, 0, -s * 0.08 * blend, bank * 0.45, 16, delta);
    dampEuler(rig.torso.rotation, leanFwd, s * 0.10 * blend, -s * 0.04 * blend + bank * 0.25, 16, delta);
    dampEuler(rig.head.rotation, -leanFwd * 0.45, -s * 0.05 * blend, 0, 14, delta);

    // Tay đánh đối xứng chân
    dampEuler(rig.leftShoulder.rotation, -s * armAmp + 0.08, 0, -0.34, 18, delta);
    dampEuler(rig.leftElbow.rotation, isRunning ? -0.78 : -0.28 - Math.max(0, -s) * 0.16, 0, 0, 18, delta);

    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, s * armAmp + 0.08, 0, 0.34, 18, delta);
        dampEuler(rig.rightElbow.rotation, isRunning ? -0.78 : -0.28 - Math.max(0, s) * 0.16, 0, 0, 18, delta);
    }

    // Chân sải nhịp nhàng
    const lHipX = s * strideAmp;
    const rHipX = -s * strideAmp;
    const lKnee = Math.max(0.02, -c * kneeAmp + 0.14 * blend);
    const rKnee = Math.max(0.02, c * kneeAmp + 0.14 * blend);

    dampEuler(rig.leftHip.rotation, lHipX, 0, -0.065, 18, delta);
    dampEuler(rig.leftKnee.rotation, lKnee, 0, 0, 18, delta);
    dampEuler(rig.leftFoot.rotation, -lHipX * 0.35, 0, 0, 18, delta);

    dampEuler(rig.rightHip.rotation, rHipX, 0, 0.065, 18, delta);
    dampEuler(rig.rightKnee.rotation, rKnee, 0, 0, 18, delta);
    dampEuler(rig.rightFoot.rotation, -rHipX * 0.35, 0, 0, 18, delta);

    pinRigFeetToGround(rig, isRunning ? bounce * 0.65 : 0);
}

function applyRaisedHandOverlay(rig, elapsed, alpha = 1) {
    if (!rig || !rig.rightShoulder) return;
    const wave = Math.sin(elapsed * 5.2) * 0.12;
    rig.rightShoulder.rotation.x = lerpVal(rig.rightShoulder.rotation.x, -2.15, alpha);
    rig.rightShoulder.rotation.z = lerpVal(rig.rightShoulder.rotation.z, 0.48 + wave, alpha);
    rig.rightElbow.rotation.x = lerpVal(rig.rightElbow.rotation.x, -0.35, alpha);
    preventArmHeadCollision(rig);
}

function applyJumpOverlay(rig, jumpY = 0, jumpVel = 0, delta = 0.016) {
    if (!rig) return;
    const tuck = Math.max(0, Math.min(1, jumpY * 1.1));
    if (jumpY > 0.015) {
        dampEuler(rig.leftHip.rotation, -0.45 * tuck, 0, -0.09, 16, delta);
        dampEuler(rig.leftKnee.rotation, 0.72 * tuck, 0, 0, 16, delta);
        dampEuler(rig.rightHip.rotation, -0.45 * tuck, 0, 0.09, 16, delta);
        dampEuler(rig.rightKnee.rotation, 0.72 * tuck, 0, 0, 16, delta);
        dampEuler(rig.leftShoulder.rotation, -0.35 * tuck, 0, -0.58 * tuck - 0.25, 16, delta);
        dampEuler(rig.rightShoulder.rotation, -0.35 * tuck, 0, 0.58 * tuck + 0.25, 16, delta);
        rig.pelvis.position.y = BLANK_PELVIS_Y;
    }
    if (rig.blobShadow) {
        const s = Math.max(0.45, 1.0 - jumpY * 0.45);
        rig.blobShadow.scale.set(s, s, 1);
    }
}

function applySittingPoseToRig(rig, elapsed = 0, delta = 0.016, handRaised = false) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    const breath = Math.sin(elapsed * 2.0) * 0.015;

    dampVec3(rig.pelvis.position, 0, 0.43, 0, 12, delta);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.torso.rotation, 0.04 + breath, 0, 0, 12, delta);
    dampEuler(rig.head.rotation, breath * 0.8, Math.sin(elapsed * 0.7) * 0.05, 0, 10, delta);

    dampEuler(rig.leftShoulder.rotation, -0.32, 0, -0.28, 12, delta);
    dampEuler(rig.leftElbow.rotation, -0.52, 0, 0, 12, delta);
    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, -0.32, 0, 0.28, 12, delta);
        dampEuler(rig.rightElbow.rotation, -0.52, 0, 0, 12, delta);
    }

    dampEuler(rig.leftHip.rotation, -1.42, 0, -0.09, 14, delta);
    dampEuler(rig.leftKnee.rotation, 1.44, 0, 0, 14, delta);
    dampEuler(rig.leftFoot.rotation, 0, 0, 0, 14, delta);

    dampEuler(rig.rightHip.rotation, -1.42, 0, 0.09, 14, delta);
    dampEuler(rig.rightKnee.rotation, 1.44, 0, 0, 14, delta);
    dampEuler(rig.rightFoot.rotation, 0, 0, 0, 14, delta);
}

function applyMeditatePoseToRig(rig, elapsed = 0, delta = 0.016) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    const breath = Math.sin(elapsed * 1.35) * 0.018;
    if (rig.halo) {
        rig.halo.material.opacity = Math.min(0.85, (rig.halo.material.opacity || 0) + delta * 1.5);
        rig.halo.position.y = 1.24 + breath * 0.8;
    }

    dampVec3(rig.pelvis.position, 0, 0.19, 0, 10, delta);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, 10, delta);
    dampEuler(rig.torso.rotation, 0.02 + breath, 0, 0, 10, delta);
    dampEuler(rig.head.rotation, 0.10 + breath * 0.6, 0, 0, 10, delta);

    // Hai tay đặt dịu lên đùi
    dampEuler(rig.leftShoulder.rotation, -0.36, -0.18, -0.26, 10, delta);
    dampEuler(rig.leftElbow.rotation, -0.82, 0, 0, 10, delta);
    dampEuler(rig.rightShoulder.rotation, -0.36, 0.18, 0.26, 10, delta);
    dampEuler(rig.rightElbow.rotation, -0.82, 0, 0, 10, delta);

    // Khoanh chân kiết già mềm mại
    dampEuler(rig.leftHip.rotation, -1.28, -0.52, -0.32, 12, delta);
    dampEuler(rig.leftKnee.rotation, 1.88, 0, 0, 12, delta);
    dampEuler(rig.rightHip.rotation, -1.28, 0.52, 0.32, 12, delta);
    dampEuler(rig.rightKnee.rotation, 1.88, 0, 0, 12, delta);
}

function applyBowPoseToRig(rig, timer = 0, elapsed = 0, delta = 0.016) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    const p = Math.min(1, Math.max(0, timer || 0) / 1.8);
    const bowCurve = Math.sin(p * Math.PI);

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y - 0.03 * bowCurve, 0, 12, delta);
    dampEuler(rig.torso.rotation, 0.68 * bowCurve, 0, 0, 12, delta);
    dampEuler(rig.head.rotation, 0.24 * bowCurve, 0, 0, 12, delta);

    // Chắp tay trước ngực khi cúi lễ
    dampEuler(rig.leftShoulder.rotation, -0.92 * bowCurve - 0.05, 0.34 * bowCurve, -0.22, 12, delta);
    dampEuler(rig.leftElbow.rotation, -1.15 * bowCurve - 0.10, 0, 0, 12, delta);
    dampEuler(rig.rightShoulder.rotation, -0.92 * bowCurve - 0.05, -0.34 * bowCurve, 0.22, 12, delta);
    dampEuler(rig.rightElbow.rotation, -1.15 * bowCurve - 0.10, 0, 0, 12, delta);

    dampEuler(rig.leftHip.rotation, -0.06 * bowCurve, 0, -0.085, 12, delta);
    dampEuler(rig.leftKnee.rotation, 0.12 * bowCurve, 0, 0, 12, delta);
    dampEuler(rig.rightHip.rotation, -0.06 * bowCurve, 0, 0.085, 12, delta);
    dampEuler(rig.rightKnee.rotation, 0.12 * bowCurve, 0, 0, 12, delta);
    pinRigFeetToGround(rig);
}

function applyGasshoPoseToRig(rig, timer = 0, elapsed = 0, delta = 0.016) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    const breath = Math.sin(elapsed * 1.8) * 0.014;

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y, 0, 12, delta);
    dampEuler(rig.torso.rotation, 0.08 + breath, 0, 0, 12, delta);
    dampEuler(rig.head.rotation, 0.12 + breath * 0.5, 0, 0, 12, delta);

    dampEuler(rig.leftShoulder.rotation, -0.96, 0.44, -0.18, 14, delta);
    dampEuler(rig.leftElbow.rotation, -1.32, 0, 0, 14, delta);
    dampEuler(rig.rightShoulder.rotation, -0.96, -0.44, 0.18, 14, delta);
    dampEuler(rig.rightElbow.rotation, -1.32, 0, 0, 14, delta);

    dampEuler(rig.leftHip.rotation, 0, 0, -0.085, 12, delta);
    dampEuler(rig.leftKnee.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.rightHip.rotation, 0, 0, 0.085, 12, delta);
    dampEuler(rig.rightKnee.rotation, 0, 0, 0, 12, delta);
    pinRigFeetToGround(rig);
}

function resetStandingPose(rig) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    rig.pelvis.position.set(0, BLANK_PELVIS_Y, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.torso.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, 0, 0);
    rig.leftShoulder.rotation.set(0, 0, -0.33);
    rig.leftElbow.rotation.set(0, 0, 0);
    rig.rightShoulder.rotation.set(0, 0, 0.33);
    rig.rightElbow.rotation.set(0, 0, 0);
    rig.leftHip.rotation.set(0, 0, -0.085);
    rig.leftKnee.rotation.set(0, 0, 0);
    rig.leftFoot.rotation.set(0, 0, 0);
    rig.rightHip.rotation.set(0, 0, 0.085);
    rig.rightKnee.rotation.set(0, 0, 0);
    rig.rightFoot.rotation.set(0, 0, 0);
    pinRigFeetToGround(rig);
}

// =========================================================================
// HỆ THỐNG ĐỘNG TÁC QUẨY / NHẢY (DANCES & JUMP)
// =========================================================================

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
    if (charState.action === 'SIT' || charState.action === 'MEDITATE') {
        charState.action = 'IDLE';
    }
    if (!DANCE_LABELS[danceKey]) return;
    if (charState.action === 'DANCE' && charState.dance === danceKey) {
        charState.action = 'IDLE';
        charState.dance = null;
        if (playerRig) setRigPropVisible(playerRig, 'none');
        showToast('⏸ Đã dừng điệu nhảy');
    } else {
        charState.action = 'DANCE';
        charState.dance = danceKey;
        charState.danceStartTime = performance.now() * 0.001;
        showToast(`🔥 Đang quẩy: ${DANCE_LABELS[danceKey]}`);
    }
    updateWorldModeUI();
    broadcastMyState(true);
}

function triggerAvatarJump() {
    if (charState.jumpY > 0.05) return;
    if (charState.action === 'SIT' || charState.action === 'MEDITATE') {
        charState.action = 'IDLE';
        updateWorldModeUI();
    }
    charState.jumpVel = 5.4;
    charState.jumpY = 0.01;
    broadcastMyState(true);
}

function applyDanceAnimationToRig(rig, danceMode, t = 0, dt = 0.016) {
    if (!rig) return;
    if (rig.halo) rig.halo.material.opacity = 0;

    if (danceMode === 'fan') setRigPropVisible(rig, 'fan');
    else if (danceMode === 'towel') setRigPropVisible(rig, 'towel');
    else if (danceMode === 'lightstick') setRigPropVisible(rig, 'lightstick');
    else if (danceMode === 'dieu_no') setRigPropVisible(rig, 'ribbon');
    else setRigPropVisible(rig, 'none');

    let lift = 0;

    if (danceMode === 'lightstick') {
        const beat = Math.sin(t * 7.2);
        const hop = Math.abs(Math.sin(t * 3.6)) * 0.04;
        lift = hop;
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + hop, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.05, beat * 0.14, beat * 0.08, 16, dt);
        dampEuler(rig.head.rotation, beat * 0.12, -beat * 0.08, 0, 14, dt);
        dampEuler(rig.rightShoulder.rotation, -1.85 + beat * 0.36, 0, 0.45 + Math.cos(t * 7.2) * 0.25, 18, dt);
        dampEuler(rig.rightElbow.rotation, -0.45, 0, 0, 18, dt);
        dampEuler(rig.leftShoulder.rotation, -0.4, 0, -0.45 - beat * 0.18, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.65, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, Math.max(0, -beat) * 0.16, 0, -0.09, 16, dt);
        dampEuler(rig.leftKnee.rotation, Math.max(0, -beat) * 0.28, 0, 0, 16, dt);
        dampEuler(rig.rightHip.rotation, Math.max(0, beat) * 0.16, 0, 0.09, 16, dt);
        dampEuler(rig.rightKnee.rotation, Math.max(0, beat) * 0.28, 0, 0, 16, dt);
        if (rig.lsGlowSprite) rig.lsGlowSprite.material.opacity = 0.75 + Math.sin(t * 14) * 0.25;
    } else if (danceMode === 'fan') {
        const fan = Math.sin(t * 9.5);
        const sway = Math.sin(t * 3.8);
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + Math.abs(sway) * 0.02, 0, 14, dt);
        dampEuler(rig.torso.rotation, 0.04, sway * 0.22, sway * 0.08, 14, dt);
        dampEuler(rig.head.rotation, 0.06, -sway * 0.15, sway * 0.06, 12, dt);
        dampEuler(rig.rightShoulder.rotation, -1.25 + fan * 0.28, -0.25, 0.42 + fan * 0.22, 18, dt);
        dampEuler(rig.rightElbow.rotation, -0.85 - fan * 0.22, 0, 0, 18, dt);
        dampEuler(rig.leftShoulder.rotation, -0.25, 0.25, -0.38, 14, dt);
        dampEuler(rig.leftElbow.rotation, -0.95, 0, 0, 14, dt);
        dampEuler(rig.leftHip.rotation, 0.06 * sway, 0, -0.10, 14, dt);
        dampEuler(rig.leftKnee.rotation, 0.12, 0, 0, 14, dt);
        dampEuler(rig.rightHip.rotation, -0.06 * sway, 0, 0.10, 14, dt);
        dampEuler(rig.rightKnee.rotation, 0.12, 0, 0, 14, dt);
    } else if (danceMode === 'towel') {
        const spin = t * 9.2;
        const hop = Math.abs(Math.sin(t * 4.6)) * 0.055;
        lift = hop;
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + hop, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.06, Math.sin(t * 4.6) * 0.18, 0, 16, dt);
        dampEuler(rig.head.rotation, Math.sin(t * 4.6) * 0.12, 0, 0, 14, dt);
        dampEuler(rig.rightShoulder.rotation, -2.05 + Math.cos(spin) * 0.45, 0, 0.52 + Math.sin(spin) * 0.42, 20, dt);
        dampEuler(rig.rightElbow.rotation, -0.32, 0, 0, 20, dt);
        dampEuler(rig.leftShoulder.rotation, -0.5, 0, -0.62, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.55, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, 0.18 * Math.sin(t * 4.6), 0, -0.10, 16, dt);
        dampEuler(rig.rightHip.rotation, -0.18 * Math.sin(t * 4.6), 0, 0.10, 16, dt);
    } else if (danceMode === 'hiphop') {
        const groove = Math.sin(t * 6.5);
        const bounce = Math.abs(Math.sin(t * 6.5)) * 0.045;
        dampVec3(rig.pelvis.position, groove * 0.03, BLANK_PELVIS_Y - 0.03 + bounce, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.12 + bounce * 1.4, groove * 0.24, groove * 0.12, 16, dt);
        dampEuler(rig.head.rotation, 0.12 * Math.sin(t * 13), -groove * 0.12, 0, 16, dt);
        dampEuler(rig.leftShoulder.rotation, -0.65 + groove * 0.45, 0, -0.52, 16, dt);
        dampEuler(rig.leftElbow.rotation, -1.05, 0, 0, 16, dt);
        dampEuler(rig.rightShoulder.rotation, -0.65 - groove * 0.45, 0, 0.52, 16, dt);
        dampEuler(rig.rightElbow.rotation, -1.05, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, -0.18 + Math.max(0, groove) * 0.22, 0, -0.12, 16, dt);
        dampEuler(rig.leftKnee.rotation, 0.36 + Math.max(0, groove) * 0.25, 0, 0, 16, dt);
        dampEuler(rig.rightHip.rotation, -0.18 + Math.max(0, -groove) * 0.22, 0, 0.12, 16, dt);
        dampEuler(rig.rightKnee.rotation, 0.36 + Math.max(0, -groove) * 0.25, 0, 0, 16, dt);
    } else if (danceMode === 'run') {
        const p = t * 11.5;
        const s = Math.sin(p);
        const c = Math.cos(p);
        lift = Math.abs(s) * 0.04;
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + lift, 0, 18, dt);
        dampEuler(rig.torso.rotation, 0.16, s * 0.15, 0, 18, dt);
        dampEuler(rig.head.rotation, -0.06, -s * 0.08, 0, 16, dt);
        dampEuler(rig.leftShoulder.rotation, -s * 0.85, 0, -0.35, 20, dt);
        dampEuler(rig.leftElbow.rotation, -1.15, 0, 0, 20, dt);
        dampEuler(rig.rightShoulder.rotation, s * 0.85, 0, 0.35, 20, dt);
        dampEuler(rig.rightElbow.rotation, -1.15, 0, 0, 20, dt);
        dampEuler(rig.leftHip.rotation, s * 0.72 - 0.15, 0, -0.07, 20, dt);
        dampEuler(rig.leftKnee.rotation, Math.max(0.1, -c * 0.95 + 0.3), 0, 0, 20, dt);
        dampEuler(rig.rightHip.rotation, -s * 0.72 - 0.15, 0, 0.07, 20, dt);
        dampEuler(rig.rightKnee.rotation, Math.max(0.1, c * 0.95 + 0.3), 0, 0, 20, dt);
    } else if (danceMode === 'breakdance') {
        const spin = t * 4.8;
        const kick = Math.sin(t * 9.6);
        dampVec3(rig.pelvis.position, 0, 0.36 + Math.abs(kick) * 0.05, 0, 16, dt);
        dampEuler(rig.pelvis.rotation, 0.25, spin, 0.12, 16, dt);
        dampEuler(rig.torso.rotation, 0.22, Math.sin(spin) * 0.25, 0, 16, dt);
        dampEuler(rig.head.rotation, -0.18, 0, 0, 14, dt);
        dampEuler(rig.leftShoulder.rotation, -1.25, 0, -0.78, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.35, 0, 0, 16, dt);
        dampEuler(rig.rightShoulder.rotation, -1.25, 0, 0.78, 16, dt);
        dampEuler(rig.rightElbow.rotation, -0.35, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, -0.85 + Math.max(0, kick) * 0.55, 0, -0.24, 18, dt);
        dampEuler(rig.leftKnee.rotation, 0.75 - Math.max(0, kick) * 0.55, 0, 0, 18, dt);
        dampEuler(rig.rightHip.rotation, -0.85 + Math.max(0, -kick) * 0.55, 0, 0.24, 18, dt);
        dampEuler(rig.rightKnee.rotation, 0.75 - Math.max(0, -kick) * 0.55, 0, 0, 18, dt);
    } else if (danceMode === 'dieu_no') {
        const w = Math.sin(t * 5.4);
        const hop = Math.abs(Math.sin(t * 5.4)) * 0.032;
        lift = hop;
        dampVec3(rig.pelvis.position, w * 0.02, BLANK_PELVIS_Y + hop, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.05, w * 0.28, w * 0.12, 16, dt);
        dampEuler(rig.head.rotation, Math.sin(t * 10.8) * 0.08, -w * 0.12, w * 0.14, 14, dt);
        dampEuler(rig.leftShoulder.rotation, -1.35 + w * 0.28, 0.2, -0.78, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.58, 0, 0, 16, dt);
        dampEuler(rig.rightShoulder.rotation, -1.35 - w * 0.28, -0.2, 0.78, 16, dt);
        dampEuler(rig.rightElbow.rotation, -0.58, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, Math.max(0, w) * 0.28, 0, -0.10, 16, dt);
        dampEuler(rig.leftKnee.rotation, Math.max(0, w) * 0.45, 0, 0, 16, dt);
        dampEuler(rig.rightHip.rotation, Math.max(0, -w) * 0.28, 0, 0.10, 16, dt);
        dampEuler(rig.rightKnee.rotation, Math.max(0, -w) * 0.45, 0, 0, 16, dt);
        updateBabyDynamicRibbon(rig, t);
    }

    preventArmHeadCollision(rig);
    if (danceMode !== 'breakdance') {
        pinRigFeetToGround(rig, lift);
    }
}

function toggleCameraViewMode() {
    cameraViewMode = cameraViewMode === '3rd' ? '1st' : '3rd';
    if (playerRig && playerRig.firstPersonHideList) {
        const show = cameraViewMode !== '1st';
        playerRig.firstPersonHideList.forEach(mesh => {
            if (mesh) mesh.visible = show;
        });
    }
    const btn = document.getElementById('hud-cam-btn');
    if (btn) {
        btn.innerText = cameraViewMode === '1st' ? '👁️ Góc nhìn: 1st' : '🎥 Góc nhìn: 3rd';
    }
    showToast(cameraViewMode === '1st' ? '👁️ Đã chuyển sang góc nhìn Thứ 1' : '🎥 Đã chuyển sang góc nhìn Thứ 3');
}
