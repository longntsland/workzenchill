// =========================================================================
// Core State, Config & Shared Helpers
// Module: src/core/state.js
// =========================================================================

function drawRoundRect(ctx, x, y, w, h, r) {
    if (typeof r === 'number') r = [r, r, r, r];
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath(); ctx.moveTo(x + r[0], y); ctx.lineTo(x + w - r[1], y); ctx.quadraticCurveTo(x + w, y, x + w, y + r[1]); ctx.lineTo(x + w, y + h - r[2]); ctx.quadraticCurveTo(x + w, y + h, x + w - r[2], y + h); ctx.lineTo(x + r[3], y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r[3]); ctx.lineTo(x, y + r[0]); ctx.quadraticCurveTo(x, y, x + r[0], y); ctx.closePath();
}

// ================= TỰ ĐỘNG CHUẨN HÓA MÃ PHÒNG (VIẾT LIỀN KHÔNG DẤU) =================
function sanitizeRoomString(val) {
    return (val || '').toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d").replace(/Đ/g, "d")
        .replace(/[^a-z0-9_-]/g, "");
}

function sanitizeRoomInput(el) {
    const clean = sanitizeRoomString(el.value);
    if (el.value !== clean) el.value = clean;
}

// ================= QUẢN LÝ NGƯỜI DÙNG & DUY NHẤT 1 CHỦ PHÒNG =================
const myClientId = 'user_' + Math.floor(Math.random() * 899999 + 100000);
const myJoinedAt = Date.now();
let playerName = 'Thành Long';
let currentRoomId = 'phongchinh';
let playerRole = 'guest'; // Mặc định luôn là guest
let playerShirtColor = 0x2563eb;
let playerAvatarType = 'cat'; // 'cat' | 'fox' | 'panda' | 'bot'
let isSharedLinkSession = false;

// Quản lý Target Member khi Host click
let selectedMemberId = null;
let selectedMemberName = null;

// Xử lý link mời
if (window.location.hash && window.location.hash.length > 1) {
    currentRoomId = sanitizeRoomString(decodeURIComponent(window.location.hash.substring(1)));
    isSharedLinkSession = true;
}


// ================= THREE.JS ENGINE =================
let scene, camera, renderer, clock;
let isYouTubePlaying = false, currentMode = 'temple', templeWorldGroup, meetingWorldGroup;
let raycaster = new THREE.Raycaster(), templeWalkables = [], meetingWalkables = [];
let playerRig = null, keys = { w: false, a: false, s: false, d: false, shift: false }, joyVecX = 0, joyVecY = 0;
let camDist = 6.5, camYaw = 0, camPitch = 0.25, isMouseDown = false, prevMouseX = 0, prevMouseY = 0;

const charState = { pos: new THREE.Vector3(0, 0, 5), rotY: 0, speed: 5.0, sprintSpeed: 8.0, isRunning: false, turnBank: 0, action: 'IDLE', dance: 'none', jumpY: 0, jumpVel: 0, actionTimer: 0, seatedChair: null };
let cameraViewMode = '3rd'; // '3rd' (Nhìn từ phía sau) | '1st' (Góc nhìn thứ nhất nhập vai POV)
let bell3D, bellWaveRing, incenseParticles, cushions = [];
let templeKoiList = [], templeHaloRings = [], templeFallingPetals = null;
let bowCount = 0, malaCount = 0, woodfishCount = 0, bellCount = 0;

let meetingScreenCanvas, meetingScreenCtx, meetingScreenTexture, screenDisplayMesh = null, screenFrameMesh = null;
let cssScene = null, cssRenderer = null, cssScreenObj = null;
// Kích thước chuẩn iframe 960x540 và cấu hình màn hình 3D động theo Loại Phòng (Phòng Họp Trắng vs Hội Trường Vàng)
const LED_IFRAME_W = 960, LED_IFRAME_H = 540;
let TV_W = 9.6, TV_H = 5.4;
const TV_POS = { x: 0, y: 4.15, z: -7.72 };
let tvHoleMesh = null;
let localVideoTexture = null;
let deviceVideoObjectUrl = null;
let lastDeviceVideoDrawTime = 0;
let lastDeviceVideoBroadcastTime = 0;
let currentDriveId = null;
let currentDriveDocType = 'file';
let gdriveInteractive = true;
// Mặc định phòng mới tạo KHÔNG chạy bất kỳ media nào ('none')
let currentScreenMode = 'none';
let mediaLoadGeneration = 0;
let activeRemoteVideoPeerId = null;
let templeUrnSmokeParticles = null;
// Loại không gian họp: 'meeting_room' (Phòng Họp Màu Trắng) | 'auditorium' (Hội Trường Rộng Màu Vàng)
let currentRoomType = 'meeting_room';
let slideIndex = 0;
let isMicOn = false, isHandRaised = false;
let chairs = [], stickyNotes = [], dynamicMeetingGroup = null, participantCount = 4;

// Quản lý Microphone & WebRTC Voice Chat P2P Mesh
let localMicStream = null;
let micAnalyser = null;
let micVolume = 0;
const peerConnections = {};

// Quản lý Slide PDF
let currentPdfDoc = null, currentPdfPage = 1, totalPdfPages = 0;
let screenShareInterval = null;

// Quản lý người chơi qua Internet
let remotePlayers = {};
let mqttClient = null;
let lastBroadcastTime = 0;
let lastBroadcastPos = new THREE.Vector3();
let lastBroadcastRot = 0;


function disposeMaterial(mat) {
    if (!mat) return;
    if (Array.isArray(mat)) { mat.forEach(disposeMaterial); return; }
    const texKeys = ['map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap'];
    for (let i = 0; i < texKeys.length; i++) {
        const tex = mat[texKeys[i]];
        if (tex && (!tex.userData || !tex.userData.shared)) {
            try { tex.dispose(); } catch (e) {}
        }
    }
    try { mat.dispose(); } catch (e) {}
}

function disposeObject3D(root) {
    if (!root) return;
    root.traverse(obj => {
        if (obj.geometry && (!obj.geometry.userData || !obj.geometry.userData.shared)) {
            try { obj.geometry.dispose(); } catch (e) {}
        }
        if (obj.material) {
            disposeMaterial(obj.material);
        }
    });
}

function disposeCurrentPdfDoc() {
    if (currentPdfDoc) {
        try { currentPdfDoc.destroy(); } catch (e) {}
        currentPdfDoc = null;
    }
}


let inRoomView = false;                 // đang ở trong phòng (không phải sảnh chọn phòng)
let ytShared = null;                    // { videoId, playing, pos (giây), at (Date.now() lúc ghi pos) }
let ytPlayer = null, ytPlayerReady = false, ytApiRequested = false, ytLoadedVideoId = null;
let ytMutedLocal = false, ytAutoplayFails = 0;
const YT_TICK_MS = 3000;

// Màn hình LED gắn chặt cố định vào tường 3D (sử dụng CSS3DRenderer + THREE.NoBlending giống hệt web concert)

// Video nằm sau canvas nên không thể bấm trực tiếp; mọi điều khiển đi qua thanh dock.
function updateIframeInteractionState() {}

const VALID_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{15,}$/;
const VALID_YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_DRIVE_DOC_TYPES = new Set(['file', 'presentation', 'document', 'spreadsheets']);


const _occCharTarget = new THREE.Vector3();
const _occRayDir = new THREE.Vector3();
const _occHitSet = new Set();
const _groundRayOrigin = new THREE.Vector3();
const _groundRayDown = new THREE.Vector3(0, -1, 0);
const _camDestVec = new THREE.Vector3();
let _micFreqBuffer = null;

// Cầu nối 2 chiều trực tiếp giữa biến trạng thái lõi và các ES Modules trong src/features/
Object.defineProperties(window, {
    renderer:                 { get: () => renderer,                 set: v => { renderer = v; },                 configurable: true },
    templeWorldGroup:         { get: () => templeWorldGroup,         set: v => { templeWorldGroup = v; },         configurable: true },
    currentMode:              { get: () => currentMode,              set: v => { currentMode = v; },              configurable: true },
    inRoomView:               { get: () => inRoomView,               set: v => { inRoomView = v; },               configurable: true },
    isMicOn:                  { get: () => isMicOn,                  set: v => { isMicOn = v; },                  configurable: true },
    playerName:               { get: () => playerName,               set: v => { playerName = v; },               configurable: true },
    playerShirtColor:         { get: () => playerShirtColor,         set: v => { playerShirtColor = v; },         configurable: true },
    playerAvatarType:         { get: () => playerAvatarType,         set: v => { playerAvatarType = v; },         configurable: true },
    bowCount:                 { get: () => bowCount,                 set: v => { bowCount = v; },                 configurable: true },
    malaCount:                { get: () => malaCount,                set: v => { malaCount = v; },                configurable: true },
    woodfishCount:            { get: () => woodfishCount,            set: v => { woodfishCount = v; },            configurable: true },
    bellCount:                { get: () => bellCount,                set: v => { bellCount = v; },                configurable: true },
    templeFallingPetals:      { get: () => templeFallingPetals,      set: v => { templeFallingPetals = v; },      configurable: true },
    musicLoungeDiscoSparkles: { get: () => musicLoungeDiscoSparkles, set: v => { musicLoungeDiscoSparkles = v; }, configurable: true }
});


