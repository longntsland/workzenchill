// =========================================================================
// 3D Meeting Room, Auditorium, Cinema & Bar Lounge Builders
// Module: src/worlds/meetingRooms.js
// =========================================================================

// ------------------ HỆ THỐNG DỰNG 4 KHÔNG GIAN 3D ------------------
let musicStageLasers = [];
let musicLoungeDiscoBall = null;
let musicLoungeDiscoLights = [];
let musicLoungeDiscoSparkles = null;
let musicLoungeDiscoCenterLight = null;

// Quản lý làm mờ vật thể chắn tầm nhìn giữa Camera và Nhân Vật (Camera Occlusion Fading)
let occludedMeshesMap = new Map();
const occlusionRaycaster = new THREE.Raycaster();
const VALID_ROOM_TYPES = ['meeting_room', 'auditorium', 'cinema', 'music_lounge'];
const ROOM_TYPE_META = {
    meeting_room: {
        btnHost: '🔥 Loại phòng: HELL ▾',
        btnGuest: '🔥 HELL',
        hudTitle: '🔥 HELL 3D',
        toast: '🔥 Đã vào HELL (Tường ghi nhạt, thảm ghi đậm, bàn gỗ óc chó)',
        fogColor: 0xcad0d8,
        fogDensity: 0.015,
        clearColor: 0xc4cbd5,
        spawnX: -3.2, spawnY: 0, spawnZ: 4.2
    },
    auditorium: {
        btnHost: '🏛️ Loại phòng: HỘI TRƯỜNG ▾',
        btnGuest: '🏛️ HỘI TRƯỜNG',
        hudTitle: '🏛️ HỘI TRƯỜNG 3D',
        toast: '🏛️ Đã vào HỘI TRƯỜNG LỚN (Sàn gỗ óc chó, rèm nhung đỏ đậm, ghế vàng đất)',
        fogColor: 0x2b1d0c,
        fogDensity: 0.012,
        clearColor: 0x1c1208,
        spawnX: -5.4, spawnY: 0, spawnZ: 6.5
    },
    cinema: {
        btnHost: '🎬 Loại phòng: CINEMA ▾',
        btnGuest: '🎬 CINEMA',
        hudTitle: '🎬 CINEMA 3D',
        toast: '🎬 Đã vào CINEMA 3D (Rạp chiếu phim giật cấp, đèn LED hắt bậc thang)',
        fogColor: 0x070a12,
        fogDensity: 0.018,
        clearColor: 0x05070c,
        spawnX: 0, spawnY: 0, spawnZ: -4.2
    },
    music_lounge: {
        btnHost: '🍸 Loại phòng: BAR ▾',
        btnGuest: '🍸 BAR',
        hudTitle: '🍸 BAR 3D (Disco & Music Lounge)',
        toast: '🍸 Đã vào BAR 3D (Quả cầu disco lấp lánh cực mạnh, đèn RGB & sân khấu nhảy)',
        fogColor: 0x120724,
        fogDensity: 0.015,
        clearColor: 0x0b0418,
        spawnX: 0, spawnY: 0, spawnZ: 4.5
    }
};

function normalizeRoomType(type) {
    return VALID_ROOM_TYPES.includes(type) ? type : 'meeting_room';
}

function setGatewayRoomType(type) {
    currentRoomType = normalizeRoomType(type);
    updateRoomTypeHUD();
}

function updateRoomTypeHUD() {
    const meta = ROOM_TYPE_META[normalizeRoomType(currentRoomType)];
    const topBtn = document.getElementById('btn-room-type');
    if (topBtn && meta) {
        topBtn.innerHTML = playerRole === 'host' ? meta.btnHost : meta.btnGuest;
    }
    const title = document.getElementById('hud-title');
    if (title && currentMode === 'meeting' && meta) {
        title.innerText = meta.hudTitle;
    }
    const cardMap = {
        meeting_room: 'card-room-meeting',
        auditorium: 'card-room-auditorium',
        cinema: 'card-room-cinema',
        music_lounge: 'card-room-music'
    };
    Object.keys(cardMap).forEach(k => {
        const el = document.getElementById(cardMap[k]);
        if (el) el.classList.toggle('selected-room-card', currentRoomType === k);
    });
}

function openRoomTypeModal() {
    if (!requireHostPermission()) return;
    updateRoomTypeHUD();
    const m = document.getElementById('room-type-modal');
    if (m) m.style.display = 'flex';
}
function closeRoomTypeModal() {
    const m = document.getElementById('room-type-modal');
    if (m) m.style.display = 'none';
}

function applyCurrentRoomAtmosphere() {
    const meta = ROOM_TYPE_META[normalizeRoomType(currentRoomType)];
    if (!meta || currentMode !== 'meeting') return;
    if (scene.fog) {
        scene.fog.color.setHex(meta.fogColor);
        scene.fog.density = meta.fogDensity;
    }
    renderer.setClearColor(meta.clearColor, 1);
}

function selectMeetingRoomType(type, fromNetwork = false) {
    if (!fromNetwork && !requireHostPermission()) return;
    const normalized = normalizeRoomType(type);
    const changed = (currentRoomType !== normalized);
    currentRoomType = normalized;
    closeRoomTypeModal();

    charState.jumpY = 0;
    charState.jumpVel = 0;
    if (charState.action === 'SIT') {
        charState.action = 'IDLE';
        charState.seatedChair = null;
        resetStandingPose(playerRig);
    }
    if (normalized !== 'music_lounge' && charState.action === 'DANCE') {
        charState.action = 'IDLE';
        charState.dance = 'none';
        resetStandingPose(playerRig);
        setRigPropVisible(playerRig, 'none');
    }
    rebuildDynamicMeeting();
    if (currentMode === 'meeting') {
        applyCurrentRoomAtmosphere();
        if (changed) {
            const meta = ROOM_TYPE_META[currentRoomType];
            charState.pos.set(
                meta && typeof meta.spawnX === 'number' ? meta.spawnX : 0,
                meta && typeof meta.spawnY === 'number' ? meta.spawnY : 0,
                meta ? meta.spawnZ : 4.5
            );
            camYaw = 0;
            camPitch = 0.22;
        }
    }
    renderDockButtons();
    if (!fromNetwork) {
        const meta = ROOM_TYPE_META[currentRoomType];
        broadcastScreenSync({ screenMode: 'room_type', roomType: currentRoomType });
        broadcastMyState(true);
        if (meta) showToast(meta.toast);
    }
}

function updateScreenPlacement(w, h, x, y, z) {
    TV_W = w; TV_H = h;
    TV_POS.x = x; TV_POS.y = y; TV_POS.z = z;
    if (cssScreenObj) {
        cssScreenObj.position.set(x, y, z);
        cssScreenObj.scale.setScalar(w / LED_IFRAME_W);
    }
    if (screenDisplayMesh) {
        if (screenDisplayMesh.geometry) screenDisplayMesh.geometry.dispose();
        screenDisplayMesh.geometry = new THREE.PlaneGeometry(w, h);
        screenDisplayMesh.position.set(x, y, z);
    }
    if (tvHoleMesh) {
        if (tvHoleMesh.geometry) tvHoleMesh.geometry.dispose();
        tvHoleMesh.geometry = new THREE.PlaneGeometry(w, h);
        tvHoleMesh.position.set(x, y, z);
    }
}

// Tạo thảm sàn Phòng Họp màu ghi đậm (Dark Charcoal Grey Carpet) sang trọng, dệt thảm đan chéo
function createWhiteRoomCarpetTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    // Tông thảm màu ghi đậm chuẩn văn phòng hội nghị cao cấp
    ctx.fillStyle = '#33373e';
    ctx.fillRect(0, 0, 512, 512);

    // Các ô dệt sợi thảm đan chéo màu ghi đậm đan xen
    const tileSize = 16;
    for (let y = 0; y < 512; y += tileSize) {
        for (let x = 0; x < 512; x += tileSize) {
            const isEven = ((x / tileSize) + (y / tileSize)) % 2 === 0;
            ctx.fillStyle = isEven ? '#3a3f47' : '#2b2f35';
            ctx.fillRect(x, y, tileSize, tileSize);
            // Sợi dệt nổi nhẹ
            ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
            ctx.fillRect(x, y, tileSize, 1);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
            ctx.fillRect(x, y + tileSize - 1, tileSize, 1);
        }
    }

    // Vùng thảm nỉ ghi đậm dưới chân bàn họp tạo điểm nhấn êm ái
    ctx.fillStyle = '#26292f';
    ctx.fillRect(140, 140, 232, 232);
    ctx.strokeStyle = '#4b525d';
    ctx.lineWidth = 3;
    ctx.strokeRect(140, 140, 232, 232);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.needsUpdate = true;
    return tex;
}

// Tạo họa tiết tường bên trái Phòng Họp trên nền tường màu ghi nhạt
function createWhiteWallGraphicTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d5d9e0';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
        const x = 60 + i * 68;
        ctx.beginPath();
        ctx.arc(x, 120 + (i % 3) * 60, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, 142 + (i % 3) * 60);
        ctx.lineTo(x + 35, 210 + (i % 2) * 50);
        ctx.stroke();
    }
    ctx.fillStyle = '#65a30d';
    ctx.font = '900 92px Big Shoulders Display, sans-serif';
    ctx.fillText('INNOVATION SPACE', 160, 310);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(160, 335, 290, 14);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
}

// Tạo sàn gỗ màu nâu đậm gỗ óc chó cho Hội Trường (Dark Walnut Wood Flooring)
function createGoldenAuditoriumFloorTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const ctx = c.getContext('2d');
    // Tông nền gỗ óc chó nâu đậm trầm ấm, chiều sâu cao (#3b2416)
    ctx.fillStyle = '#3a2415';
    ctx.fillRect(0, 0, 1024, 1024);

    // Các mảng vân mây óc chó sẫm màu tự nhiên
    const clouds = [
        { x: 220, y: 280, rx: 340, ry: 150, rot: 0.14, col: 'rgba(74, 46, 28, 0.55)' },
        { x: 740, y: 200, rx: 380, ry: 170, rot: -0.10, col: 'rgba(46, 28, 16, 0.60)' },
        { x: 360, y: 780, rx: 440, ry: 190, rot: -0.06, col: 'rgba(82, 52, 32, 0.52)' },
        { x: 880, y: 840, rx: 350, ry: 160, rot: 0.16, col: 'rgba(40, 24, 14, 0.58)' },
        { x: 512, y: 512, rx: 290, ry: 140, rot: 0.04, col: 'rgba(66, 41, 25, 0.48)' }
    ];
    clouds.forEach(cl => {
        ctx.save();
        ctx.translate(cl.x, cl.y);
        ctx.rotate(cl.rot);
        const g = ctx.createRadialGradient(0, 0, 25, 0, 0, cl.rx);
        g.addColorStop(0, cl.col);
        g.addColorStop(1, 'rgba(58, 36, 21, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, cl.rx, cl.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // Từng nan ván sàn gỗ óc chó ghép với mạch gỗ nâu sẫm
    const plankW = 32;
    for (let i = 0; i < 1024; i += plankW) {
        ctx.fillStyle = (Math.floor(i / plankW) % 2 === 0) ? 'rgba(92, 58, 36, 0.22)' : 'rgba(32, 19, 10, 0.25)';
        ctx.fillRect(i, 0, plankW - 1, 1024);
        ctx.fillStyle = 'rgba(18, 10, 5, 0.55)';
        ctx.fillRect(i + plankW - 1, 0, 1, 1024);
    }

    // Đường vân gỗ óc chó uốn lượn tinh xảo
    ctx.strokeStyle = 'rgba(24, 14, 7, 0.32)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 64; k++) {
        const startX = (k * 16) % 1024;
        ctx.beginPath();
        ctx.moveTo(startX, 0);
        ctx.bezierCurveTo(startX + 16, 320, startX - 18, 660, startX + 10, 1024);
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);
    tex.needsUpdate = true;
    return tex;
}

function buildMeetingRoomStatic() {
    meetingScreenCanvas = document.createElement('canvas');
    meetingScreenCanvas.width = 960;
    meetingScreenCanvas.height = 540;
    meetingScreenCtx = meetingScreenCanvas.getContext('2d');
    meetingScreenTexture = new THREE.CanvasTexture(meetingScreenCanvas);
    meetingScreenTexture.minFilter = THREE.LinearFilter;
    meetingScreenTexture.magFilter = THREE.LinearFilter;
    meetingScreenTexture.generateMipmaps = false;

    // Mặt hiển thị Slide/PDF/Video thiết bị/Ảnh/Màn hình chờ
    screenDisplayMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(TV_W, TV_H),
        new THREE.MeshBasicMaterial({ map: meetingScreenTexture, fog: false, toneMapped: false })
    );
    screenDisplayMesh.position.set(TV_POS.x, TV_POS.y, TV_POS.z);
    screenDisplayMesh.renderOrder = 1;
    meetingWorldGroup.add(screenDisplayMesh);

    // Tấm đục lỗ Depth Buffer cho CSS3D (YouTube / Google Drive)
    tvHoleMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(TV_W, TV_H),
        new THREE.MeshBasicMaterial({
            color: 0x000000,
            opacity: 0,
            blending: THREE.NoBlending,
            depthWrite: true,
            depthTest: true,
            fog: false,
            toneMapped: false
        })
    );
    tvHoleMesh.position.set(TV_POS.x, TV_POS.y, TV_POS.z);
    tvHoleMesh.renderOrder = 1;
    tvHoleMesh.visible = false;
    meetingWorldGroup.add(tvHoleMesh);

    renderStandbyScreen();
}

function buildOfficePlant(parentGroup, x, y, z, scale = 1.0) {
    const plantGroup = new THREE.Group();
    const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 * scale, 0.30 * scale, 0.88 * scale, 20),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
    );
    pot.position.y = 0.44 * scale;
    pot.castShadow = true;
    plantGroup.add(pot);

    const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.39 * scale, 0.39 * scale, 0.06 * scale, 18),
        new THREE.MeshStandardMaterial({ color: 0x3e2723 })
    );
    soil.position.y = 0.86 * scale;
    plantGroup.add(soil);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x388e3c, roughness: 0.35, side: THREE.DoubleSide });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.5 });
    for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * Math.PI * 2;
        const h = (1.1 + (i % 3) * 0.38) * scale;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * scale, 0.04 * scale, h, 8), stemMat);
        stem.position.set(Math.cos(angle) * 0.14 * scale, 0.85 * scale + h / 2, Math.sin(angle) * 0.14 * scale);
        stem.rotation.z = Math.cos(angle) * -0.22;
        stem.rotation.x = Math.sin(angle) * 0.22;
        plantGroup.add(stem);

        const blade = new THREE.Mesh(new THREE.SphereGeometry(0.38 * scale, 14, 12), leafMat);
        blade.scale.set(1.65, 0.12, 0.72);
        blade.position.set(Math.cos(angle) * 0.46 * scale, 0.88 * scale + h, Math.sin(angle) * 0.46 * scale);
        blade.rotation.y = -angle;
        blade.rotation.z = -0.35;
        plantGroup.add(blade);
    }
    plantGroup.position.set(x, y, z);
    plantGroup.traverse(o => { if (o.isMesh) o.renderOrder = 2; });
    parentGroup.add(plantGroup);
}

// Tạo ghế xoay văn phòng lưng lưới hiện đại cho Phòng Họp Trắng (theo ảnh 2)
function createModernOfficeSwivelChair(isExecutive = false) {
    const chair = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 });
    const darkCushionMat = new THREE.MeshStandardMaterial({ color: 0x2d323b, roughness: 0.65 });
    const meshBackMat = new THREE.MeshStandardMaterial({ color: isExecutive ? 0x272b33 : 0x9ca3af, roughness: 0.5 });
    const whiteFrameMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });

    // Chân sao 5 cánh mạ chrome + bánh xe
    const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.46, 14), chromeMat);
    centerPole.position.y = 0.26;
    chair.add(centerPole);
    for (let k = 0; k < 5; k++) {
        const ang = (k * Math.PI * 2) / 5;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.36), chromeMat);
        leg.position.set(Math.sin(ang) * 0.17, 0.06, Math.cos(ang) * 0.17);
        leg.rotation.y = ang;
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10), darkCushionMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(Math.sin(ang) * 0.33, 0.032, Math.cos(ang) * 0.33);
        chair.add(leg, wheel);
    }

    // Đệm ngồi
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.56), darkCushionMat);
    seat.position.y = 0.50;
    seat.castShadow = true;
    chair.add(seat);

    // Tay vịn chữ L
    [-0.31, 0.31].forEach(ax => {
        const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.04), chromeMat);
        armPost.position.set(ax, 0.62, 0.04);
        const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.34), darkCushionMat);
        armPad.position.set(ax, 0.74, 0.02);
        chair.add(armPost, armPad);
    });

    // Lưng tựa
    const backH = isExecutive ? 0.92 : 0.66;
    const backY = isExecutive ? 1.0 : 0.86;
    const backFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, backH, 0.06), isExecutive ? darkCushionMat : whiteFrameMat);
    backFrame.position.set(0, backY, 0.26);
    const backMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, backH - 0.08, 0.07), meshBackMat);
    backMesh.position.set(0, backY, 0.26);
    chair.add(backFrame, backMesh);
    return chair;
}

// Tạo ghế hội trường bọc nệm màu vàng đất sang trọng (Earthy Golden Ochre) chân trụ kim loại & tay vịn đen
function createYellowAuditoriumChair() {
    const chair = new THREE.Group();
    // Màu vàng đất nhã nhặn, sang trọng, chiều sâu cao theo yêu cầu
    const yellowFabricMat = new THREE.MeshStandardMaterial({ color: 0xc28b26, roughness: 0.58, metalness: 0.04 });
    const lightYellowTrim = new THREE.MeshStandardMaterial({ color: 0xd69e38, roughness: 0.52 });
    const blackArmMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.45 });
    const chromeBaseMat = new THREE.MeshStandardMaterial({ color: 0xc4cbd4, metalness: 0.82, roughness: 0.25 });

    // Chân trụ tròn mạ bạc bám sàn gỗ
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 18), chromeBaseMat);
    baseDisc.position.y = 0.015;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.46, 14), chromeBaseMat);
    stem.position.y = 0.24;
    chair.add(baseDisc, stem);

    // Đệm ngồi màu vàng
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.58), yellowFabricMat);
    seat.position.set(0, 0.49, 0);
    seat.castShadow = true;
    chair.add(seat);

    // Lưng tựa cao màu vàng hơi ngả nhẹ về sau (đặt ở +Z để người ngồi quay mặt về -Z là phía màn hình)
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.72, 0.11), yellowFabricMat);
    back.position.set(0, 0.88, 0.25);
    back.rotation.x = 0.08;
    const headTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.12), lightYellowTrim);
    headTrim.position.set(0, 1.16, 0.26);
    chair.add(back, headTrim);

    // Tay vịn vòng cung màu đen 2 bên
    [-0.33, 0.33].forEach(ax => {
        const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.42), blackArmMat);
        armTop.position.set(ax, 0.68, 0.04);
        const armFront = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.045), blackArmMat);
        armFront.position.set(ax, 0.58, -0.15);
        chair.add(armTop, armFront);
    });
    return chair;
}

function restoreOccludedMaterial(mesh, orig) {
    if (!mesh || !mesh.material || !orig) return;
    if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m, idx) => {
            const targetTrans = Array.isArray(orig.transparent) ? orig.transparent[idx] : orig.transparent;
            const transChanged = m.transparent !== targetTrans;
            m.opacity = Array.isArray(orig.opacity) ? orig.opacity[idx] : orig.opacity;
            m.transparent = targetTrans;
            m.depthWrite = Array.isArray(orig.depthWrite) ? orig.depthWrite[idx] : (orig.depthWrite !== undefined ? orig.depthWrite : true);
            if (transChanged) m.needsUpdate = true;
        });
    } else {
        const transChanged = mesh.material.transparent !== orig.transparent;
        mesh.material.opacity = orig.opacity;
        mesh.material.transparent = orig.transparent;
        mesh.material.depthWrite = orig.depthWrite !== undefined ? orig.depthWrite : true;
        if (transChanged) mesh.material.needsUpdate = true;
    }
}

function rebuildDynamicMeeting() {
    if (occludedMeshesMap) {
        occludedMeshesMap.forEach((orig, mesh) => restoreOccludedMaterial(mesh, orig));
        occludedMeshesMap.clear();
    }
    if (dynamicMeetingGroup) {
        meetingWorldGroup.remove(dynamicMeetingGroup);
        disposeObject3D(dynamicMeetingGroup);
    }
    dynamicMeetingGroup = new THREE.Group();
    meetingWorldGroup.add(dynamicMeetingGroup);
    chairs = [];
    meetingWalkables = [];
    musicStageLasers = [];
    musicLoungeDiscoBall = null;
    musicLoungeDiscoLights = [];
    musicLoungeDiscoSparkles = null;
    musicLoungeDiscoCenterLight = null;

    if (currentRoomType === 'auditorium') {
        buildYellowAuditoriumEnvironment(dynamicMeetingGroup);
    } else if (currentRoomType === 'cinema') {
        buildCinemaRoomEnvironment(dynamicMeetingGroup);
    } else if (currentRoomType === 'music_lounge') {
        buildMusicLoungeEnvironment(dynamicMeetingGroup);
    } else {
        buildWhiteMeetingRoomEnvironment(dynamicMeetingGroup);
    }
    dynamicMeetingGroup.traverse(o => { if (o.isMesh) o.renderOrder = 2; });
    updateRoomTypeHUD();
}

// =========================================================================
// MÔ PHỎNG 3: PHÒNG CHIẾU PHIM 3D (CINEMA RẠP MINI CAO CẤP)
// Tông xám than chì tối, đèn LED hắt bậc thang cam ấm, vách tiêu âm & ghế sofa da đỏ boóc-đô giật cấp kèm khay bắp nước
// =========================================================================
function createCinemaSeat() {
    const chair = new THREE.Group();
    const burgundyLeatherMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.42, metalness: 0.08 });
    const headrestMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.38 });
    const darkArmMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
    const cupMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 });
    const popcornBoxMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const popcornKernelMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // Đệm ghế da dày êm ái
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.68), darkArmMat);
    base.position.y = 0.18;
    const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.66), burgundyLeatherMat);
    seatCushion.position.set(0, 0.42, -0.02);
    seatCushion.castShadow = true;

    // Lưng ghế ngả nhẹ + gối tựa đầu phồng
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.16), burgundyLeatherMat);
    backrest.position.set(0, 0.84, 0.26);
    backrest.rotation.x = 0.10;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.18), headrestMat);
    headrest.position.set(0, 1.18, 0.29);
    chair.add(base, seatCushion, backrest, headrest);

    // Hai tay vịn bản rộng có hộc để cốc nước & hộp bắp rang bơ
    [-0.41, 0.41].forEach((ax, idx) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.68), darkArmMat);
        arm.position.set(ax, 0.44, 0);
        chair.add(arm);
        if (idx === 1) {
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.14, 12), cupMat);
            cup.position.set(ax, 0.72, -0.18);
            chair.add(cup);
        } else {
            const popBox = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.14, 10), popcornBoxMat);
            popBox.position.set(ax, 0.72, -0.16);
            const popTop = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), popcornKernelMat);
            popTop.scale.set(1, 0.55, 1);
            popTop.position.set(ax, 0.79, -0.16);
            chair.add(popBox, popTop);
        }
    });
    return chair;
}

function buildCinemaRoomEnvironment(group) {
    const scrW = 14.4, scrH = 8.1, scrX = 0, scrY = 5.1, scrZ = -10.15;
    updateScreenPlacement(scrW, scrH, scrX, scrY, scrZ);

    const hallW = 24.0, hallL = 29.0, hallH = 9.6;
    const frontZ = -10.4, backZ = 18.6;

    const darkCarpetMat = new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.9 });
    const acousticWallMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.82 });
    const baffleRibMat = new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.7 });
    const velvetMaskMat = new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.95 });
    const stepAmberLedMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, fog: false });
    const exitGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, fog: false });

    // 1. Sàn thảm rạp tối màu chống phản xạ sáng
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallL), darkCarpetMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (frontZ + backZ) / 2);
    floor.receiveShadow = true;
    group.add(floor);
    meetingWalkables.push(floor);

    // 2. Trần rạp tối màu + Buồng máy chiếu phía cuối rạp chiếu luồng sáng mờ
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallL), velvetMaskMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, hallH, (frontZ + backZ) / 2);
    group.add(ceiling);

    // Máy chiếu Cinema cuối rạp + luồng tia sáng máy chiếu nghiêng chuẩn từ buồng chiếu tới màn hình
    const boothBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 1.4), baffleRibMat);
    boothBox.position.set(0, hallH - 1.1, backZ - 0.8);
    const beamStartZ = backZ - 1.5, beamEndZ = scrZ + 0.5;
    const beamStartY = hallH - 1.15, beamEndY = scrY + 0.3;
    const beamLen = Math.hypot(beamStartZ - beamEndZ, beamStartY - beamEndY);
    const beamPitch = Math.atan2(beamStartY - beamEndY, beamStartZ - beamEndZ);
    const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(2.3, beamLen, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.04, side: THREE.DoubleSide, depthWrite: false, fog: false })
    );
    beamCone.rotation.x = Math.PI / 2 - beamPitch;
    beamCone.position.set(0, (beamStartY + beamEndY) / 2, (beamStartZ + beamEndZ) / 2);
    group.add(boothBox, beamCone);

    // Ánh sáng dịu nhẹ trong rạp
    const ambientGlow = new THREE.PointLight(0xffe4b5, 0.65, 34);
    ambientGlow.position.set(0, hallH - 1.0, 1.0);
    const screenBounceLight = new THREE.PointLight(0x93c5fd, 0.75, 22);
    screenBounceLight.position.set(0, 4.8, -6.5);
    group.add(ambientGlow, screenBounceLight);

    // 3. Tường trước & Viền đen nhung ôm quanh màn hình Cinema cực đại
    const halfW = scrW / 2;
    const screenBottomY = scrY - scrH / 2;
    const screenTopY = scrY + scrH / 2;
    const sideW = (hallW - scrW) / 2;

    const lFront = new THREE.Mesh(new THREE.BoxGeometry(sideW, hallH, 0.4), velvetMaskMat);
    lFront.position.set(-halfW - sideW / 2, hallH / 2, frontZ);
    const rFront = new THREE.Mesh(new THREE.BoxGeometry(sideW, hallH, 0.4), velvetMaskMat);
    rFront.position.set(halfW + sideW / 2, hallH / 2, frontZ);
    const bFront = new THREE.Mesh(new THREE.BoxGeometry(scrW, screenBottomY, 0.4), velvetMaskMat);
    bFront.position.set(0, screenBottomY / 2, frontZ);
    const tFront = new THREE.Mesh(new THREE.BoxGeometry(scrW, hallH - screenTopY, 0.4), velvetMaskMat);
    tFront.position.set(0, screenTopY + (hallH - screenTopY) / 2, frontZ);
    group.add(lFront, rFront, bFront, tFront);

    // Đèn hắt viền cam dịu sau màn chiếu + biển EXIT xanh lá 2 bên lối ra
    const topEdgeLed = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.3, 0.07, 0.08), stepAmberLedMat);
    topEdgeLed.position.set(0, screenTopY + 0.06, scrZ + 0.05);
    const botEdgeLed = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.3, 0.07, 0.08), stepAmberLedMat);
    botEdgeLed.position.set(0, screenBottomY - 0.06, scrZ + 0.05);
    group.add(topEdgeLed, botEdgeLed);

    [-hallW / 2 + 1.8, hallW / 2 - 1.8].forEach(ex => {
        const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.08), exitGreenMat);
        exitSign.position.set(ex, 2.7, frontZ + 0.25);
        group.add(exitSign);
    });

    // 4. Hai tường bên ốp nỉ tiêu âm rãnh dọc + dải đèn LED hắt tường màu cam ấm
    [-1, 1].forEach(side => {
        const wx = side * (hallW / 2);
        const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, hallH, hallL), acousticWallMat);
        sWall.position.set(wx, hallH / 2, (frontZ + backZ) / 2);
        group.add(sWall);

        for (let k = 0; k < 7; k++) {
            const pz = -6.5 + k * 3.8;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, hallH - 1.2, 1.8), baffleRibMat);
            rib.position.set(wx - side * 0.22, hallH / 2, pz);
            const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, hallH - 2.4, 0.08), stepAmberLedMat);
            ledBar.position.set(wx - side * 0.32, hallH / 2, pz + 1.1);
            group.add(rib, ledBar);
        }
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, 0.4), acousticWallMat);
    backWall.position.set(0, hallH / 2, backZ);
    group.add(backWall);

    // 5. Hệ thống Sàn Giật Cấp Bậc Thang (Stepped Stadium Tiers) + Đèn LED hắt mũi bậc + Ghế Sofa Da Đỏ Boóc-đô
    const numTiers = 5;
    const firstTierZ = -1.2;
    const tierDepth = 2.65;
    const tierStepH = 0.34;
    let chairIdx = 0;

    for (let t = 0; t < numTiers; t++) {
        const tierY = t * tierStepH;
        const tierZ = firstTierZ + t * tierDepth;

        if (t > 0) {
            const platformDepth = (numTiers - t) * tierDepth + 1.5;
            const platformCenterZ = tierZ - tierDepth / 2 + platformDepth / 2;
            const riser = new THREE.Mesh(
                new THREE.BoxGeometry(hallW - 1.6, tierStepH, platformDepth),
                new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.85 })
            );
            riser.position.set(0, tierY - tierStepH / 2, platformCenterZ);
            riser.receiveShadow = true;
            group.add(riser);
            meetingWalkables.push(riser);

            // Dải đèn LED cam ấm hắt dọc mũi bậc thang rạp chiếu phim
            const stepLed = new THREE.Mesh(new THREE.BoxGeometry(hallW - 2.0, 0.04, 0.05), stepAmberLedMat);
            stepLed.position.set(0, tierY + 0.01, tierZ - tierDepth / 2 + 0.03);
            group.add(stepLed);
        }

        // 3 cụm ghế trên mỗi bậc thang: Cụm Trái (3 ghế), Cụm Giữa (5 ghế), Cụm Phải (3 ghế)
        const seatXs = [-8.6, -7.4, -6.2, -2.4, -1.2, 0.0, 1.2, 2.4, 6.2, 7.4, 8.6];
        seatXs.forEach(sx => {
            const cSeat = createCinemaSeat();
            cSeat.position.set(sx, tierY, tierZ);
            cSeat.rotation.y = 0;
            cSeat.userData = {
                chairIndex: chairIdx++,
                cx: sx,
                cz: tierZ,
                seatY: tierY,
                faceRotY: Math.PI
            };
            group.add(cSeat);
            chairs.push(cSeat);
        });
    }
}

// =========================================================================
// MÔ PHỎNG 4: PHÒNG CHIẾU VIDEO CA NHẠC (MUSIC LOUNGE & CLUB STAGE 3D)
// Sân khấu LED viền Neon Cyberpunk, dàn loa Line Array, bục DJ bàn mixer, đèn Laser quét & sàn nhảy phản quang
// =========================================================================
function createMusicLoungeFloorTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#090614';
    ctx.fillRect(0, 0, 512, 512);

    // Lưới ô sàn nhảy phát sáng Neon Tím - Cyan - Hồng
    const cell = 64;
    for (let y = 0; y < 512; y += cell) {
        for (let x = 0; x < 512; x += cell) {
            const idx = ((x / cell) + (y / cell)) % 3;
            ctx.fillStyle = idx === 0 ? 'rgba(219, 39, 119, 0.16)' : (idx === 1 ? 'rgba(6, 182, 212, 0.16)' : 'rgba(147, 51, 234, 0.14)');
            ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);
            ctx.strokeStyle = idx === 0 ? 'rgba(236, 72, 153, 0.55)' : 'rgba(34, 211, 238, 0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.needsUpdate = true;
    return tex;
}

function createLoungeBarStool() {
    const stool = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    const neonCushionMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.4, metalness: 0.1 });
    const pinkRimMat = new THREE.MeshBasicMaterial({ color: 0xec4899, fog: false });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 18), chromeMat);
    base.position.y = 0.015;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.54, 14), chromeMat);
    pole.position.y = 0.28;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.10, 20), neonCushionMat);
    seat.position.y = 0.56;
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.016, 10, 24), pinkRimMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.56;
    const lowBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.08), neonCushionMat);
    lowBack.position.set(0, 0.74, 0.22);
    stool.add(base, pole, seat, glowRing, lowBack);
    return stool;
}

function buildMusicLoungeEnvironment(group) {
    const scrW = 14.0, scrH = 7.88, scrX = 0, scrY = 5.15, scrZ = -10.35;
    updateScreenPlacement(scrW, scrH, scrX, scrY, scrZ);

    const hallW = 28.0, hallL = 32.0, hallH = 10.2;
    const frontZ = -10.6, backZ = 21.4;

    const darkClubWallMat = new THREE.MeshStandardMaterial({ color: 0x0d071a, roughness: 0.65 });
    const stageGlossMat = new THREE.MeshStandardMaterial({ color: 0x140c29, roughness: 0.25, metalness: 0.3 });
    const speakerBlackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.2 });
    const neonPinkMat = new THREE.MeshBasicMaterial({ color: 0xec4899, fog: false });
    const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, fog: false });
    const neonPurpleMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, fog: false });
    const neonGoldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, fog: false });

    // 1. Sàn nhảy phản quang Neon Grid ở trung tâm
    const danceFloorTex = createMusicLoungeFloorTexture();
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(hallW, hallL),
        new THREE.MeshStandardMaterial({ map: danceFloorTex, roughness: 0.28, metalness: 0.22 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (frontZ + backZ) / 2);
    floor.receiveShadow = true;
    group.add(floor);
    meetingWalkables.push(floor);

    // 2. Bục sân khấu Âm Nhạc + Viền LED Neon phát sáng
    const stageH = 0.56, stageDepth = 4.4, stageZ = -8.4;
    const stageMesh = new THREE.Mesh(new THREE.BoxGeometry(20.0, stageH, stageDepth), stageGlossMat);
    stageMesh.position.set(0, stageH / 2, stageZ);
    group.add(stageMesh);
    meetingWalkables.push(stageMesh);

    const stageNeonFront = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.08, 0.08), neonCyanMat);
    stageNeonFront.position.set(0, stageH - 0.04, stageZ + stageDepth / 2 + 0.02);
    const stageNeonBot = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.08, 0.08), neonPinkMat);
    stageNeonBot.position.set(0, 0.05, stageZ + stageDepth / 2 + 0.02);
    group.add(stageNeonFront, stageNeonBot);

    // 3. Tường sân khấu + Khung đèn Neon kép bao quanh màn hình MV Ca Nhạc
    const halfW = scrW / 2;
    const screenBottomY = scrY - scrH / 2;
    const screenTopY = scrY + scrH / 2;
    const sideW = (hallW - scrW) / 2;

    const lWall = new THREE.Mesh(new THREE.BoxGeometry(sideW, hallH, 0.4), darkClubWallMat);
    lWall.position.set(-halfW - sideW / 2, hallH / 2, frontZ);
    const rWall = new THREE.Mesh(new THREE.BoxGeometry(sideW, hallH, 0.4), darkClubWallMat);
    rWall.position.set(halfW + sideW / 2, hallH / 2, frontZ);
    const bWall = new THREE.Mesh(new THREE.BoxGeometry(scrW, screenBottomY, 0.4), darkClubWallMat);
    bWall.position.set(0, screenBottomY / 2, frontZ);
    const tWall = new THREE.Mesh(new THREE.BoxGeometry(scrW, hallH - screenTopY, 0.4), darkClubWallMat);
    tWall.position.set(0, screenTopY + (hallH - screenTopY) / 2, frontZ);
    group.add(lWall, rWall, bWall, tWall);

    // Viền Neon Hồng & Cyan quanh màn hình lớn
    const nTop = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.3, 0.1, 0.1), neonPinkMat);
    nTop.position.set(0, screenTopY + 0.06, scrZ + 0.05);
    const nBot = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.3, 0.1, 0.1), neonCyanMat);
    nBot.position.set(0, screenBottomY - 0.06, scrZ + 0.05);
    const nLeft = new THREE.Mesh(new THREE.BoxGeometry(0.1, scrH + 0.2, 0.1), neonPurpleMat);
    nLeft.position.set(-halfW - 0.06, scrY, scrZ + 0.05);
    const nRight = new THREE.Mesh(new THREE.BoxGeometry(0.1, scrH + 0.2, 0.1), neonPurpleMat);
    nRight.position.set(halfW + 0.06, scrY, scrZ + 0.05);
    group.add(nTop, nBot, nLeft, nRight);

    // 4. Dàn Loa Line Array treo 2 bên màn hình & cụm loa Subwoofer dưới đất
    [-halfW - 1.8, halfW + 1.8].forEach(sx => {
        // Cụm loa Line Array treo
        for (let k = 0; k < 5; k++) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 0.8), speakerBlackMat);
            box.position.set(sx, 7.6 - k * 0.52, -9.2);
            box.rotation.x = 0.12 + k * 0.04;
            const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), k % 2 === 0 ? neonCyanMat : neonPinkMat);
            strip.position.set(sx, 7.6 - k * 0.52, -8.78);
            group.add(box, strip);
        }
        // Cụm loa Subwoofer đặt trên sân khấu
        for (let sub = 0; sub < 2; sub++) {
            const subBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.1), speakerBlackMat);
            subBox.position.set(sx, stageH + 0.55 + sub * 1.15, -8.8);
            const coneRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 12, 24), sub === 0 ? neonPinkMat : neonCyanMat);
            coneRing.position.set(sx, stageH + 0.55 + sub * 1.15, -8.24);
            group.add(subBox, coneRing);
        }
    });

    // 5. Bục DJ & Bàn Mixer Phát Sáng trên sân khấu (phía bên phải)
    const djGroup = new THREE.Group();
    const djDesk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 1.1), speakerBlackMat);
    djDesk.position.y = 0.525;
    const djNeonFront = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.72, 0.06), neonCyanMat);
    djNeonFront.position.set(0, 0.525, 0.54);
    const djTurntableL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 18), neonPinkMat);
    djTurntableL.position.set(-0.65, 1.08, 0);
    const djTurntableR = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 18), neonGoldMat);
    djTurntableR.position.set(0.65, 1.08, 0);
    djGroup.add(djDesk, djNeonFront, djTurntableL, djTurntableR);
    djGroup.position.set(5.4, stageH, -7.4);
    djGroup.rotation.y = -0.35;
    group.add(djGroup);

    // 6. Tường 2 bên & Tường sau gắn các thanh Neon Cyberpunk + Trần nhà & Giàn đèn Laser Moving Head
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallL), darkClubWallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, hallH, (frontZ + backZ) / 2);
    group.add(ceiling);

    [-1, 1].forEach(side => {
        const wx = side * (hallW / 2);
        const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, hallH, hallL), darkClubWallMat);
        sWall.position.set(wx, hallH / 2, (frontZ + backZ) / 2);
        group.add(sWall);

        for (let b = 0; b < 6; b++) {
            const bz = -5.0 + b * 4.5;
            const neonTube = new THREE.Mesh(
                new THREE.CylinderGeometry(0.06, 0.06, 6.2, 10),
                b % 2 === 0 ? neonPinkMat : neonCyanMat
            );
            neonTube.position.set(wx - side * 0.28, 5.0, bz);
            neonTube.rotation.x = (b % 2 === 0) ? 0.25 : -0.25;
            group.add(neonTube);
        }
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, 0.4), darkClubWallMat);
    backWall.position.set(0, hallH / 2, backZ);
    group.add(backWall);

    // Đèn sân khấu & các chùm tia Laser (musicStageLasers) quét chuyển động theo nhạc trong animate()
    const clubLight1 = new THREE.PointLight(0xec4899, 1.4, 34);
    clubLight1.position.set(-6, hallH - 1.0, -2);
    const clubLight2 = new THREE.PointLight(0x22d3ee, 1.4, 34);
    clubLight2.position.set(6, hallH - 1.0, -2);
    const clubLight3 = new THREE.PointLight(0xa855f7, 1.2, 34);
    clubLight3.position.set(0, hallH - 1.0, 7);
    group.add(clubLight1, clubLight2, clubLight3);

    const laserColors = [0xec4899, 0x22d3ee, 0xa855f7, 0xfacc15, 0x22d3ee, 0xec4899];
    [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].forEach((lx, idx) => {
        const pivot = new THREE.Group();
        pivot.position.set(lx, hallH - 0.3, -6.5);
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(2.2, 13.5, 18, 1, true),
            new THREE.MeshBasicMaterial({
                color: laserColors[idx],
                transparent: true,
                opacity: 0.14,
                side: THREE.DoubleSide,
                depthWrite: false,
                fog: false
            })
        );
        cone.position.y = -6.75;
        pivot.add(cone);
        pivot.rotation.x = 0.35;
        group.add(pivot);
        musicStageLasers.push({ pivot, phase: idx * 1.1 });
    });

    // 7. Các Bàn Cocktail Bar Cao phát sáng & Ghế Bar Stool bao quanh rìa sàn nhảy (Khu giữa để trống cho người chơi nhảy 9 điệu!)
    const tablePositions = [
        { x: -8.8, z: -2.0 }, { x: -8.8, z: 2.2 }, { x: -8.8, z: 6.4 },
        { x: 8.8, z: -2.0 },  { x: 8.8, z: 2.2 },  { x: 8.8, z: 6.4 },
        { x: -4.2, z: 10.5 }, { x: 0.0, z: 10.5 }, { x: 4.2, z: 10.5 }
    ];
    let stoolIdx = 0;
    tablePositions.forEach((tp, idx) => {
        // Bàn tròn cocktail bar cao
        const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.04, 18), speakerBlackMat);
        tBase.position.set(tp.x, 0.02, tp.z);
        const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.96, 14), speakerBlackMat);
        tStem.position.set(tp.x, 0.50, tp.z);
        const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.65, 0.06, 24), stageGlossMat);
        tTop.position.set(tp.x, 1.0, tp.z);
        const tRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 10, 28), idx % 2 === 0 ? neonCyanMat : neonPinkMat);
        tRim.rotation.x = Math.PI / 2;
        tRim.position.set(tp.x, 1.01, tp.z);
        group.add(tBase, tStem, tTop, tRim);

        // 2 ghế bar mỗi bàn hướng về phía sân khấu màn hình lớn
        [-0.82, 0.82].forEach(offsetX => {
            const sx = tp.x + offsetX * 0.7;
            const sz = tp.z + 0.65;
            const stool = createLoungeBarStool();
            stool.position.set(sx, 0, sz);
            stool.rotation.y = 0;
            stool.userData = {
                chairIndex: stoolIdx++,
                cx: sx,
                cz: sz,
                seatY: 0.16,
                faceRotY: Math.PI
            };
            group.add(stool);
            chairs.push(stool);
        });
    });

    // 8. Quả cầu gương Disco Ball treo trần hạ thấp & Chùm đèn đa sắc lấp lánh cực mạnh
    const discoBallGroup = new THREE.Group();
    const discoGeo = new THREE.SphereGeometry(1.05, 36, 24);
    const discoMirrorMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 1.0,
        roughness: 0.015,
        flatShading: true,
        emissive: 0x333333,
        emissiveIntensity: 0.45
    });
    const discoBallMesh = new THREE.Mesh(discoGeo, discoMirrorMat);
    discoBallMesh.castShadow = true;

    // Hạ quả cầu disco xuống tầm nhìn lộng lẫy (y = 5.3m so với trần 10.2m)
    const discoY = 5.3;
    const rodHeight = hallH - discoY;
    const discoRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, rodHeight, 10),
        new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.95, roughness: 0.15 })
    );
    discoRod.position.y = rodHeight / 2;
    discoBallGroup.add(discoRod, discoBallMesh);

    // Hệ thống 1,600 hạt tinh thể pha lê kim cương lấp lánh phủ kín 100% toàn bộ bề mặt hình cầu
    const sparkleCount = 1600;
    const sparkleGeo = new THREE.BufferGeometry();
    const sparklePos = new Float32Array(sparkleCount * 3);
    const sparkleCols = new Float32Array(sparkleCount * 3);
    const goldenAngle = Math.PI * (3.0 - Math.sqrt(5.0)); // Góc vàng Fibonacci ~2.3999632 rad

    for (let i = 0; i < sparkleCount; i++) {
        // Thuật toán xoắn ốc Fibonacci phân bổ đều tăm tắp khắp 100% diện tích hình cầu
        const y = 1.0 - (i / (sparkleCount - 1)) * 2.0;
        const radiusAtY = Math.sqrt(Math.max(0, 1.0 - y * y));
        const theta = goldenAngle * i;

        const x = Math.cos(theta) * radiusAtY;
        const z = Math.sin(theta) * radiusAtY;

        // Bám sát khít khìn khịt ngay trên mặt gương quả cầu (R = 1.05m)
        const r = 1.055 + (i % 4 === 0 ? 0.007 : 0.002);
        sparklePos[i * 3] = x * r;
        sparklePos[i * 3 + 1] = y * r;
        sparklePos[i * 3 + 2] = z * r;

        // Phản quang tinh thể lấp lánh đa sắc (bạc kim cương, vàng gold, tím hồng, lam ngọc)
        const col = new THREE.Color();
        const colMode = i % 5;
        if (colMode === 0) col.setHSL(0.55, 0.95, 0.88); // Lam ngọc kim cương
        else if (colMode === 1) col.setHSL(0.85, 0.95, 0.88); // Tím hồng pha lê
        else if (colMode === 2) col.setHSL(0.12, 0.95, 0.88); // Vàng gold lấp lánh
        else if (colMode === 3) col.setHSL(0.38, 0.95, 0.88); // Xanh lục ngọc
        else col.setHSL(0.0, 0.0, 0.98); // Bạc sáng kim cương

        sparkleCols[i * 3] = col.r;
        sparkleCols[i * 3 + 1] = col.g;
        sparkleCols[i * 3 + 2] = col.b;
    }
    sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePos, 3));
    sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleCols, 3));
    const sparkleMat = new THREE.PointsMaterial({
        size: 0.16,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const discoSparkles = new THREE.Points(sparkleGeo, sparkleMat);
    // Gắn trực tiếp vào mesh quả cầu để quay đồng bộ và bao phủ toàn bộ hình cầu
    discoBallMesh.add(discoSparkles);
    musicLoungeDiscoSparkles = discoSparkles;

    // Đèn tâm quả cầu lấp lánh nhấp nháy chớp sáng
    const centerSparkleLight = new THREE.PointLight(0xffffff, 4.0, 26);
    centerSparkleLight.position.set(0, 0, 0);
    discoBallGroup.add(centerSparkleLight);
    musicLoungeDiscoCenterLight = centerSparkleLight;

    discoBallGroup.position.set(0, discoY, 2.5);
    group.add(discoBallGroup);
    musicLoungeDiscoBall = discoBallMesh;

    // 4 Chùm đèn Disco Spotlights công suất cao rọi trực diện vào quả cầu gương hạ thấp
    musicLoungeDiscoLights = [];
    const discoSpotPositions = [
        [-7.2, hallH - 1.0, -3.5],
        [7.2, hallH - 1.0, -3.5],
        [-7.2, hallH - 1.0, 8.5],
        [7.2, hallH - 1.0, 8.5]
    ];
    const initialDiscoColors = [0xff0055, 0x00e5ff, 0xa855f7, 0xfacc15];
    discoSpotPositions.forEach((pos, idx) => {
        const spot = new THREE.SpotLight(initialDiscoColors[idx], 4.8, 35, Math.PI / 4.2, 0.32, 1.1);
        spot.position.set(pos[0], pos[1], pos[2]);
        spot.target = new THREE.Object3D();
        spot.target.position.set(0, discoY, 2.5);
        group.add(spot);
        group.add(spot.target);
        musicLoungeDiscoLights.push(spot);
    });
}

// =========================================================================
// MÔ PHỎNG 1: PHÒNG HỌP MÀU TRẮNG (Theo ảnh tieu-chuan-thiet-ke-phong-hop-moi-nhat.jpg)
// =========================================================================
function buildWhiteMeetingRoomEnvironment(group) {
    const scrW = 9.4, scrH = 5.28, scrX = 0, scrY = 3.95, scrZ = -7.68;
    updateScreenPlacement(scrW, scrH, scrX, scrY, scrZ);

    const roomW = 20.0, roomL = 22.0, roomH = 7.4;
    const wallZ = -7.85;
    const backWallZ = 14.15;

    // Tường màu ghi nhạt (Light Grey) hiện đại theo yêu cầu người dùng
    const lightGreyWallMat = new THREE.MeshStandardMaterial({ color: 0xd5d9e0, roughness: 0.58 });
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xeff2f6, roughness: 0.40 });
    const charcoalPanelMat = new THREE.MeshStandardMaterial({ color: 0x474e59, roughness: 0.52 });
    const chevronLineMat = new THREE.MeshStandardMaterial({ color: 0x646c79, roughness: 0.42 });
    const blackFrameMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.32 });
    const ledGlowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });

    // 1. Sàn thảm xám sáng pha sọc xanh lá mạ như ảnh
    const carpetTex = createWhiteRoomCarpetTexture();
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(roomW, roomL),
        new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.75 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (wallZ + backWallZ) / 2);
    floor.receiveShadow = true;
    group.add(floor);
    meetingWalkables.push(floor);

    // 2. Trần nhà màu trắng phẳng + hệ đèn LED vát chéo song song + đèn âm trần vuông + máy chiếu treo trần
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomL), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, roomH, (wallZ + backWallZ) / 2);
    group.add(ceiling);

    [-3.8, -1.2, 1.4, 4.0].forEach((zPos, idx) => {
        const stripLen = 8.5 - idx * 0.6;
        const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(stripLen, 0.05, 0.55), ledGlowMat);
        ledStrip.position.set(0, roomH - 0.03, zPos);
        ledStrip.rotation.y = -0.28;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(stripLen + 0.12, 0.03, 0.65), charcoalPanelMat);
        trim.position.set(0, roomH - 0.015, zPos);
        trim.rotation.y = -0.28;
        group.add(trim, ledStrip);
    });

    [-7.2, 7.2].forEach(lx => {
        [-5.0, -1.5, 2.0, 5.5, 9.0].forEach(lz => {
            const dlFrame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.32), blackFrameMat);
            dlFrame.position.set(lx, roomH - 0.02, lz);
            const dlBulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.22), ledGlowMat);
            dlBulb.position.set(lx, roomH - 0.03, lz);
            group.add(dlFrame, dlBulb);
        });
    });

    const projMount = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 12), ceilingMat);
    projMount.position.set(0, roomH - 0.27, -2.5);
    const projBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.52), ceilingMat);
    projBody.position.set(0, roomH - 0.58, -2.5);
    const projLens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 16), blackFrameMat);
    projLens.rotation.x = Math.PI / 2;
    projLens.position.set(0, roomH - 0.58, -2.78);
    group.add(projMount, projBody, projLens);

    const mainWhiteLight = new THREE.PointLight(0xffffff, 1.35, 32);
    mainWhiteLight.position.set(0, roomH - 0.6, 0);
    const frontSpotLight = new THREE.PointLight(0xfffbeb, 0.9, 20);
    frontSpotLight.position.set(0, roomH - 0.8, -5.8);
    group.add(mainWhiteLight, frontSpotLight);

    // 3. Tường trước: Ô mở màn chiếu ở giữa + 2 mảng tường xám đậm họa tiết xương cá (chevron) hai bên màn chiếu
    const halfW = scrW / 2;
    const screenBottomY = scrY - scrH / 2;
    const screenTopY = scrY + scrH / 2;
    const sideWallW = (roomW - scrW) / 2;

    const leftFrontWall = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, roomH, 0.35), charcoalPanelMat);
    leftFrontWall.position.set(-halfW - sideWallW / 2, roomH / 2, wallZ);
    const rightFrontWall = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, roomH, 0.35), charcoalPanelMat);
    rightFrontWall.position.set(halfW + sideWallW / 2, roomH / 2, wallZ);

    const botFrontWall = new THREE.Mesh(new THREE.BoxGeometry(scrW, screenBottomY, 0.35), lightGreyWallMat);
    botFrontWall.position.set(0, screenBottomY / 2, wallZ);
    const topFrontWall = new THREE.Mesh(new THREE.BoxGeometry(scrW, roomH - screenTopY, 0.35), lightGreyWallMat);
    topFrontWall.position.set(0, screenTopY + (roomH - screenTopY) / 2, wallZ);
    group.add(leftFrontWall, rightFrontWall, botFrontWall, topFrontWall);

    [-halfW - sideWallW / 2, halfW + sideWallW / 2].forEach(panelX => {
        for (let row = 0; row < 6; row++) {
            const yC = 1.2 + row * 1.05;
            const slatL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.04), chevronLineMat);
            slatL.position.set(panelX - 0.7, yC, wallZ + 0.19);
            slatL.rotation.z = 0.42;
            const slatR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.04), chevronLineMat);
            slatR.position.set(panelX + 0.7, yC, wallZ + 0.19);
            slatR.rotation.z = -0.42;
            group.add(slatL, slatR);
        }
    });

    const rollerHousing = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.5, 0.26, 0.32), ceilingMat);
    rollerHousing.position.set(0, screenTopY + 0.14, scrZ + 0.05);
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.16, 0.08, 0.08), blackFrameMat);
    bTop.position.set(0, screenTopY + 0.04, scrZ);
    const bBot = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.16, 0.08, 0.08), blackFrameMat);
    bBot.position.set(0, screenBottomY - 0.04, scrZ);
    const bLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, scrH, 0.08), blackFrameMat);
    bLeft.position.set(-halfW - 0.04, scrY, scrZ);
    const bRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, scrH, 0.08), blackFrameMat);
    bRight.position.set(halfW + 0.04, scrY, scrZ);
    group.add(rollerHousing, bTop, bBot, bLeft, bRight);

    buildOfficePlant(group, -6.5, 0, -6.6, 1.15);
    buildOfficePlant(group, 6.5, 0, -6.6, 1.15);

    // 4. Tường bên trái màu trắng có tranh đồ họa công nghệ + ghế băng dài màu xám + tủ kệ trắng
    const leftGraphicTex = createWhiteWallGraphicTexture();
    const leftWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, roomH, roomL),
        new THREE.MeshStandardMaterial({ map: leftGraphicTex, roughness: 0.5 })
    );
    leftWall.position.set(-roomW / 2, roomH / 2, (wallZ + backWallZ) / 2);
    group.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, roomH, roomL), lightGreyWallMat);
    rightWall.position.set(roomW / 2, roomH / 2, (wallZ + backWallZ) / 2);
    group.add(rightWall);

    const windowFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 4.8, 12.0),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.15, metalness: 0.1 })
    );
    windowFrame.position.set(roomW / 2 - 0.05, 3.8, 1.5);
    const rollerBlind = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 1.8, 11.8),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 })
    );
    rollerBlind.position.set(roomW / 2 - 0.06, 5.3, 1.5);
    group.add(windowFrame, rollerBlind);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.35), lightGreyWallMat);
    backWall.position.set(0, roomH / 2, backWallZ);
    group.add(backWall);

    const sofaGreyMat = new THREE.MeshStandardMaterial({ color: 0x8d949e, roughness: 0.65 });
    [-1, 1].forEach(side => {
        const sx = side * (roomW / 2 - 0.85);
        const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 2.8), charcoalPanelMat);
        cabinet.position.set(sx, 0.41, -4.6);
        const cabFront = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 2.65), ceilingMat);
        cabFront.position.set(sx - side * 0.56, 0.41, -4.6);
        const benchBase = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 8.5), sofaGreyMat);
        benchBase.position.set(sx, 0.26, 1.8);
        benchBase.castShadow = true;
        group.add(cabinet, cabFront, benchBase);
    });

    // 5. Bàn họp dài trung tâm mặt gỗ nâu ấm + 2 dãy ghế xoay văn phòng (giới hạn chiều dài không đâm xuyên tường/màn hình)
    const clampedParticipants = Math.max(4, Math.min(18, participantCount));
    const sidePairs = Math.max(2, Math.min(9, Math.ceil(clampedParticipants / 2)));
    const spacingZ = 1.38;
    const tableZLength = Math.min(13.2, Math.max(4.5, sidePairs * spacingZ + 1.0));
    const tableCenterZ = 0.2;
    const tableY = 0.76;

    // Bàn họp gỗ óc chó (Walnut Wood) màu nâu trầm vân gỗ sang trọng
    const walnutTopMat = new THREE.MeshStandardMaterial({ color: 0x482e1b, roughness: 0.30, metalness: 0.04 });
    const walnutDarkAccent = new THREE.MeshStandardMaterial({ color: 0x2e1d11, roughness: 0.38 });
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.09, tableZLength), walnutTopMat);
    tableTop.position.set(0, tableY, tableCenterZ);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;

    // Dải viền giữa bàn và chân bàn ốp gỗ óc chó đậm
    const centerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, tableZLength - 0.9), walnutDarkAccent);
    centerStrip.position.set(0, tableY + 0.005, tableCenterZ);

    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, tableY - 0.04, 0.35), walnutDarkAccent);
    leg1.position.set(0, (tableY - 0.04) / 2, tableCenterZ - tableZLength / 2 + 0.8);
    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.35, tableY - 0.04, 0.35), walnutDarkAccent);
    leg2.position.set(0, (tableY - 0.04) / 2, tableCenterZ + tableZLength / 2 - 0.8);
    group.add(tableTop, centerStrip, leg1, leg2);

    const headChairZ = tableCenterZ + tableZLength / 2 + 0.68;
    const execChair = createModernOfficeSwivelChair(true);
    execChair.position.set(0, 0, headChairZ);
    execChair.rotation.y = 0;
    execChair.userData = { chairIndex: 0, cx: 0, cz: headChairZ, seatY: 0, faceRotY: Math.PI };
    group.add(execChair);
    chairs.push(execChair);

    const startZ = tableCenterZ - ((sidePairs - 1) * spacingZ) / 2;
    const paperMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75 });
    const capMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });

    for (let i = 0; i < clampedParticipants; i++) {
        const isLeft = (i % 2 === 0);
        const rowIdx = Math.floor(i / 2);
        const cx = isLeft ? -1.85 : 1.85;
        const cz = startZ + rowIdx * spacingZ;
        const chairRot = isLeft ? -Math.PI / 2 : Math.PI / 2;
        const faceRot = isLeft ? Math.PI / 2 : -Math.PI / 2;

        const swChair = createModernOfficeSwivelChair(false);
        swChair.position.set(cx, 0, cz);
        swChair.rotation.y = chairRot;
        swChair.userData = { chairIndex: i + 1, isLeft, cx, cz, seatY: 0, faceRotY: faceRot };
        group.add(swChair);
        chairs.push(swChair);

        const paper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.006, 0.42), paperMat);
        paper.position.set(isLeft ? -0.88 : 0.88, tableY + 0.05, cz);
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 12), bottleMat);
        bottle.position.set(isLeft ? -0.58 : 0.58, tableY + 0.13, cz - 0.18);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 10), capMat);
        cap.position.set(isLeft ? -0.58 : 0.58, tableY + 0.23, cz - 0.18);
        group.add(paper, bottle, cap);
    }
}

// =========================================================================
// MÔ PHỎNG 2: HỘI TRƯỜNG RỘNG MÀU VÀNG (Theo ảnh thiet-ke-hoi-truong.jpg)
// =========================================================================
function buildYellowAuditoriumEnvironment(group) {
    const scrW = 12.8, scrH = 7.2, scrX = 0, scrY = 6.0, scrZ = -11.42;
    updateScreenPlacement(scrW, scrH, scrX, scrY, scrZ);

    const hallW = 32.0, hallL = 36.0, hallH = 10.6;
    const stageBackZ = -11.65;
    const backWallZ = 24.35;

    // Bục sân khấu và chi tiết gỗ chuyển sang tông màu nâu đậm gỗ óc chó
    const darkWalnutFloorMat = new THREE.MeshStandardMaterial({ color: 0x3e2617, roughness: 0.40, metalness: 0.04 });
    const deepAmberWoodMat = new THREE.MeshStandardMaterial({ color: 0x2e1b0f, roughness: 0.48 });
    const acousticYellowMat = new THREE.MeshStandardMaterial({ color: 0xd1a462, roughness: 0.65 });
    const deskYellowWoodMat = new THREE.MeshStandardMaterial({ color: 0xb88246, roughness: 0.42 });
    const goldenWoodMat = new THREE.MeshStandardMaterial({ color: 0x9a652a, roughness: 0.52, metalness: 0.05 });
    // Tấm rèm màu nhung đỏ đậm sân khấu (Deep Red Velvet Stage Drape)
    const redVelvetDrapeMat = new THREE.MeshStandardMaterial({
        color: 0x780b16,
        roughness: 0.88,
        metalness: 0.08
    });
    const redVelvetFoldMat = new THREE.MeshStandardMaterial({
        color: 0x5a0710,
        roughness: 0.92,
        metalness: 0.05
    });
    const ceilingWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfcfbf7, roughness: 0.45 });
    const warmBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff7ed, fog: false });
    const goldSconceMat = new THREE.MeshBasicMaterial({ color: 0xfde047, fog: false });

    // 1. Sàn gỗ màu vàng rộng lớn
    const woodFloorTex = createGoldenAuditoriumFloorTexture();
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(hallW, hallL),
        new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: 0.45 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (stageBackZ + backWallZ) / 2);
    floor.receiveShadow = true;
    group.add(floor);
    meetingWalkables.push(floor);

    // 2. Bục sân khấu cao bằng gỗ vàng phía trước + bậc tam cấp 2 bên
    const stageH = 0.62, stageDepth = 5.0, stageCenterZ = -9.1;
    const stagePlatform = new THREE.Mesh(new THREE.BoxGeometry(hallW - 1.2, stageH, stageDepth), darkWalnutFloorMat);
    stagePlatform.position.set(0, stageH / 2, stageCenterZ);
    stagePlatform.receiveShadow = true;
    group.add(stagePlatform);
    meetingWalkables.push(stagePlatform);

    [-11.5, 11.5].forEach(sx => {
        for (let s = 0; s < 3; s++) {
            const stepH = (s + 1) * (stageH / 3);
            const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, stepH, 0.44), deepAmberWoodMat);
            // Đặt cả 3 bậc nằm ngoài mép sân khấu (stage front tại z = -6.6) để không bị chôn & tránh Z-fighting
            step.position.set(sx, stepH / 2, -5.48 - s * 0.44);
            group.add(step);
            meetingWalkables.push(step);
        }
    });

    // 3. Tường xung quanh màn chiếu là TẤM RÈM NHUNG ĐỎ ĐẬM SÂN KHẤU (Deep Red Velvet Drape)
    const halfW = scrW / 2;
    const screenBottomY = scrY - scrH / 2;
    const screenTopY = scrY + scrH / 2;
    const sideBackdropW = (hallW - scrW) / 2;

    // Bức tường hậu nền rèm nhung đỏ đậm phía sau
    const leftBackdrop = new THREE.Mesh(new THREE.BoxGeometry(sideBackdropW, hallH, 0.4), redVelvetDrapeMat);
    leftBackdrop.position.set(-halfW - sideBackdropW / 2, hallH / 2, stageBackZ);
    const rightBackdrop = new THREE.Mesh(new THREE.BoxGeometry(sideBackdropW, hallH, 0.4), redVelvetDrapeMat);
    rightBackdrop.position.set(halfW + sideBackdropW / 2, hallH / 2, stageBackZ);
    const botBackdrop = new THREE.Mesh(new THREE.BoxGeometry(scrW, screenBottomY, 0.4), redVelvetDrapeMat);
    botBackdrop.position.set(0, screenBottomY / 2, stageBackZ);
    const topBackdrop = new THREE.Mesh(new THREE.BoxGeometry(scrW, hallH - screenTopY, 0.4), redVelvetDrapeMat);
    topBackdrop.position.set(0, screenTopY + (hallH - screenTopY) / 2, stageBackZ);
    group.add(leftBackdrop, rightBackdrop, botBackdrop, topBackdrop);

    // Các múi nếp gấp rèm nhung 3D (dùng chung geometry + chỉ số nguyên xen kẽ chuẩn)
    const drapeZ = stageBackZ + 0.22;
    const drapeFoldRadius = 0.22;
    const sideFoldGeo = new THREE.CylinderGeometry(drapeFoldRadius, drapeFoldRadius, hallH, 14, 1, false, 0, Math.PI);
    sideFoldGeo.userData.shared = false;
    let foldIdx = 0;
    // Nếp gấp rèm dọc cánh trái màn chiếu
    for (let fx = -hallW / 2 + 1.6; fx < -halfW - 0.15; fx += 0.44) {
        const foldCol = (foldIdx++ % 2 === 0) ? redVelvetDrapeMat : redVelvetFoldMat;
        const fold = new THREE.Mesh(sideFoldGeo, foldCol);
        fold.position.set(fx, hallH / 2, drapeZ);
        fold.rotation.y = -Math.PI / 2;
        group.add(fold);
    }
    // Nếp gấp rèm dọc cánh phải màn chiếu
    foldIdx = 0;
    for (let fx = halfW + 0.35; fx < hallW / 2 - 1.4; fx += 0.44) {
        const foldCol = (foldIdx++ % 2 === 0) ? redVelvetDrapeMat : redVelvetFoldMat;
        const fold = new THREE.Mesh(sideFoldGeo, foldCol);
        fold.position.set(fx, hallH / 2, drapeZ);
        fold.rotation.y = -Math.PI / 2;
        group.add(fold);
    }
    // Dải rèm yếm nhung (Valance drape) xếp nếp sóng ngang phía trên màn chiếu
    const valanceY = screenTopY + (hallH - screenTopY) / 2;
    const valanceH = hallH - screenTopY + 0.3;
    const valanceFoldGeo = new THREE.CylinderGeometry(0.18, 0.18, valanceH, 12, 1, false, 0, Math.PI);
    foldIdx = 0;
    for (let vx = -halfW; vx <= halfW; vx += 0.52) {
        const vFoldCol = (foldIdx++ % 2 === 0) ? redVelvetDrapeMat : redVelvetFoldMat;
        const vFold = new THREE.Mesh(valanceFoldGeo, vFoldCol);
        vFold.position.set(vx, valanceY, drapeZ);
        vFold.rotation.y = -Math.PI / 2;
        group.add(vFold);
    }

    const archTop = new THREE.Mesh(new THREE.BoxGeometry(hallW, 1.35, 1.2), deepAmberWoodMat);
    archTop.position.set(0, hallH - 0.68, -7.2);
    const archLeft = new THREE.Mesh(new THREE.BoxGeometry(2.6, hallH, 1.2), deepAmberWoodMat);
    archLeft.position.set(-hallW / 2 + 1.3, hallH / 2, -7.2);
    const archRight = new THREE.Mesh(new THREE.BoxGeometry(2.6, hallH, 1.2), deepAmberWoodMat);
    archRight.position.set(hallW / 2 - 1.3, hallH / 2, -7.2);
    const frameT = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.4, 0.2, 0.25), deepAmberWoodMat);
    frameT.position.set(0, screenTopY + 0.1, scrZ);
    const frameB = new THREE.Mesh(new THREE.BoxGeometry(scrW + 0.4, 0.2, 0.25), deepAmberWoodMat);
    frameB.position.set(0, screenBottomY - 0.1, scrZ);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.2, scrH, 0.25), deepAmberWoodMat);
    frameL.position.set(-halfW - 0.1, scrY, scrZ);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.2, scrH, 0.25), deepAmberWoodMat);
    frameR.position.set(halfW + 0.1, scrY, scrZ);
    group.add(archTop, archLeft, archRight, frameT, frameB, frameL, frameR);

    const presidiumTable = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.78, 0.95), deskYellowWoodMat);
    presidiumTable.position.set(-0.6, stageH + 0.39, -7.75);
    presidiumTable.castShadow = true;
    group.add(presidiumTable);

    // Hàng ghế Đoàn Chủ Tịch màu vàng phía sau bàn chủ tịch trên sân khấu (nhìn xuống hội trường)
    for (let p = 0; p < 7; p++) {
        const px = -4.8 + p * 1.4;
        const pz = -8.65;
        const pChair = createYellowAuditoriumChair();
        pChair.position.set(px, stageH, pz);
        pChair.rotation.y = Math.PI;
        pChair.userData = {
            chairIndex: 500 + p,
            cx: px,
            cz: pz,
            seatY: stageH,
            faceRotY: 0
        };
        group.add(pChair);
        chairs.push(pChair);
    }

    const podiumGroup = new THREE.Group();
    const podiumBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.18, 0.75), darkWalnutFloorMat);
    podiumBody.position.y = 0.59;
    const podiumTop = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.85), deepAmberWoodMat);
    podiumTop.position.y = 1.20;
    podiumTop.rotation.x = 0.18;
    podiumGroup.add(podiumBody, podiumTop);
    podiumGroup.position.set(6.8, stageH, -7.35);
    group.add(podiumGroup);

    // 4. Hai bức tường bên Hội Trường ốp gỗ vàng & tấm tiêu âm vàng kem + đèn tường phát sáng ấm
    [-1, 1].forEach(side => {
        const wx = side * (hallW / 2);
        const baseWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, hallH, hallL), goldenWoodMat);
        baseWall.position.set(wx, hallH / 2, (stageBackZ + backWallZ) / 2);
        group.add(baseWall);

        for (let b = 0; b < 6; b++) {
            const bz = -4.0 + b * 4.6;
            const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.65, hallH, 0.55), deepAmberWoodMat);
            pilaster.position.set(wx - side * 0.15, hallH / 2, bz - 2.3);
            const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 12), goldSconceMat);
            sconce.position.set(wx - side * 0.5, 4.2, bz - 2.3);
            const panelUpper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.8, 3.8), acousticYellowMat);
            panelUpper.position.set(wx - side * 0.22, 7.2, bz);
            const panelLower = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 3.8), acousticYellowMat);
            panelLower.position.set(wx - side * 0.22, 2.3, bz);
            group.add(pilaster, sconce, panelUpper, panelLower);
        }
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, 0.45), goldenWoodMat);
    backWall.position.set(0, hallH / 2, backWallZ);
    group.add(backWall);

    // 5. Trần Hội Trường màu trắng kem giật cấp với nhiều hàng đèn âm trần tròn tỏa ánh sáng vàng ấm
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallL), ceilingWhiteMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, hallH, (stageBackZ + backWallZ) / 2);
    group.add(ceiling);

    [-10, -5, 0, 5, 10].forEach(lx => {
        [-6, -1, 4, 9, 14, 19].forEach(lz => {
            const downlight = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16), warmBulbMat);
            downlight.position.set(lx, hallH - 0.03, lz);
            group.add(downlight);
        });
    });

    const hallLightFront = new THREE.PointLight(0xfffbeb, 1.35, 38);
    hallLightFront.position.set(0, hallH - 0.8, -4.0);
    const hallLightMid = new THREE.PointLight(0xfef3c7, 1.25, 38);
    hallLightMid.position.set(0, hallH - 0.8, 8.0);
    group.add(hallLightFront, hallLightMid);

    // 6. HỆ THỐNG NHIỀU HÀNG GHẾ HỘI TRƯỜNG MÀU VÀNG KÈM BÀN DÀI HƯỚNG THẲNG VỀ MÀN HÌNH (3 Dãy: Trái - Giữa - Phải)
    const blocks = [
        { name: 'left', centerX: -10.2, width: 6.4, seatsPerRow: 4 },
        { name: 'center', centerX: 0.0, width: 8.0, seatsPerRow: 5 },
        { name: 'right', centerX: 10.2, width: 6.4, seatsPerRow: 4 }
    ];
    const numRows = 6;
    const firstRowZ = -2.8;
    const rowSpacingZ = 2.85;
    let chairIdxCounter = 0;

    for (let r = 0; r < numRows; r++) {
        const rowZ = firstRowZ + r * rowSpacingZ;
        const deskZ = rowZ - 0.62;

        blocks.forEach(blk => {
            const deskTop = new THREE.Mesh(new THREE.BoxGeometry(blk.width, 0.08, 0.52), deskYellowWoodMat);
            deskTop.position.set(blk.centerX, 0.74, deskZ);
            deskTop.castShadow = true;
            deskTop.receiveShadow = true;

            const deskFrontPanel = new THREE.Mesh(new THREE.BoxGeometry(blk.width, 0.56, 0.05), goldenWoodMat);
            deskFrontPanel.position.set(blk.centerX, 0.44, deskZ - 0.22);

            const deskLeftSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.50), goldenWoodMat);
            deskLeftSide.position.set(blk.centerX - blk.width / 2 + 0.03, 0.37, deskZ);
            const deskRightSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.50), goldenWoodMat);
            deskRightSide.position.set(blk.centerX + blk.width / 2 - 0.03, 0.37, deskZ);

            group.add(deskTop, deskFrontPanel, deskLeftSide, deskRightSide);

            const seatStep = blk.width / blk.seatsPerRow;
            const startSeatX = blk.centerX - blk.width / 2 + seatStep / 2;
            for (let s = 0; s < blk.seatsPerRow; s++) {
                const cx = startSeatX + s * seatStep;
                const cz = rowZ;
                const audChair = createYellowAuditoriumChair();
                audChair.position.set(cx, 0, cz);
                audChair.rotation.y = 0;
                audChair.userData = {
                    chairIndex: chairIdxCounter++,
                    cx: cx,
                    cz: cz,
                    seatY: 0,
                    faceRotY: Math.PI
                };
                group.add(audChair);
                chairs.push(audChair);
            }
        });
    }
}


