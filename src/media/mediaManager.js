// =========================================================================
// YouTube, Google Drive, PDF.js, Device Media & Screen Share Manager
// Module: src/media/mediaManager.js
// =========================================================================

//  - Video YouTube nằm trong lớp CSS3D đặt SAU canvas WebGL, được biến đổi bằng đúng ma trận camera 3D.
//  - Trên tường có một "lỗ" trong suốt đúng bằng mặt TV, nên video hiện ra như dán chặt lên tường,
//    xoay/zoom theo camera và bị nhân vật đứng trước che khuất.
//  - Mọi thiết bị giữ cùng một "trạng thái video" { videoId, playing, pos, at }. Chủ phòng gửi trạng thái
//    này khi bấm Phát/Dừng/Tua, mỗi 3 giây, và ngay khi có người mới vào => ai vào sau cũng thấy đúng đoạn đang chiếu.

// Nhận diện đầy đủ mọi định dạng Link Google Drive (kể cả multi-account /u/N/)
function extractGoogleDriveInfo(url) {
    const s = (url || '').trim();
    if (/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\//i.test(s)) {
        return { id: null, docType: 'folder' };
    }
    let m = s.match(/docs\.google\.com\/(presentation|document|spreadsheets)\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{15,})/i);
    if (m) return { id: m[2], docType: m[1].toLowerCase() };

    m = s.match(/(?:drive|docs)\.google\.com\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{15,})/i);
    if (m) return { id: m[1], docType: 'file' };

    m = s.match(/(?:drive|docs)\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{15,})/i);
    if (m) return { id: m[1], docType: 'file' };

    return null;
}
function extractGoogleDriveID(url) {
    const info = extractGoogleDriveInfo(url);
    return info ? info.id : null;
}

function extractYouTubeID(url) {
    const s = (url || '').trim();
    if (VALID_YOUTUBE_ID_RE.test(s)) return s;
    try {
        const parsed = new URL(s.startsWith('http') ? s : 'https://' + s);
        const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
        if (host === 'youtu.be') {
            const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
            return VALID_YOUTUBE_ID_RE.test(seg) ? seg : null;
        }
        if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
            const vParam = parsed.searchParams.get('v');
            if (vParam && VALID_YOUTUBE_ID_RE.test(vParam)) return vParam;
            const parts = parsed.pathname.split('/').filter(Boolean);
            if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
                return VALID_YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
            }
        }
    } catch (e) {}
    const match = s.match(/(?:youtu\.be\/|\/(?:embed|shorts|live|v)\/|[?&]v=)([a-zA-Z0-9_-]{11})(?:[/?#&]|$)/);
    return (match && VALID_YOUTUBE_ID_RE.test(match[1])) ? match[1] : null;
}
function extractYouTubeStart(url) {
    const m = (url || '').match(/[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?/);
    if (!m) return 0;
    return (parseInt(m[1] || 0) * 3600) + (parseInt(m[2] || 0) * 60) + parseInt(m[3] || 0);
}

// Xử lý nút "Phát" từ ô dán Link (Hỗ trợ đầy đủ cả Google Drive và YouTube)
function playMediaUrlFromInput() {
    if (!requireHostPermission()) return;
    const input = document.getElementById('youtube-url-input');
    const raw = input ? input.value.trim() : '';
    if (!raw) {
        showToast('⚠️ Vui lòng dán link YouTube hoặc Google Drive vào ô!');
        return;
    }

    // 1. Kiểm tra link Google Drive
    const driveInfo = extractGoogleDriveInfo(raw);
    if (driveInfo) {
        if (driveInfo.docType === 'folder') {
            showToast('⚠️ Đây là link Thư mục Drive! Hãy mở file Video/Ảnh/PDF bên trong và copy link của file đó.');
            return;
        }
        if (driveInfo.id) {
            playGoogleDriveVideo(driveInfo.id, driveInfo.docType);
            return;
        }
    }

    // 2. Kiểm tra link YouTube
    const ytId = extractYouTubeID(raw);
    if (ytId) {
        playYouTubeVideo(ytId, extractYouTubeStart(raw));
        return;
    }

    showToast('❌ Link không hợp lệ! Hãy dán link YouTube hoặc link chia sẻ file Google Drive.');
}

function buildGoogleDriveEmbedUrl(driveId, docType = 'file') {
    if (docType === 'presentation') {
        return `https://docs.google.com/presentation/d/${driveId}/embed?start=true&loop=false&delayms=5000`;
    }
    if (docType === 'document') {
        return `https://docs.google.com/document/d/${driveId}/preview`;
    }
    if (docType === 'spreadsheets') {
        return `https://docs.google.com/spreadsheets/d/${driveId}/preview`;
    }
    return `https://drive.google.com/file/d/${driveId}/preview`;
}

function stopGoogleDrivePlayback() {
    currentDriveId = null;
    currentDriveDocType = 'file';
    gdriveInteractive = false;
    const gWrap = document.getElementById('gdrive-player-wrap');
    if (gWrap) {
        gWrap.textContent = '';
        gWrap.style.display = 'none';
    }
    const layer = document.getElementById('css3d-layer');
    const tvBox = document.getElementById('tv-youtube-container');
    if (layer) layer.classList.remove('interactive-drive');
    if (tvBox) tvBox.classList.remove('interactive-drive');
}

function applyGoogleDriveViewOnScreen(driveId, docType = 'file') {
    if (typeof driveId !== 'string' || !VALID_DRIVE_ID_RE.test(driveId)) return;
    const safeDocType = ALLOWED_DRIVE_DOC_TYPES.has(docType) ? docType : 'file';

    stopScreenSharing();
    stopLocalDeviceVideo();
    stopYouTubePlayback();

    currentDriveId = driveId;
    currentDriveDocType = safeDocType;
    currentScreenMode = 'gdrive';
    gdriveInteractive = true;

    const ytWrap = document.getElementById('yt-player-wrap');
    const gWrap = document.getElementById('gdrive-player-wrap');
    if (ytWrap) ytWrap.style.display = 'none';
    if (gWrap) {
        gWrap.style.display = 'block';
        gWrap.textContent = '';
        const ifr = document.createElement('iframe');
        ifr.src = buildGoogleDriveEmbedUrl(currentDriveId, currentDriveDocType);
        ifr.allow = 'autoplay; encrypted-media; fullscreen';
        ifr.allowFullscreen = true;
        ifr.style.width = LED_IFRAME_W + 'px';
        ifr.style.height = LED_IFRAME_H + 'px';
        ifr.style.border = '0';
        ifr.style.display = 'block';
        ifr.style.pointerEvents = 'auto';
        gWrap.appendChild(ifr);
    }
    syncTvScreenVisibility();
    renderDockButtons();
}

function playGoogleDriveVideo(driveId, docType = 'file') {
    if (!requireHostPermission()) return;
    closeScreenModal();
    applyGoogleDriveViewOnScreen(driveId, docType);
    camYaw = 0;
    camPitch = cameraViewMode === '1st' ? -0.05 : 0.18;
    charState.rotY = Math.PI;
    broadcastScreenSync({ screenMode: 'gdrive', driveId: currentDriveId, docType: currentDriveDocType });
    showToast('🎬 Đã chiếu Google Drive lên màn hình! Hãy bấm nút Play trên màn hình 3D để phát.');
}

function toggleGoogleDriveInteractive() {
    gdriveInteractive = !gdriveInteractive;
    syncTvScreenVisibility();
    renderDockButtons();
    showToast(gdriveInteractive
        ? '👆 Đã bật chạm trực tiếp màn hình Drive (Bấm Play/Tua ngay trên màn hình 3D)'
        : '🔄 Đã khóa chạm màn hình Drive để xoay góc nhìn 3D mượt mà');
}

function reloadGoogleDriveIframe() {
    if (!currentDriveId) return;
    applyGoogleDriveViewOnScreen(currentDriveId, currentDriveDocType);
    showToast('🔄 Đã làm mới trình phát Google Drive!');
}

function ytSharedTime() {
    if (!ytShared) return 0;
    return ytShared.playing ? ytShared.pos + (Date.now() - ytShared.at) / 1000 : ytShared.pos;
}
function ytActive() {
    return inRoomView && currentMode === 'meeting' && currentScreenMode === 'youtube' && !!ytShared && !!ytShared.videoId;
}

// ---- Tải YouTube IFrame API & tạo player (1 lần duy nhất) ----
function ytEnsurePlayer() {
    if (ytPlayer || ytApiRequested) return;
    ytApiRequested = true;
    const create = () => {
        const vars = { autoplay: 1, controls: 0, rel: 0, modestbranding: 1, playsinline: 1, disablekb: 1, iv_load_policy: 3, fs: 0 };
        if (/^https?:$/.test(window.location.protocol)) vars.origin = window.location.origin;
        ytPlayer = new YT.Player('yt-player-mount', {
            width: LED_IFRAME_W, height: LED_IFRAME_H, playerVars: vars,
            events: {
                onReady: () => {
                    ytPlayerReady = true;
                    try { if (ytMutedLocal) ytPlayer.mute(); } catch (e) {}
                    ytApplyLocal();
                },
                onStateChange: ytOnStateChange,
                onAutoplayBlocked: ytHandleAutoplayBlocked,
                onError: (e) => {
                    const code = e && e.data;
                    const msg = (code === 101 || code === 150) ? 'Video này không cho phép nhúng'
                              : (code === 100) ? 'Video không tồn tại hoặc ở chế độ riêng tư'
                              : (code === 153) ? 'Lỗi 153: cần mở trang qua http(s) (không mở trực tiếp file)'
                              : 'Mã lỗi ' + code;
                    showToast('⚠️ YouTube: ' + msg);
                }
            }
        });
    };
    if (window.YT && window.YT.Player) { create(); return; }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') prev(); create(); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApiRequested = false; showToast('❌ Không tải được trình phát YouTube'); };
    document.head.appendChild(s);
}

function ytOnStateChange(e) {
    if (!e) return;
    if (e.data === 1) {
        ytAutoplayFails = 0;
        // Khi player bắt đầu phát thực tế sau khi tải xong, căn chỉnh lại ngay theo mốc thời gian chung của phòng
        if (ytShared && ytShared.playing) {
            const target = ytSharedTime();
            const cur = ytPlayer.getCurrentTime() || 0;
            if (Math.abs(cur - target) > 0.65) {
                try { ytPlayer.seekTo(target + 0.1, true); } catch (err) {}
            }
        }
    }
    // Video chiếu hết: chủ phòng báo cả phòng chuyển sang trạng thái dừng
    if (e.data === 0 && playerRole === 'host' && ytActive() && ytShared.playing) {
        let dur = 0; try { dur = ytPlayer.getDuration(); } catch (err) {}
        ytShared.pos = dur || ytSharedTime(); ytShared.playing = false; ytShared.at = Date.now();
        ytBroadcast('PAUSE'); renderDockButtons();
    }
}
function ytHandleAutoplayBlocked() {
    if (ytMutedLocal) return;
    ytMutedLocal = true;
    try { ytPlayer.mute(); ytPlayer.playVideo(); } catch (e) {}
    showToast('🔇 Trình duyệt chặn tiếng tự động. Bấm "🔊 Bật tiếng video" ở thanh dưới.');
    renderDockButtons();
}

// ---- Đồng bộ thời gian phát nhạc YouTube độ chính xác cao giữa các thiết bị ----
function ytApplyLocal(forceSeek) {
    if (!ytPlayerReady || !ytPlayer) { if (ytActive()) ytEnsurePlayer(); return; }
    try {
        if (!ytActive()) {
            const st0 = ytPlayer.getPlayerState();
            if (st0 === 1 || st0 === 3) ytPlayer.pauseVideo();
            return;
        }
        const sh = ytShared, target = Math.max(0, ytSharedTime());
        if (ytLoadedVideoId !== sh.videoId) {
            ytLoadedVideoId = sh.videoId;
            const args = { videoId: sh.videoId, startSeconds: target };
            if (sh.playing) ytPlayer.loadVideoById(args); else ytPlayer.cueVideoById(args);
            return;
        }
        const st = ytPlayer.getPlayerState(), cur = ytPlayer.getCurrentTime() || 0;
        // Khi video ở trạng thái ENDED (0): chỉ bỏ qua nếu đang dừng và không yêu cầu tua/phát lại
        if (st === 0 && !sh.playing && !forceSeek) return;
        if (st === 0 && (sh.playing || forceSeek)) {
            ytPlayer.seekTo(target, true);
            if (sh.playing) ytPlayer.playVideo();
            return;
        }
        const drift = target - cur;
        const absDrift = Math.abs(drift);

        if (st === 5 && !sh.playing) {
            if (absDrift > 0.5) ytPlayer.cueVideoById({ videoId: sh.videoId, startSeconds: target });
            return;
        }
        // Nếu lệch > 0.85s (hoặc vừa bấm Tua / Phát): nhảy thẳng tới đúng mốc thời gian chung (+0.1s bù trễ nạp buffer)
        const hardTol = forceSeek ? 0.2 : (sh.playing ? 0.85 : 0.45);
        if ((st === 1 || st === 2 || st === 3) && absDrift > hardTol) {
            if (typeof ytPlayer.setPlaybackRate === 'function') {
                try { ytPlayer.setPlaybackRate(1.0); } catch (e) {}
            }
            ytPlayer.seekTo(target + (sh.playing ? 0.1 : 0), true);
        } else if (sh.playing && st === 1 && typeof ytPlayer.setPlaybackRate === 'function') {
            // Nếu lệch nhỏ (0.22s .. 0.85s): điều chỉnh nhẹ tốc độ phát (1.05x hoặc 0.95x) để 2 thiết bị khớp nhịp nhạc mượt mà không bị khựng tiếng
            try {
                if (absDrift > 0.22) {
                    ytPlayer.setPlaybackRate(drift > 0 ? 1.05 : 0.95);
                } else if (ytPlayer.getPlaybackRate() !== 1.0) {
                    ytPlayer.setPlaybackRate(1.0);
                }
            } catch (e) {}
        }
        if (sh.playing && st !== 1 && st !== 3) ytPlayer.playVideo();
        if (!sh.playing && (st === 1 || st === 3)) ytPlayer.pauseVideo();
    } catch (e) {}
}

// Chủ phòng: lấy vị trí thật của player làm chuẩn cho mô hình
function ytRefreshModelFromPlayer() {
    if (!ytShared || !ytPlayerReady || !ytActive()) return;
    try {
        const st = ytPlayer.getPlayerState();
        if (st === 1 || st === 2) {
            ytShared.pos = ytPlayer.getCurrentTime();
            ytShared.at = Date.now();
        }
    } catch (e) {}
}

function ytBroadcast(action) {
    if (playerRole !== 'host' || !ytShared) return;
    sendNetworkMessage('yt_sync', {
        id: myClientId, action: action, videoId: ytShared.videoId,
        playing: ytShared.playing, pos: ytSharedTime(), sentAt: Date.now(), hostName: playerName
    }, false);
}

// Thiết bị khác: nhận trạng thái từ chủ phòng và bù thời gian truyền tin qua mạng (network transit delay)
function ytReceiveState(data) {
    if (!data || typeof data.videoId !== 'string' || !VALID_YOUTUBE_ID_RE.test(data.videoId)) return;
    const playing = data.playing !== false;
    let syncedPos = Number(data.pos) || 0;
    const sentAt = Number(data.sentAt || data._sentAt || 0);
    if (playing && sentAt > 0) {
        const transitSec = (Date.now() - sentAt) / 1000;
        // Bù độ trễ mạng nếu đồng hồ 2 máy chênh lệch trong khoảng hợp lý (0 .. 4 giây)
        if (transitSec > 0 && transitSec < 4.0) {
            syncedPos += transitSec;
        }
    }
    ytShared = { videoId: data.videoId, playing: playing, pos: syncedPos, at: Date.now() };
    if (currentScreenMode !== 'youtube') enterYouTubeMode();
    const forceImmediate = (data.action === 'SEEK' || data.action === 'PLAY' || data.action === 'PAUSE' || data.action === 'SYNC_REPLY');
    ytApplyLocal(forceImmediate);
    renderDockButtons();
}

function enterYouTubeMode() {
    stopScreenSharing();
    stopLocalDeviceVideo();
    stopGoogleDrivePlayback();
    const ytWrap = document.getElementById('yt-player-wrap');
    if (ytWrap) ytWrap.style.display = 'block';
    currentScreenMode = 'youtube';
    syncTvScreenVisibility();
    renderDockButtons();
}

function playYouTubeVideo(videoId, startSec) {
    if (!requireHostPermission()) return;
    closeScreenModal();
    stopScreenSharing();
    stopLocalDeviceVideo();
    stopGoogleDrivePlayback();
    const ytWrap = document.getElementById('yt-player-wrap');
    if (ytWrap) ytWrap.style.display = 'block';
    ytShared = { videoId: videoId, playing: true, pos: startSec || 0, at: Date.now() };
    ytLoadedVideoId = null;
    currentScreenMode = 'youtube';
    syncTvScreenVisibility();
    ytApplyLocal();
    renderDockButtons();
    broadcastScreenSync({ screenMode: 'youtube', videoId: videoId, playing: true, pos: ytShared.pos });
    showToast('▶️ Đang chiếu Video YouTube lên màn hình 3D!');
}

// Dừng video phát từ thiết bị và giải phóng bộ nhớ Blob URL + luồng WebRTC
function stopLocalDeviceVideo() {
    unpublishWebRTCMediaStream();
    const vid = document.getElementById('device-video-player');
    if (vid) {
        try { vid.pause(); } catch (e) {}
        vid.onloadeddata = null;
        vid.onended = null;
        vid.onerror = null;
        vid.removeAttribute('src');
        try { vid.load(); } catch (e) {}
    }
    if (deviceVideoObjectUrl) {
        try { URL.revokeObjectURL(deviceVideoObjectUrl); } catch (e) {}
        deviceVideoObjectUrl = null;
    }
    if (localVideoTexture) {
        try { localVideoTexture.dispose(); } catch (e) {}
        localVideoTexture = null;
    }
    if (screenDisplayMesh && meetingScreenTexture) {
        screenDisplayMesh.material.map = meetingScreenTexture;
        screenDisplayMesh.material.needsUpdate = true;
    }
}

function hasUnconnectedWebRTCPeer() {
    const peerIds = Object.keys(remotePlayers);
    if (peerIds.length === 0) return false;
    return peerIds.some(pid => {
        const pc = peerConnections[pid];
        return !pc || (pc.iceConnectionState !== 'connected' && pc.iceConnectionState !== 'completed');
    });
}

// Tải Ảnh từ thiết bị lên màn hình
function handleDeviceImageFile(event) {
    if (!requireHostPermission()) return;
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const myGen = ++mediaLoadGeneration;
    closeScreenModal();
    stopYouTubePlayback();
    stopGoogleDrivePlayback();
    stopScreenSharing();
    stopLocalDeviceVideo();

    const reader = new FileReader();
    reader.onload = function(e) {
        if (myGen !== mediaLoadGeneration) return;
        const img = new Image();
        img.onload = function() {
            if (myGen !== mediaLoadGeneration) return;
            const ctx = meetingScreenCtx;
            const w = meetingScreenCanvas.width;
            const h = meetingScreenCanvas.height;
            ctx.fillStyle = '#090d16';
            ctx.fillRect(0, 0, w, h);

            const imgAspect = img.width / img.height;
            const canvasAspect = w / h;
            let renderW, renderH, offsetX, offsetY;
            if (imgAspect > canvasAspect) {
                renderW = w; renderH = w / imgAspect; offsetX = 0; offsetY = (h - renderH) / 2;
            } else {
                renderH = h; renderW = h * imgAspect; offsetX = (w - renderW) / 2; offsetY = 0;
            }
            ctx.drawImage(img, offsetX, offsetY, renderW, renderH);
            meetingScreenTexture.needsUpdate = true;
            screenDisplayMesh.material.map = meetingScreenTexture;
            screenDisplayMesh.material.needsUpdate = true;

            currentScreenMode = 'image';
            syncTvScreenVisibility();
            renderDockButtons();
            const dataUrl = meetingScreenCanvas.toDataURL('image/jpeg', 0.78);
            broadcastScreenSync({ screenMode: 'device_image', image: dataUrl });
            showToast('🖼️ Đã chiếu Ảnh từ thiết bị lên màn hình!');
        };
        img.onerror = () => showToast('❌ Không thể đọc tệp ảnh này!');
        img.src = e.target.result;
    };
    reader.onerror = () => showToast('❌ Lỗi khi tải ảnh từ thiết bị!');
    reader.readAsDataURL(file);
}

function drawVideoElementFitToScreen(vid) {
    if (!vid || vid.readyState < 2 || !vid.videoWidth || !vid.videoHeight) return false;
    const ctx = meetingScreenCtx;
    const w = meetingScreenCanvas.width;
    const h = meetingScreenCanvas.height;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const vAspect = vid.videoWidth / vid.videoHeight;
    const cAspect = w / h;
    let rw = w, rh = h, ox = 0, oy = 0;
    if (vAspect > cAspect) {
        rw = w; rh = w / vAspect; ox = 0; oy = (h - rh) / 2;
    } else {
        rh = h; rw = h * vAspect; ox = (w - rw) / 2; oy = 0;
    }
    ctx.drawImage(vid, ox, oy, rw, rh);
    meetingScreenTexture.needsUpdate = true;
    if (screenDisplayMesh) {
        screenDisplayMesh.visible = true;
        if (screenDisplayMesh.material.map !== meetingScreenTexture) {
            screenDisplayMesh.material.map = meetingScreenTexture;
            screenDisplayMesh.material.needsUpdate = true;
        }
    }
    return true;
}

// Vẽ khung hình hiện tại của video thiết bị lên meetingScreenCanvas & phát luồng WebRTC
function drawCurrentDeviceVideoFrameToScreen(broadcastToPeers = false) {
    const vid = document.getElementById('device-video-player');
    if (!drawVideoElementFitToScreen(vid)) return;

    // Chỉ gửi ảnh JPEG dự phòng nếu không có luồng WebRTC hoặc có thành viên chưa thông WebRTC
    if (broadcastToPeers && playerRole === 'host' && (!activeHostMediaStream || hasUnconnectedWebRTCPeer())) {
        const now = performance.now();
        if (now - lastDeviceVideoBroadcastTime > 650) {
            lastDeviceVideoBroadcastTime = now;
            try {
                const frameJpg = meetingScreenCanvas.toDataURL('image/jpeg', 0.48);
                broadcastScreenSync({ screenMode: 'screen_frame', frame: frameJpg, silent: true });
            } catch (e) {}
        }
    }
}

// Tải Video MP4/WebM từ thiết bị lên màn hình và truyền trực tiếp qua WebRTC 60fps kèm âm thanh
function handleDeviceVideoFile(event) {
    if (!requireHostPermission()) return;
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;

    closeScreenModal();
    stopYouTubePlayback();
    stopGoogleDrivePlayback();
    stopScreenSharing();
    stopLocalDeviceVideo();

    deviceVideoObjectUrl = URL.createObjectURL(file);
    const vid = document.getElementById('device-video-player');
    vid.src = deviceVideoObjectUrl;
    vid.loop = true;
    vid.playsInline = true;
    vid.muted = false;

    currentScreenMode = 'device_video';
    screenDisplayMesh.material.map = meetingScreenTexture;
    screenDisplayMesh.material.needsUpdate = true;
    syncTvScreenVisibility();

    const startWebRTCStreamFromVideo = () => {
        try {
            const stream = vid.captureStream ? vid.captureStream(30) : (vid.mozCaptureStream ? vid.mozCaptureStream(30) : null);
            if (stream) {
                publishWebRTCMediaStream(stream);
                broadcastScreenSync({ screenMode: 'webrtc_stream', sourceType: 'device_video' });
            }
        } catch (e) {}
    };

    const startPlaybackSmoothly = () => {
        drawCurrentDeviceVideoFrameToScreen(true);
        const p = vid.play();
        if (p && typeof p.then === 'function') {
            p.then(() => {
                startWebRTCStreamFromVideo();
                renderDockButtons();
                showToast(`🎬 Đang phát mượt Video WebRTC 60fps: ${file.name}`);
            }).catch(() => {
                vid.muted = true;
                vid.play().then(() => {
                    startWebRTCStreamFromVideo();
                    renderDockButtons();
                    showToast('🔇 Đang phát video WebRTC (Bấm "🔊 Bật tiếng" ở thanh dưới để nghe âm thanh)');
                }).catch(() => {
                    renderDockButtons();
                    showToast('▶️ Video đã sẵn sàng! Bấm nút "▶️ Phát" ở thanh dưới để chạy.');
                });
            });
        } else {
            startWebRTCStreamFromVideo();
            renderDockButtons();
        }
    };

    if (vid.readyState >= 2) {
        startPlaybackSmoothly();
    } else {
        vid.onloadeddata = () => {
            vid.onloadeddata = null;
            startPlaybackSmoothly();
        };
    }
    vid.onerror = () => {
        showToast('❌ Định dạng video này không được trình duyệt hỗ trợ (Hãy dùng file .MP4 hoặc .WebM)!');
    };
}

function toggleDeviceVideoPlay() {
    if (!requireHostPermission()) return;
    const vid = document.getElementById('device-video-player');
    if (!vid || !vid.src) return;
    if (vid.paused) {
        vid.play().catch(() => {
            vid.muted = true;
            vid.play().catch(() => {});
        });
        showToast('▶️ Tiếp tục phát video thiết bị');
    } else {
        vid.pause();
        drawCurrentDeviceVideoFrameToScreen(true);
        showToast('⏸️ Đã tạm dừng video thiết bị');
    }
    renderDockButtons();
}

function toggleDeviceVideoMute() {
    const vid = document.getElementById('device-video-player');
    if (!vid) return;
    vid.muted = !vid.muted;
    if (!vid.muted && vid.paused) {
        vid.play().catch(() => {});
    }
    renderDockButtons();
    showToast(vid.muted ? '🔇 Đã tắt tiếng video thiết bị' : '🔊 Đã bật tiếng video thiết bị');
}

function seekDeviceVideo(seconds) {
    if (!requireHostPermission()) return;
    const vid = document.getElementById('device-video-player');
    if (!vid || !vid.src) return;
    const dur = Number.isFinite(vid.duration) ? vid.duration : 999999;
    vid.currentTime = Math.max(0, Math.min(dur, (vid.currentTime || 0) + seconds));
    setTimeout(() => drawCurrentDeviceVideoFrameToScreen(true), 60);
    showToast(seconds > 0 ? `⏩ Tua nhanh +${seconds}s` : `⏪ Tua lùi ${seconds}s`);
    renderDockButtons();
}

// Rời chế độ YouTube: dừng hẳn, ẩn khung player và xóa trạng thái video
function stopYouTubePlayback() {
    ytShared = null;
    ytLoadedVideoId = null;
    if (ytPlayerReady && ytPlayer) {
        try { ytPlayer.stopVideo(); } catch (e) {}
    }
    const ytWrap = document.getElementById('yt-player-wrap');
    if (ytWrap) ytWrap.style.display = 'none';
}

function toggleYouTubePlay() {
    if (!requireHostPermission() || !ytShared) return;
    ytRefreshModelFromPlayer();
    let action;
    if (ytShared.playing) {
        ytShared.pos = ytSharedTime(); ytShared.playing = false; ytShared.at = Date.now(); action = 'PAUSE';
        showToast('⏸️ Đã tạm dừng video cho cả phòng');
    } else {
        ytShared.playing = true; ytShared.at = Date.now(); action = 'PLAY';
        showToast('▶️ Tiếp tục phát video cho cả phòng');
    }
    ytApplyLocal(); ytBroadcast(action); renderDockButtons();
}
function ytSeekBy(delta) {
    if (!requireHostPermission() || !ytShared) return;
    ytRefreshModelFromPlayer();
    ytShared.pos = Math.max(0, ytSharedTime() + delta); ytShared.at = Date.now();
    ytApplyLocal(true); ytBroadcast('SEEK');
    showToast(delta < 0 ? `⏪ Lùi ${-delta} giây cho cả phòng` : `⏩ Tua ${delta} giây cho cả phòng`);
}
// Bật/tắt tiếng riêng trên thiết bị của mình (không ảnh hưởng người khác)
function ytToggleMute() {
    ytMutedLocal = !ytMutedLocal;
    try {
        if (ytMutedLocal) {
            ytPlayer.mute();
        } else {
            ytPlayer.unMute();
            if (ytShared && ytShared.playing) {
                ytPlayer.playVideo();
                ytApplyLocal(true);
            }
        }
    } catch (e) {}
    renderDockButtons();
}

// Chủ phòng gửi lại toàn bộ trạng thái phòng & màn chiếu cho người mới vào
function sendFullScreenState(light) {
    if (playerRole !== 'host') return;
    const base = { id: myClientId, hostName: playerName, silent: true };
    sendNetworkMessage('screen', Object.assign({ screenMode: 'room_type', roomType: currentRoomType }, base));
    sendNetworkMessage('screen', Object.assign({ screenMode: 'resize_table', pCount: participantCount }, base));
    if (currentScreenMode === 'none') {
        sendNetworkMessage('screen', Object.assign({ screenMode: 'none' }, base));
    } else if (currentScreenMode === 'youtube' && ytShared) {
        ytRefreshModelFromPlayer();
        sendNetworkMessage('screen', Object.assign({ screenMode: 'youtube', videoId: ytShared.videoId, playing: ytShared.playing, pos: ytSharedTime() }, base));
    } else if (currentScreenMode === 'device_video' || currentScreenMode === 'screen_share') {
        sendNetworkMessage('screen', Object.assign({ screenMode: 'webrtc_stream', sourceType: currentScreenMode }, base));
    } else if (currentScreenMode === 'gdrive' && currentDriveId) {
        sendNetworkMessage('screen', Object.assign({ screenMode: 'gdrive', driveId: currentDriveId, docType: currentDriveDocType }, base));
    } else if (currentScreenMode === 'image' && !light) {
        sendNetworkMessage('screen', Object.assign({ screenMode: 'device_image', image: meetingScreenCanvas.toDataURL('image/jpeg', 0.72) }, base));
    } else if (currentScreenMode === 'slide') {
        sendNetworkMessage('screen', Object.assign({ screenMode: 'slide', slideIndex: slideIndex, stickyNotes: stickyNotes }, base));
    } else if (currentScreenMode === 'pdf' && currentPdfDoc && !light) {
        sendNetworkMessage('screen', Object.assign({ screenMode: 'pdf_slide', page: currentPdfPage, total: totalPdfPages, slideImage: meetingScreenCanvas.toDataURL('image/jpeg', 0.65) }, base));
    }
}

let ytSyncInitialized = false;
function initYouTubeSync() {
    if (ytSyncInitialized) return;
    ytSyncInitialized = true;
    // Nhịp đồng bộ của chủ phòng
    setInterval(() => {
        if (playerRole !== 'host' || currentScreenMode !== 'youtube' || !ytShared) return;
        ytRefreshModelFromPlayer();
        ytBroadcast('TICK');
    }, YT_TICK_MS);
    // Người xem: tự sửa lệch giờ, tự phát lại, và xử lý trình duyệt chặn autoplay có tiếng
    setInterval(() => {
        if (playerRole === 'host' || !ytActive() || !ytPlayerReady) return;
        ytApplyLocal();
        try {
            const st = ytPlayer.getPlayerState();
            if (ytShared.playing && (st === -1 || st === 5 || st === 2)) {
                if (++ytAutoplayFails >= 3) ytHandleAutoplayBlocked();
            } else if (st === 1) ytAutoplayFails = 0;
        } catch (e) {}
    }, 2000);
}

// ---- Đồng bộ hiển thị màn hình LED 3D gắn chặt vào tường ----
function syncTvScreenVisibility() {
    const showCss3d = inRoomView && currentMode === 'meeting' && (currentScreenMode === 'youtube' || currentScreenMode === 'gdrive');
    const isInteractiveDrive = showCss3d && currentScreenMode === 'gdrive' && gdriveInteractive;
    if (tvHoleMesh) tvHoleMesh.visible = showCss3d && !isInteractiveDrive;
    if (screenDisplayMesh) screenDisplayMesh.visible = !showCss3d;
    const layer = document.getElementById('css3d-layer');
    const tvBox = document.getElementById('tv-youtube-container');
    if (layer) {
        layer.style.display = showCss3d ? 'block' : 'none';
        layer.classList.toggle('interactive-drive', isInteractiveDrive);
    }
    if (tvBox) {
        tvBox.classList.toggle('interactive-drive', isInteractiveDrive);
    }
    return showCss3d;
}
function updateTvCss3D() {
    if (!syncTvScreenVisibility()) return;
    if (cssRenderer && cssScene) {
        cssRenderer.render(cssScene, camera);
    }
}

// ================= TRÌNH CHIẾU SLIDE PDF / POWERPOINT =================
async function handlePdfFile(event) {
    if (!requireHostPermission()) return;
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const myGen = ++mediaLoadGeneration;
    closeScreenModal();
    stopYouTubePlayback();
    stopGoogleDrivePlayback();
    stopScreenSharing();
    stopLocalDeviceVideo();

    const fileReader = new FileReader();
    fileReader.onload = async function() {
        if (myGen !== mediaLoadGeneration) return;
        try {
            disposeCurrentPdfDoc();
            const typedarray = new Uint8Array(this.result);
            const loadedDoc = await pdfjsLib.getDocument(typedarray).promise;
            if (myGen !== mediaLoadGeneration) {
                try { loadedDoc.destroy(); } catch (e) {}
                return;
            }
            currentPdfDoc = loadedDoc;
            totalPdfPages = currentPdfDoc.numPages;
            currentPdfPage = 1;
            currentScreenMode = 'pdf';
            syncTvScreenVisibility();
            await renderAndBroadcastPdfPage(currentPdfPage);
            renderDockButtons();
            showToast(`📄 Đã mở bài thuyết trình (${totalPdfPages} trang)`);
        } catch(err) {
            showToast('❌ Không thể mở file slide này!');
        }
    };
    fileReader.onerror = () => showToast('❌ Lỗi khi đọc file PDF từ thiết bị!');
    fileReader.readAsArrayBuffer(file);
}

async function renderAndBroadcastPdfPage(pageNum) {
    if (!currentPdfDoc) return;
    currentPdfPage = Math.max(1, Math.min(pageNum, totalPdfPages));
    const page = await currentPdfDoc.getPage(currentPdfPage);

    const viewport = page.getViewport({ scale: 1.8 });
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = viewport.width;
    tempCanvas.height = viewport.height;
    const tempCtx = tempCanvas.getContext('2d');

    await page.render({ canvasContext: tempCtx, viewport: viewport }).promise;

    const ctx = meetingScreenCtx;
    const w = meetingScreenCanvas.width;
    const h = meetingScreenCanvas.height;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const imgAspect = tempCanvas.width / tempCanvas.height;
    const canvasAspect = w / h;
    let renderW, renderH, offsetX, offsetY;
    if (imgAspect > canvasAspect) {
        renderW = w; renderH = w / imgAspect; offsetX = 0; offsetY = (h - renderH) / 2;
    } else {
        renderH = h; renderW = h * imgAspect; offsetX = (w - renderW) / 2; offsetY = 0;
    }
    ctx.drawImage(tempCanvas, offsetX, offsetY, renderW, renderH);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    drawRoundRect(ctx, w/2 - 140, h - 50, 280, 40, 20);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 20px Be Vietnam Pro, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Slide: Trang ${currentPdfPage} / ${totalPdfPages}`, w/2, h - 24);

    meetingScreenTexture.needsUpdate = true;
    screenDisplayMesh.visible = true;

    const slideSnapshot = meetingScreenCanvas.toDataURL('image/jpeg', 0.65);
    broadcastScreenSync({
        screenMode: 'pdf_slide',
        page: currentPdfPage,
        total: totalPdfPages,
        slideImage: slideSnapshot
    });
    playMeetingSlideSound();
}

// ================= CHIA SẺ MÀN HÌNH QUA WEBRTC (60FPS + ÂM THANH) =================
async function startScreenShare() {
    if (!requireHostPermission()) return;
    closeScreenModal();
    stopYouTubePlayback();
    stopGoogleDrivePlayback();
    stopLocalDeviceVideo();
    try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            showToast('Trình duyệt không hỗ trợ chia sẻ màn hình trực tiếp!');
            return;
        }
        const stream = await navigator.mediaDevices.getDisplayMedia({
            video: { cursor: "always", frameRate: { ideal: 30, max: 60 } },
            audio: true
        });
        const video = document.getElementById('projector-video');
        stopScreenSharing();
        video.srcObject = stream;
        video.muted = true;
        await video.play();

        currentScreenMode = 'screen_share';
        syncTvScreenVisibility();
        renderDockButtons();

        // Phát trực tiếp luồng MediaStream (Video + Audio) qua WebRTC tới mọi thành viên trong phòng
        publishWebRTCMediaStream(stream);
        broadcastScreenSync({ screenMode: 'webrtc_stream', sourceType: 'screen_share' });
        showToast('💻 Đang chia sẻ màn hình trực tiếp qua WebRTC 60fps!');

        // Gửi khung hình dự phòng tần suất thấp chỉ khi có máy khách chưa hoàn tất kết nối WebRTC
        screenShareInterval = setInterval(() => {
            if (currentScreenMode !== 'screen_share' || video.paused || video.ended) return;
            if (!activeHostMediaStream || hasUnconnectedWebRTCPeer()) {
                const frameData = meetingScreenCanvas.toDataURL('image/jpeg', 0.48);
                broadcastScreenSync({ screenMode: 'screen_frame', frame: frameData, silent: true });
            }
        }, 800);

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.onended = () => {
                stopScreenSharing();
                if (playerRole === 'host') {
                    resetAllRoomMedia();
                    broadcastScreenSync({ screenMode: 'none' });
                }
                showToast('⏹️ Đã dừng chia sẻ màn hình');
            };
        }
    } catch(e) {
        showToast('Đã hủy chia sẻ màn hình');
    }
}

function stopScreenSharing() {
    unpublishWebRTCMediaStream();
    if (screenShareInterval) { clearInterval(screenShareInterval); screenShareInterval = null; }
    const video = document.getElementById('projector-video');
    if (video && video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
        video.srcObject = null;
    }
}

// Vẽ màn hình chờ trống (Khi tạo phòng mới: không phát bất kỳ media nào)
function renderStandbyScreen() {
    if (!meetingScreenCtx || !meetingScreenCanvas) return;
    const ctx = meetingScreenCtx, w = meetingScreenCanvas.width, h = meetingScreenCanvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 4;
    drawRoundRect(ctx, 36, 36, w - 72, h - 72, 24);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 42px Big Shoulders Display, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PHÒNG: ${(currentRoomId || 'PHONGMOI').toUpperCase()}`, w / 2, h / 2 - 45);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px Be Vietnam Pro, sans-serif';
    ctx.fillText('MÀN HÌNH CHỜ — CHƯA PHÁT MEDIA', w / 2, h / 2 + 10);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px Be Vietnam Pro, sans-serif';
    ctx.fillText('Chủ phòng bấm [📺 Nguồn Chiếu] hoặc phím [M] để chọn Video, YouTube, Google Drive, Ảnh hoặc Slide', w / 2, h / 2 + 58);

    if (meetingScreenTexture) meetingScreenTexture.needsUpdate = true;
    if (screenDisplayMesh) {
        screenDisplayMesh.material.map = meetingScreenTexture;
        screenDisplayMesh.material.needsUpdate = true;
    }
}

// Dọn dẹp triệt để mọi nguồn phát khi Tạo phòng mới hoặc Đổi phòng
function resetAllRoomMedia() {
    mediaLoadGeneration++;
    stopScreenSharing();
    stopLocalDeviceVideo();
    stopYouTubePlayback();
    stopGoogleDrivePlayback();
    disposeCurrentPdfDoc();
    currentPdfPage = 1;
    totalPdfPages = 0;
    stickyNotes = [];
    slideIndex = 0;
    currentScreenMode = 'none';
    renderStandbyScreen();
    syncTvScreenVisibility();
    renderDockButtons();
}

function stopAllMediaByHost() {
    if (!requireHostPermission()) return;
    closeScreenModal();
    resetAllRoomMedia();
    broadcastScreenSync({ screenMode: 'none' });
    showToast('⏹️ Đã dừng toàn bộ Media — Đưa về màn hình trống');
}

function switchToDefaultSlide() {
    if (!requireHostPermission()) return;
    mediaLoadGeneration++;
    closeScreenModal();
    stopYouTubePlayback();
    stopGoogleDrivePlayback();
    stopScreenSharing();
    stopLocalDeviceVideo();
    disposeCurrentPdfDoc();
    currentScreenMode = 'slide';
    slideIndex = 0;
    renderMeetingSlide();
    syncTvScreenVisibility();
    screenDisplayMesh.material.map = meetingScreenTexture;
    screenDisplayMesh.material.needsUpdate = true;
    renderDockButtons();
    broadcastScreenSync({ screenMode: 'slide', slideIndex: slideIndex, stickyNotes: stickyNotes });
    showToast('📊 Đã mở Slide Báo Cáo Mẫu');
}

function renderMeetingSlide() {
    if (currentScreenMode !== 'slide') return;
    const ctx = meetingScreenCtx, w = meetingScreenCanvas.width, h = meetingScreenCanvas.height;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    if (slideIndex === 0) {
        const centerX = 340, centerY = 330, radius = 170;
        ctx.beginPath(); ctx.moveTo(centerX, centerY); ctx.arc(centerX, centerY, radius, -Math.PI / 2, Math.PI * 0.45); ctx.fillStyle = '#3b82f6'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(centerX, centerY); ctx.arc(centerX, centerY, radius, Math.PI * 0.45, -Math.PI / 2); ctx.fillStyle = '#93c5fd'; ctx.fill();
        ctx.fillStyle = '#e2e8f0'; drawRoundRect(ctx, 620, 160, 240, 20, 10); ctx.fill(); drawRoundRect(ctx, 620, 200, 160, 14, 7); ctx.fill();
        const barHeights = [90, 140, 190, 260], barW = 60, gap = 35, startX = 620, baselineY = 520;
        barHeights.forEach((bHeight, i) => { ctx.fillStyle = '#3b82f6'; drawRoundRect(ctx, startX + i * (barW + gap), baselineY - bHeight, barW, bHeight, [6, 6, 0, 0]); ctx.fill(); });
    } else {
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#1e293b'; ctx.font = '800 48px Big Shoulders Display, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('HỘI NGHỊ TRỰC TUYẾN THỜI GIAN THỰC', 90, 120);
        ctx.fillStyle = '#0284c7'; ctx.font = '600 28px Be Vietnam Pro, sans-serif';
        ctx.fillText('• Bất kỳ ai truy cập Link sẽ thấy nhau & tương tác', 90, 220); ctx.fillText('• Trình chiếu Slide PowerPoint, PDF sắc nét từng trang', 90, 290); ctx.fillText('• Chia sẻ màn hình máy tính đồng bộ trực tiếp tới mọi thiết bị', 90, 360);
    }
    stickyNotes.forEach(n => {
        ctx.fillStyle = n.color; drawRoundRect(ctx, n.x, n.y, 170, 120, 10); ctx.fill();
        ctx.fillStyle = '#1e293b'; ctx.font = '700 20px Be Vietnam Pro, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('📌 ' + (n.author || 'Ý kiến'), n.x + 14, n.y + 35);
        ctx.font = '500 18px Be Vietnam Pro, sans-serif'; ctx.fillText(n.text, n.x + 14, n.y + 75);
    });
    meetingScreenTexture.needsUpdate = true;
}

function openScreenModal() { if (!requireHostPermission()) return; document.getElementById('screen-source-modal').style.display = 'flex'; }
function closeScreenModal() { document.getElementById('screen-source-modal').style.display = 'none'; }


