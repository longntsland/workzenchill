// =========================================================================
// MQTT Multi-Broker Pool, WebRTC Mesh, Voice Relay & Microphone
// Module: src/network/realtime.js
// =========================================================================

// ================= KẾT NỐI ĐỒNG THỜI ĐA MÁY CHỦ MQTT + BROADCAST CHANNEL =================
// Kết nối song song tới cả EMQX & HiveMQ (+ BroadcastChannel nội bộ) và lọc trùng gói tin bằng _mid.
// Nhờ vậy các thiết bị ở mạng khác nhau (4G / Wi-Fi) chỉ cần có chung ít nhất 1 broker hoạt động là sẽ nhìn thấy nhau 100%!
const BROKER_SERVERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
];
let mqttClientsPool = [];
let localChannel = null;
let subscribedPrefix = null;
let msgSeqCounter = 0;
const seenMessageIds = new Set();

function markMessageSeen(mid) {
    if (!mid) return false;
    if (seenMessageIds.has(mid)) return true;
    seenMessageIds.add(mid);
    if (seenMessageIds.size > 1200) {
        const firstVal = seenMessageIds.values().next().value;
        seenMessageIds.delete(firstVal);
    }
    return false;
}

function updateNetBadgeStatus() {
    const netBadge = document.getElementById('net-badge');
    if (!netBadge) return;
    const connectedCount = mqttClientsPool.filter(c => c && c.connected).length;
    if (connectedCount > 0) {
        netBadge.className = 'net-status';
        netBadge.innerHTML = `🟢 Đã kết nối (${connectedCount} kênh)`;
    } else {
        netBadge.className = 'net-status connecting';
        netBadge.innerHTML = '🟡 Đang kết nối...';
    }
}

function initRealtimeInternetNetwork() {
    try {
        if ('BroadcastChannel' in window && !localChannel) {
            localChannel = new BroadcastChannel('spatial3d_v12_local_bus');
            localChannel.onmessage = (ev) => {
                const wrapper = ev.data;
                if (!wrapper || !wrapper.topic || !wrapper.data) return;
                if (wrapper.data.id === myClientId || wrapper.data.sender === myClientId) return;
                if (markMessageSeen(wrapper.data._mid)) return;
                handleNetworkMessage(wrapper.topic, wrapper.data);
            };
        }
    } catch (e) {}

    BROKER_SERVERS.forEach((brokerUrl, idx) => {
        try {
            const client = mqtt.connect(brokerUrl, {
                clientId: `${myClientId}_b${idx}_${Math.floor(Math.random() * 9000 + 1000)}`,
                clean: true,
                keepalive: 25,
                connectTimeout: 6000,
                reconnectPeriod: 3000
            });

            client.on('connect', () => {
                mqttClient = client;
                updateNetBadgeStatus();
                subscribeClientToCurrentRoom(client);
                if (inRoomView) {
                    broadcastMyState(true);
                    sendNetworkMessage('join_hello', { id: myClientId, name: playerName, room: currentRoomId });
                }
                setTimeout(checkAndClaimInitialHost, 1100);
            });

            client.on('close', () => { updateNetBadgeStatus(); });
            client.on('error', () => { updateNetBadgeStatus(); });

            client.on('message', (topic, payload) => {
                try {
                    const data = JSON.parse(payload.toString());
                    if (!data || data.id === myClientId || data.sender === myClientId) return;
                    if (markMessageSeen(data._mid)) return;
                    handleNetworkMessage(topic, data);
                } catch (e) {}
            });

            mqttClientsPool.push(client);
        } catch (e) {}
    });

    // Nhịp tim (Heartbeat) độc lập mỗi 2 giây để duy trì kết nối nhân vật ngay cả khi điện thoại/trình duyệt giảm FPS
    setInterval(() => {
        if (inRoomView) broadcastMyState(true);
    }, 2000);
}

function getTopicPrefix() {
    const safeRoom = sanitizeRoomString(currentRoomId) || 'phongchinh';
    return `spatial3d_v12/${safeRoom}/`;
}

const ROOM_TOPICS = ['presence', 'join_hello', 'leave', 'sync_req', 'chat', 'screen', 'host_control', 'webrtc_voice', 'voice_stream', 'yt_sync', 'kick'];

function subscribeClientToCurrentRoom(client) {
    if (!client || !client.connected) return;
    const prefix = getTopicPrefix();
    ROOM_TOPICS.forEach(s => { try { client.subscribe(prefix + s, { qos: 0 }); } catch (e) {} });
}

function unsubscribeAllCurrentRoomTopics() {
    if (!subscribedPrefix) return;
    const oldTopics = ROOM_TOPICS.map(s => subscribedPrefix + s);
    mqttClientsPool.forEach(c => {
        if (c && c.connected) {
            oldTopics.forEach(ot => { try { c.unsubscribe(ot); } catch (e) {} });
        }
    });
    subscribedPrefix = '';
}

function subscribeRoomTopics() {
    const newPrefix = getTopicPrefix();
    if (subscribedPrefix && subscribedPrefix !== newPrefix) {
        const oldTopics = ROOM_TOPICS.map(s => subscribedPrefix + s);
        mqttClientsPool.forEach(c => {
            if (c && c.connected) {
                oldTopics.forEach(ot => { try { c.unsubscribe(ot); } catch (e) {} });
            }
        });
        // Xoá toàn bộ người chơi, đóng WebRTC & giải phóng GPU của phòng cũ khi đổi mã phòng
        Object.keys(remotePlayers).forEach(pid => removeRemotePlayer(pid));
        Object.keys(peerConnections).forEach(pid => removeRemotePlayer(pid));
        updatePeerCountUI();
        rebuildSidebarParticipants();
    }
    subscribedPrefix = newPrefix;
    mqttClientsPool.forEach(c => subscribeClientToCurrentRoom(c));
}

function sendNetworkMessage(type, payload, retainFlag = false) {
    const prefix = getTopicPrefix();
    const topic = prefix + type;
    const enriched = Object.assign({}, payload, {
        _mid: `${myClientId}_${++msgSeqCounter}_${Date.now()}`,
        _sentAt: Date.now()
    });
    const jsonStr = JSON.stringify(enriched);

    // Gói dữ liệu băng thông lớn (voice_stream, screen_frame): chỉ gửi qua 1 broker đang kết nối để tránh khuếch đại 3×
    const singleBrokerOnly = (type === 'voice_stream' || (type === 'screen' && payload && payload.screenMode === 'screen_frame'));
    for (let i = 0; i < mqttClientsPool.length; i++) {
        const c = mqttClientsPool[i];
        if (c && c.connected) {
            try { c.publish(topic, jsonStr, { qos: 0, retain: !!retainFlag }); } catch (e) {}
            if (singleBrokerOnly) break;
        }
    }
    if (localChannel) {
        try { localChannel.postMessage({ topic, data: enriched }); } catch (e) {}
    }
}

function checkAndClaimInitialHost() {
    if (isSharedLinkSession) return;
    let hasHost = false;
    Object.values(remotePlayers).forEach(p => {
        if (p.role === 'host') hasHost = true;
    });
    if (!hasHost) {
        setPlayerRole('host', false);
    }
}

// ================= WEBRTC VOICE CHAT (STUN + TURN XUYÊN MẠNG) & KÊNH HYBRID VOICE RELAY =================
let activeHostMediaStream = null;
let hasActiveRemoteWebRTCVideo = false;
const earlyIceCandidates = {}; // Lưu tạm các ICE candidate đến sớm trước khi RTCPeerConnection khởi tạo xong
const remoteVoicePlayhead = {}; // Quản lý mốc thời gian phát mượt cho luồng âm thanh dự phòng qua MQTT

// Cấu hình kết hợp cả STUN quốc tế & TURN Relay đa cổng (UDP 80, TCP 80, UDP 443, TLS 443) để xuyên qua mọi tầng NAT/Firewall khi khác Wi-Fi hoặc dùng 4G/5G
const RTC_ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    {
        urls: [
            'turn:openrelay.metered.ca:80',
            'turn:openrelay.metered.ca:443',
            'turn:openrelay.metered.ca:443?transport=tcp',
            'turns:openrelay.metered.ca:443?transport=tcp'
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject'
    }
];

async function renegotiatePeerConnection(peerId, pc, iceRestart = false) {
    if (!pc || pc.signalingState === 'closed') return;
    if (pc._isNegotiating) {
        pc._pendingRenegotiation = true;
        return;
    }
    pc._isNegotiating = true;
    try {
        const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
            iceRestart: !!iceRestart
        });
        if (pc.signalingState !== 'stable') {
            pc._isNegotiating = false;
            return;
        }
        await pc.setLocalDescription(offer);
        sendNetworkMessage('webrtc_voice', {
            sender: myClientId,
            target: peerId,
            type: 'offer',
            sdp: pc.localDescription
        });
    } catch (err) {}
    pc._isNegotiating = false;
    if (pc._pendingRenegotiation) {
        pc._pendingRenegotiation = false;
        renegotiatePeerConnection(peerId, pc, false);
    }
}

function attachHostMediaToPeer(peerId, pc, stream) {
    if (!pc || pc.signalingState === 'closed') return;
    if (!pc._mediaSenders) pc._mediaSenders = [];
    pc._mediaSenders.forEach(sender => {
        try { pc.removeTrack(sender); } catch (e) {}
    });
    pc._mediaSenders = [];
    if (stream) {
        stream.getTracks().forEach(track => {
            try {
                const sender = pc.addTrack(track, stream);
                pc._mediaSenders.push(sender);
            } catch (e) {}
        });
    }
}

function publishWebRTCMediaStream(stream) {
    activeHostMediaStream = stream;
    Object.keys(remotePlayers).forEach(peerId => {
        let pc = peerConnections[peerId];
        if (!pc) {
            initWebRTCPeerConnection(peerId, true);
        } else {
            attachHostMediaToPeer(peerId, pc, stream);
            renegotiatePeerConnection(peerId, pc);
        }
    });
}

function unpublishWebRTCMediaStream() {
    if (!activeHostMediaStream) return;
    activeHostMediaStream = null;
    Object.entries(peerConnections).forEach(([peerId, pc]) => {
        attachHostMediaToPeer(peerId, pc, null);
        renegotiatePeerConnection(peerId, pc);
    });
}

function bindRemoteAudioTrackToOutput(peerId, track, streamObj) {
    const remoteStream = new MediaStream([track]);
    const elemId = 'audio_stream_' + peerId + '_' + (track.id || 'main').replace(/[^a-zA-Z0-9_-]/g, '');

    // Phát trực tiếp qua 1 đường duy nhất (<audio> tách theo track.id) để tránh lặp x2 âm thanh và không đè audio chia sẻ màn hình lên micro
    let audioEl = document.getElementById(elemId);
    if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.id = elemId;
        audioEl.autoplay = true;
        audioEl.playsInline = true;
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);
    }
    audioEl.srcObject = remoteStream;
    audioEl.volume = 1.0;
    audioEl.muted = isAudioMuted;

    const tryPlayAudio = () => {
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const p = audioEl.play();
        if (p !== undefined) {
            p.catch(() => {
                const unlockOnce = () => {
                    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
                    audioEl.play().catch(() => {});
                    document.removeEventListener('click', unlockOnce);
                    document.removeEventListener('touchstart', unlockOnce);
                    document.removeEventListener('keydown', unlockOnce);
                };
                document.addEventListener('click', unlockOnce, { once: true });
                document.addEventListener('touchstart', unlockOnce, { once: true });
                document.addEventListener('keydown', unlockOnce, { once: true });
            });
        }
    };
    tryPlayAudio();

    track.onunmute = () => {
        audioEl.srcObject = new MediaStream([track]);
        tryPlayAudio();
    };
    track.onended = () => {
        try { audioEl.pause(); audioEl.srcObject = null; } catch (e) {}
        audioEl.remove();
    };
}

async function initWebRTCPeerConnection(peerId, isInitiator) {
    if (peerConnections[peerId]) return peerConnections[peerId];

    const pc = new RTCPeerConnection({
        iceServers: RTC_ICE_SERVERS,
        iceCandidatePoolSize: 4
    });
    pc.candidateQueue = earlyIceCandidates[peerId] ? earlyIceCandidates[peerId].slice() : [];
    delete earlyIceCandidates[peerId];
    pc._mediaSenders = [];
    peerConnections[peerId] = pc;

    // Khởi tạo Transceiver Audio chuyên biệt và lưu tham chiếu _audioTransceiver để không bao giờ gắn nhầm sang kênh Video
    const audioTransceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
    pc._audioTransceiver = audioTransceiver;
    if (localMicStream && localMicStream.getAudioTracks().length > 0) {
        try {
            audioTransceiver.sender.replaceTrack(localMicStream.getAudioTracks()[0]);
        } catch (e) {}
    }

    if (playerRole === 'host' && activeHostMediaStream) {
        attachHostMediaToPeer(peerId, pc, activeHostMediaStream);
    } else {
        pc._videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
    }

    pc.onicecandidate = (e) => {
        if (e.candidate) {
            sendNetworkMessage('webrtc_voice', {
                sender: myClientId,
                target: peerId,
                type: 'candidate',
                candidate: e.candidate
            });
        }
    };

    // Tự động khôi phục kết nối ICE nếu rớt mạng hoặc đổi Wi-Fi
    pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') {
            try { pc.restartIce(); } catch (e) {}
            if (myClientId > peerId) {
                renegotiatePeerConnection(peerId, pc, true);
            }
        }
    };

    pc.ontrack = (e) => {
        const remoteStream = (e.streams && e.streams[0]) ? e.streams[0] : new MediaStream([e.track]);

        if (e.track.kind === 'video') {
            const remoteVid = document.getElementById('webrtc-remote-video');
            if (remoteVid) {
                remoteVid.srcObject = remoteStream;
                remoteVid.muted = true;
                remoteVid.play().catch(() => {});
                hasActiveRemoteWebRTCVideo = true;
                activeRemoteVideoPeerId = peerId;
                if (currentScreenMode !== 'device_video' && currentScreenMode !== 'screen_share') {
                    stopYouTubePlayback();
                    stopGoogleDrivePlayback();
                    currentScreenMode = 'screen_share';
                    syncTvScreenVisibility();
                    renderDockButtons();
                }
            }
            const clearRemoteVideo = () => {
                if (activeRemoteVideoPeerId === peerId) {
                    activeRemoteVideoPeerId = null;
                    hasActiveRemoteWebRTCVideo = false;
                    if (remoteVid) { try { remoteVid.pause(); remoteVid.srcObject = null; } catch (err) {} }
                    syncTvScreenVisibility();
                }
            };
            e.track.onended = clearRemoteVideo;
            remoteStream.onremovetrack = (ev) => {
                if (ev.track.kind === 'video') clearRemoteVideo();
            };
            return;
        }

        if (e.track.kind === 'audio') {
            bindRemoteAudioTrackToOutput(peerId, e.track, remoteStream);
        }
    };

    if (isInitiator) {
        await renegotiatePeerConnection(peerId, pc);
    }

    return pc;
}

async function flushCandidateQueue(pc) {
    if (!pc || !pc.candidateQueue || pc.candidateQueue.length === 0) return;
    const queue = pc.candidateQueue.slice();
    pc.candidateQueue = [];
    for (let c of queue) {
        try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) {}
    }
}

async function handleWebRTCSignaling(data) {
    if (data.target !== myClientId) return;
    const senderId = data.sender;

    if (data.type === 'offer') {
        let pc = peerConnections[senderId];
        if (!pc) pc = await initWebRTCPeerConnection(senderId, false);
        try {
            // Xử lý xung đột Offer ("Glare" khi 2 máy cùng gửi Offer một lúc) theo cơ chế Polite Peer
            const isPolite = (myClientId < senderId);
            if (pc.signalingState !== 'stable') {
                if (!isPolite) return;
                try { await pc.setLocalDescription({ type: 'rollback' }); } catch (e) {}
            }
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

            // Đảm bảo nếu máy mình cũng đang bật Mic thì gắn luôn track trả lời
            if (localMicStream && localMicStream.getAudioTracks().length > 0 && pc._audioTransceiver) {
                try {
                    await pc._audioTransceiver.sender.replaceTrack(localMicStream.getAudioTracks()[0]);
                } catch (e) {}
            }

            await flushCandidateQueue(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendNetworkMessage('webrtc_voice', {
                sender: myClientId,
                target: senderId,
                type: 'answer',
                sdp: pc.localDescription
            });
        } catch (e) {}
    } else if (data.type === 'answer') {
        const pc = peerConnections[senderId];
        if (pc && pc.signalingState === 'have-local-offer') {
            try {
                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
                await flushCandidateQueue(pc);
            } catch (e) {}
        }
    } else if (data.type === 'candidate') {
        const pc = peerConnections[senderId];
        if (!pc) {
            if (!earlyIceCandidates[senderId]) earlyIceCandidates[senderId] = [];
            earlyIceCandidates[senderId].push(data.candidate);
        } else if (!pc.remoteDescription || !pc.remoteDescription.type) {
            if (!pc.candidateQueue) pc.candidateQueue = [];
            pc.candidateQueue.push(data.candidate);
        } else {
            try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (e) {}
        }
    }
}

// Kênh phát âm thanh dự phòng qua MQTT WebSocket: Đảm bảo khi 2 máy khác Wi-Fi / 4G bị chặn cổng UDP/TURN thì vẫn nghe thấy nhau 100%!
function isPeerWebRTCConnected(peerId) {
    const pc = peerConnections[peerId];
    if (!pc) return false;
    const st = pc.iceConnectionState;
    if (st !== 'connected' && st !== 'completed') return false;
    const audioEls = document.querySelectorAll(`audio[id^="audio_stream_${peerId}"]`);
    for (let i = 0; i < audioEls.length; i++) {
        const aEl = audioEls[i];
        if (!aEl.paused && aEl.srcObject) {
            const tracks = aEl.srcObject.getAudioTracks();
            if (tracks.length > 0 && tracks[0].readyState === 'live' && !tracks[0].muted) return true;
        }
    }
    return false;
}

function handleIncomingVoiceStreamPacket(data) {
    if (!data || data.sender === myClientId || isAudioMuted) return;
    // Nếu kênh WebRTC trực tiếp từ người này đã thông suốt và đang phát tiếng thì ưu tiên WebRTC, tránh phát lặp
    if (isPeerWebRTCConnected(data.sender)) return;
    if (!data.pcm || !data.sr) return;

    try {
        if (!audioCtx) initAudio();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const binStr = atob(data.pcm);
        const len = binStr.length;
        if (len === 0) return;

        const audioBuf = audioCtx.createBuffer(1, len, data.sr);
        const ch = audioBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            const byteVal = binStr.charCodeAt(i);
            ch[i] = ((byteVal - 128) / 128.0);
        }

        const src = audioCtx.createBufferSource();
        src.buffer = audioBuf;
        src.connect(voiceGain || meetingGain);

        const now = audioCtx.currentTime;
        let startAt = remoteVoicePlayhead[data.sender] || now;
        if (startAt < now || startAt > now + 0.6) {
            startAt = now + 0.04;
        }
        src.start(startAt);
        remoteVoicePlayhead[data.sender] = startAt + audioBuf.duration;
    } catch (e) {}
}

function removeRemotePlayer(peerId) {
    const rp = remotePlayers[peerId];
    if (rp) {
        if (rp.rig) {
            if (rp.rig.chatTimer) { clearTimeout(rp.rig.chatTimer); rp.rig.chatTimer = null; }
            if (rp.rig.root) {
                scene.remove(rp.rig.root);
                disposeObject3D(rp.rig.root);
            }
        }
        delete remotePlayers[peerId];
    }
    if (peerConnections[peerId]) {
        try { peerConnections[peerId].close(); } catch (e) {}
        delete peerConnections[peerId];
    }
    document.querySelectorAll(`audio[id^="audio_stream_${peerId}"]`).forEach(el => {
        try { el.pause(); el.srcObject = null; } catch (e) {}
        el.remove();
    });
    if (typeof earlyIceCandidates !== 'undefined') delete earlyIceCandidates[peerId];
    if (typeof remoteVoicePlayhead !== 'undefined') delete remoteVoicePlayhead[peerId];
    if (typeof activeRemoteVideoPeerId !== 'undefined' && activeRemoteVideoPeerId === peerId) {
        activeRemoteVideoPeerId = null;
        hasActiveRemoteWebRTCVideo = false;
        const remVid = document.getElementById('webrtc-remote-video');
        if (remVid) { try { remVid.pause(); remVid.srcObject = null; } catch (e) {} }
    }
}

function isAuthorizedHostSender(senderId, strict = false) {
    if (!senderId || typeof senderId !== 'string') return false;
    const sender = remotePlayers[senderId];
    if (sender) return sender.role === 'host';
    if (strict) return false;
    // Cho phép sync ban đầu cho người mới vào trước khi gói presence của Host tới (nếu chưa ghi nhận Host nào khác)
    if (playerRole === 'host') return false;
    const anyKnownHost = Object.values(remotePlayers).some(p => p.role === 'host');
    return !anyKnownHost;
}

function handleNetworkMessage(topic, data) {
    if (!inRoomView) return;
    const prefix = getTopicPrefix();

    if (topic === prefix + 'join_hello') {
        // Có thiết bị mới vừa bước vào cùng mã phòng -> lập tức gửi vị trí của mình và trạng thái màn hình/nhạc để đồng bộ tức thì!
        broadcastMyState(true);
        if (playerRole === 'host') {
            sendFullScreenState(false);
            if (currentScreenMode === 'youtube' && ytShared) ytBroadcast('SYNC_REPLY');
        }
        return;
    } else if (topic === prefix + 'leave') {
        if (data.id && remotePlayers[data.id]) {
            const wasHost = remotePlayers[data.id].role === 'host';
            const leftName = remotePlayers[data.id].name || 'Thành viên';
            removeRemotePlayer(data.id);
            updatePeerCountUI();
            rebuildSidebarParticipants();
            showToast(`🚪 ${leftName} đã rời phòng`);
            if (wasHost) handleHostSuccessionCheck();
        }
        return;
    } else if (topic === prefix + 'sync_req') {
        // Thiết bị trong phòng yêu cầu đồng bộ mốc thời gian phát nhạc YouTube chính xác
        if (playerRole === 'host' || (currentScreenMode === 'youtube' && ytShared)) {
            ytRefreshModelFromPlayer();
            if (currentScreenMode === 'youtube' && ytShared) {
                sendNetworkMessage('yt_sync', {
                    id: myClientId,
                    action: 'SYNC_REPLY',
                    videoId: ytShared.videoId,
                    playing: ytShared.playing,
                    pos: ytSharedTime(),
                    sentAt: Date.now(),
                    hostName: playerName
                });
            }
            if (playerRole === 'host') sendFullScreenState(false);
        }
        return;
    } else if (topic === prefix + 'presence') {
        let rp = remotePlayers[data.id];
        if (!rp) {
            const rig = createArticulatedHumanoid({
                avatarType: data.avatarType || 'cat',
                shirtColor: data.color || 0x059669,
                pantsColor: 0x1e293b,
                isPlayer: false,
                labelName: data.name,
                labelRole: data.role
            });
            scene.add(rig.root);
            rp = {
                id: data.id,
                name: data.name,
                role: data.role,
                joinedAt: data.joinedAt || Date.now(),
                rig: rig,
                targetPos: new THREE.Vector3(data.x, data.y, data.z),
                rotY: data.rotY,
                mode: data.mode,
                isSpeaking: false,
                lastSeen: Date.now()
            };
            remotePlayers[data.id] = rp;
            updatePeerCountUI();
            rebuildSidebarParticipants();
            showToast(`👋 ${data.name} đã kết nối vào phòng!`);
            // Phản hồi ngay vị trí của mình để thiết bị kia nhìn thấy mình tức thì
            setTimeout(() => broadcastMyState(true), 80);
            setTimeout(() => broadcastMyState(true), 600);
            if (playerRole === 'host') {
                setTimeout(() => sendFullScreenState(false), 250);
                setTimeout(() => sendFullScreenState(true), 1400);
            }

            // Bắt tay âm thanh & luồng Video WebRTC ngay khi phát hiện thiết bị mới
            if (myClientId > data.id || isMicOn || (playerRole === 'host' && activeHostMediaStream)) {
                initWebRTCPeerConnection(data.id, true);
            }
        }

        rp.targetPos.set(data.x, data.y, data.z);
        rp.rotY = data.rotY;
        rp.mode = data.mode;
        rp.name = data.name;
        rp.role = data.role;
        rp.joinedAt = data.joinedAt || rp.joinedAt;
        rp.isSpeaking = !!data.isSpeaking;
        rp.lastSeen = Date.now();

        const incomingType = normalizeAvatarType(data.avatarType);
        if (rp.rig.avatarType !== incomingType) {
            if (rp.rig.chatTimer) { clearTimeout(rp.rig.chatTimer); rp.rig.chatTimer = null; }
            scene.remove(rp.rig.root);
            disposeObject3D(rp.rig.root);
            rp.rig = createArticulatedHumanoid({
                avatarType: incomingType,
                shirtColor: data.color || 0x059669,
                pantsColor: 0x1e293b,
                isPlayer: false,
                labelName: data.name,
                labelRole: data.role
            });
            scene.add(rp.rig.root);
        }

        if (typeof data.color === 'number') {
            setRigShirtColor(rp.rig, data.color);
        }
        setRigOutfitMode(rp.rig, rp.mode);

        // Đảm bảo chỉ 1 Host duy nhất: người vào sớm nhất giữ quyền (tie-breaker bằng ID)
        if (rp.role === 'host' && playerRole === 'host') {
            if (myJoinedAt > rp.joinedAt || (myJoinedAt === rp.joinedAt && myClientId > rp.id)) {
                setPlayerRole('guest', false);
            }
        }

        if (rp.rig.nameTag && (rp.rig.nameTag.lastRole !== data.role || rp.rig.nameTag.lastName !== data.name)) {
            const oldTag = rp.rig.nameTag;
            if (oldTag.sprite) {
                if (oldTag.sprite.parent) oldTag.sprite.parent.remove(oldTag.sprite);
                if (oldTag.tex) try { oldTag.tex.dispose(); } catch (e) {}
                if (oldTag.sprite.material) try { oldTag.sprite.material.dispose(); } catch (e) {}
            }
            const newTag = createNameTagSprite(data.name, data.role);
            newTag.sprite.position.set(0, 0.96, 0);
            rp.rig.torso.add(newTag.sprite);
            rp.rig.nameTag = newTag;
            rp.rig.nameTag.lastRole = data.role;
            rp.rig.nameTag.lastName = data.name;
            rebuildSidebarParticipants();
        }

        rp.action = data.action || 'IDLE';
        rp.dance = data.dance || 'none';
        rp.isRunning = !!data.isRunning;
        rp.handRaised = !!data.handRaised;

    } else if (topic === prefix + 'webrtc_voice') {
        handleWebRTCSignaling(data);

    } else if (topic === prefix + 'voice_stream') {
        handleIncomingVoiceStreamPacket(data);

    } else if (topic === prefix + 'chat') {
        if (typeof data.text !== 'string' || !data.text.trim()) return;
        const cleanChatText = data.text.slice(0, 300);
        const cleanChatName = typeof data.name === 'string' ? data.name.slice(0, 40) : 'Thành viên';
        appendChatHistory(cleanChatName, cleanChatText, false);
        if (remotePlayers[data.id]) {
            showChatBubble(remotePlayers[data.id].rig, cleanChatText);
        }

    } else if (topic === prefix + 'host_control') {
        const ctrlSenderId = data.id || data.senderId;
        if (!isAuthorizedHostSender(ctrlSenderId, true)) return;
        if (data.type === 'TRANSFER' && data.targetId === myClientId) {
            setPlayerRole('host', true);
            showToast(`👑 Bạn đã được chỉ định làm Chủ Phòng mới!`);
        } else if (data.type === 'TRANSFER' && data.senderId === myClientId) {
            setPlayerRole('guest', false);
        }

    } else if (topic === prefix + 'kick') {
        const kickSenderId = data.id || data.senderId;
        if (!isAuthorizedHostSender(kickSenderId, true)) return;
        // Xử lý bị kick khỏi phòng
        if (data.targetId === myClientId) {
            showToast('⚠️ Bạn đã bị Chủ phòng mời ra khỏi phòng họp!');
            returnToGateway();
            window.location.hash = '';
        } else {
            if (remotePlayers[data.targetId]) {
                const kickedName = remotePlayers[data.targetId].name || data.targetName || 'Thành viên';
                removeRemotePlayer(data.targetId);
                updatePeerCountUI();
                rebuildSidebarParticipants();
                showToast(`🚫 ${kickedName} đã bị kick khỏi phòng`);
            }
        }

    } else if (topic === prefix + 'yt_sync') {
        if (!isAuthorizedHostSender(data.id, false)) return;
        // Nhận trạng thái video từ Chủ phòng (Phát / Dừng / Tua / nhịp đồng bộ 3 giây)
        const wasPlaying = ytShared ? ytShared.playing : null;
        ytReceiveState(data);
        if (data.action === 'PAUSE') showToast('⏸️ Chủ phòng đã tạm dừng video');
        else if (data.action === 'PLAY' && wasPlaying === false) showToast('▶️ Chủ phòng tiếp tục phát video');
        else if (data.action === 'SEEK') showToast('⏩ Chủ phòng vừa tua video');

    } else if (topic === prefix + 'screen') {
        if (!isAuthorizedHostSender(data.id, false)) return;
        if (data.screenMode === 'room_type' && data.roomType) {
            const rChanged = (currentRoomType !== data.roomType);
            if (rChanged) {
                selectMeetingRoomType(data.roomType, true);
                if (!data.silent) {
                    const rMeta = ROOM_TYPE_META[normalizeRoomType(data.roomType)];
                    showToast(`👑 Chủ phòng ${data.hostName} đã chuyển sang ${rMeta ? rMeta.hudTitle : data.roomType}`);
                }
            }
        } else if (data.screenMode === 'none') {
            resetAllRoomMedia();
            if (!data.silent) showToast(`👑 ${data.hostName} đã tắt trình chiếu (Màn hình trống)`);
        } else if (data.screenMode === 'gdrive' && data.driveId) {
            mediaLoadGeneration++;
            applyGoogleDriveViewOnScreen(data.driveId, data.docType || 'file');
            if (!data.silent) showToast(`👑 ${data.hostName} đang chiếu nội dung từ Google Drive`);
        } else if (data.screenMode === 'device_image' && data.image) {
            const myGen = ++mediaLoadGeneration;
            stopScreenSharing(); stopLocalDeviceVideo(); stopYouTubePlayback(); stopGoogleDrivePlayback();
            currentScreenMode = 'image';
            syncTvScreenVisibility();
            const img = new Image();
            img.onload = () => {
                if (myGen !== mediaLoadGeneration || currentScreenMode !== 'image') return;
                meetingScreenCtx.drawImage(img, 0, 0, meetingScreenCanvas.width, meetingScreenCanvas.height);
                meetingScreenTexture.needsUpdate = true;
                screenDisplayMesh.visible = true;
                screenDisplayMesh.material.map = meetingScreenTexture;
                screenDisplayMesh.material.needsUpdate = true;
                renderDockButtons();
            };
            img.src = data.image;
            if (!data.silent) showToast(`👑 ${data.hostName} vừa chiếu ảnh từ thiết bị`);
        } else if (data.screenMode === 'slide') {
            mediaLoadGeneration++;
            const modeChanged = (currentScreenMode !== 'slide');
            stopYouTubePlayback(); stopGoogleDrivePlayback(); stopScreenSharing(); stopLocalDeviceVideo();
            currentScreenMode = 'slide';
            slideIndex = data.slideIndex || 0; stickyNotes = data.stickyNotes || stickyNotes;
            renderMeetingSlide(); syncTvScreenVisibility();
            screenDisplayMesh.visible = true; screenDisplayMesh.material.map = meetingScreenTexture; screenDisplayMesh.material.needsUpdate = true;
            if (modeChanged) renderDockButtons();
            if (!data.silent) showToast(`👑 ${data.hostName} vừa chuyển Slide`);
        } else if (data.screenMode === 'youtube' && data.videoId) {
            mediaLoadGeneration++;
            ytReceiveState(data);
            if (!data.silent) showToast(`👑 ${data.hostName} đang phát YouTube lên TV`);
        } else if (data.screenMode === 'pdf_slide') {
            const myGen = ++mediaLoadGeneration;
            stopYouTubePlayback(); stopGoogleDrivePlayback(); stopScreenSharing(); stopLocalDeviceVideo();
            currentScreenMode = 'pdf';
            currentPdfPage = data.page; totalPdfPages = data.total;
            syncTvScreenVisibility();
            const img = new Image();
            img.onload = () => {
                if (myGen !== mediaLoadGeneration || currentScreenMode !== 'pdf') return;
                meetingScreenCtx.drawImage(img, 0, 0, meetingScreenCanvas.width, meetingScreenCanvas.height);
                meetingScreenTexture.needsUpdate = true; screenDisplayMesh.visible = true;
                screenDisplayMesh.material.map = meetingScreenTexture;
                screenDisplayMesh.material.needsUpdate = true;
                renderDockButtons();
            };
            img.src = data.slideImage;
            if (!data.silent) showToast(`👑 ${data.hostName} chuyển sang trang ${data.page}/${data.total}`);
        } else if (data.screenMode === 'webrtc_stream') {
            mediaLoadGeneration++;
            stopYouTubePlayback();
            stopGoogleDrivePlayback();
            currentScreenMode = data.sourceType === 'device_video' ? 'device_video' : 'screen_share';
            syncTvScreenVisibility();
            if (screenDisplayMesh) screenDisplayMesh.visible = true;
            renderDockButtons();
            if (!data.silent) showToast(`👑 ${data.hostName} đang phát trực tiếp luồng Video WebRTC`);
        } else if (data.screenMode === 'screen_frame') {
            if (hasActiveRemoteWebRTCVideo) return;
            const myGen = ++mediaLoadGeneration;
            if (currentScreenMode !== 'screen_share' && currentScreenMode !== 'device_video') {
                stopYouTubePlayback(); stopGoogleDrivePlayback();
                currentScreenMode = 'screen_share';
                syncTvScreenVisibility();
                renderDockButtons();
            }
            const img = new Image();
            img.onload = () => {
                if (myGen !== mediaLoadGeneration || hasActiveRemoteWebRTCVideo) return;
                meetingScreenCtx.drawImage(img, 0, 0, meetingScreenCanvas.width, meetingScreenCanvas.height);
                meetingScreenTexture.needsUpdate = true; screenDisplayMesh.visible = true;
                screenDisplayMesh.material.map = meetingScreenTexture;
                screenDisplayMesh.material.needsUpdate = true;
            };
            img.src = data.frame;
        } else if (data.screenMode === 'resize_table') {
            const clampedPCount = Math.max(4, Math.min(18, parseInt(data.pCount, 10) || 4));
            const tableChanged = (participantCount !== clampedPCount);
            participantCount = clampedPCount;
            if (tableChanged) { rebuildDynamicMeeting(); renderDockButtons(); }
            if (!data.silent) showToast(`👑 ${data.hostName} vừa chỉnh bàn họp thành ${participantCount} ghế`);
        }
    }
}

function handleHostSuccessionCheck() {
    let currentHostFound = (playerRole === 'host');
    Object.values(remotePlayers).forEach(p => {
        if (p.role === 'host') currentHostFound = true;
    });

    if (!currentHostFound) {
        let earliestTime = myJoinedAt;
        let candidateId = myClientId;

        Object.values(remotePlayers).forEach(p => {
            if (p.joinedAt < earliestTime || (p.joinedAt === earliestTime && p.id < candidateId)) {
                earliestTime = p.joinedAt;
                candidateId = p.id;
            }
        });

        if (candidateId === myClientId) {
            setPlayerRole('host', true);
            showToast('👑 Chủ phòng đã rời đi. Bạn được tự động chỉ định làm Chủ Phòng mới!');
        }
    }
}

function transferHostTo(peerId, peerName) {
    if (playerRole !== 'host') return;
    sendNetworkMessage('host_control', {
        id: myClientId,
        type: 'TRANSFER',
        senderId: myClientId,
        targetId: peerId
    });
    setPlayerRole('guest', false);
    showToast(`👑 Đã chuyển quyền Chủ Phòng cho ${peerName}`);
}

function broadcastMyState(force = false) {
    const now = Date.now();
    const movedDist = lastBroadcastPos.distanceTo(charState.pos);
    const rotated = Math.abs(lastBroadcastRot - charState.rotY) > 0.05;

    if (!force && movedDist < 0.05 && !rotated && (now - lastBroadcastTime < 1500)) return;
    if (!force && (now - lastBroadcastTime < 140)) return;

    lastBroadcastTime = now;
    lastBroadcastPos.copy(charState.pos);
    lastBroadcastRot = charState.rotY;

    sendNetworkMessage('presence', {
        id: myClientId,
        name: playerName,
        role: playerRole,
        avatarType: playerAvatarType,
        color: playerShirtColor,
        mode: currentMode,
        joinedAt: myJoinedAt,
        isSpeaking: isMicOn && (micVolume > 15),
        x: Number(charState.pos.x.toFixed(2)),
        y: Number(charState.pos.y.toFixed(2)),
        z: Number(charState.pos.z.toFixed(2)),
        rotY: Number(charState.rotY.toFixed(2)),
        action: charState.action,
        dance: charState.dance,
        isRunning: !!charState.isRunning,
        handRaised: !!isHandRaised,
        roomType: currentRoomType
    });
}

function broadcastScreenSync(payload) {
    if (playerRole !== 'host') return;
    sendNetworkMessage('screen', Object.assign({
        id: myClientId,
        hostName: playerName
    }, payload));
}


// ================= TÍCH HỢP MICRO THẬT & ĐÀM THOẠI XUYÊN MẠNG (WEBRTC TURN + MQTT VOICE RELAY) =================
let micProcessorNode = null;
let micSilentSink = null;

function stopMicRelayProcessor() {
    if (micProcessorNode) {
        try { micProcessorNode.disconnect(); } catch (e) {}
        micProcessorNode.onaudioprocess = null;
        micProcessorNode = null;
    }
    if (micSilentSink) {
        try { micSilentSink.disconnect(); } catch (e) {}
        micSilentSink = null;
    }
}

function startMicRelayProcessor(sourceNode) {
    stopMicRelayProcessor();
    if (!audioCtx || !sourceNode) return;
    try {
        const targetSr = 8000;
        const inSr = audioCtx.sampleRate || 48000;
        const step = Math.max(1, Math.round(inSr / targetSr));
        const actualSr = Math.round(inSr / step);

        micProcessorNode = audioCtx.createScriptProcessor(4096, 1, 1);
        micSilentSink = audioCtx.createGain();
        micSilentSink.gain.value = 0;

        sourceNode.connect(micProcessorNode);
        micProcessorNode.connect(micSilentSink);
        micSilentSink.connect(audioCtx.destination);

        micProcessorNode.onaudioprocess = (ev) => {
            if (!isMicOn) return;
            const peerIds = Object.keys(remotePlayers);
            if (peerIds.length === 0) return;

            // Kiểm tra xem có ít nhất 1 máy trong phòng chưa thông kênh WebRTC trực tiếp (do khác Wi-Fi / 4G NAT) không
            const needRelay = peerIds.some(pid => !isPeerWebRTCConnected(pid));
            if (!needRelay) return;

            const input = ev.inputBuffer.getChannelData(0);
            let sumSq = 0;
            for (let i = 0; i < input.length; i += 4) {
                sumSq += input[i] * input[i];
            }
            const rms = Math.sqrt(sumSq / (input.length / 4));
            // Chỉ gửi gói âm thanh khi thực sự có tiếng nói (Voice Activity Detection) để tiết kiệm băng thông
            if (rms < 0.008) return;

            let chars = '';
            for (let i = 0; i < input.length; i += step) {
                const clamped = Math.max(-1, Math.min(1, input[i] * 1.45));
                const byteVal = Math.max(0, Math.min(255, Math.round((clamped + 1.0) * 127.5)));
                chars += String.fromCharCode(byteVal);
            }
            sendNetworkMessage('voice_stream', {
                sender: myClientId,
                sr: actualSr,
                pcm: btoa(chars)
            });
        };
    } catch (e) {}
}

let micSourceNode = null;
let isMicToggling = false;

function stopHardwareMicrophoneSilently() {
    stopMicRelayProcessor();
    if (micSourceNode) {
        try { micSourceNode.disconnect(); } catch (e) {}
        micSourceNode = null;
    }
    if (localMicStream) {
        localMicStream.getAudioTracks().forEach(track => { try { track.stop(); } catch (e) {} });
        localMicStream = null;
    }
    Object.values(peerConnections).forEach(pc => {
        if (pc._audioTransceiver && pc._audioTransceiver.sender) {
            pc._audioTransceiver.sender.replaceTrack(null).catch(() => {});
        }
    });
    micAnalyser = null;
    micVolume = 0;
    isMicOn = false;
}

async function toggleHardwareMicrophone() {
    if (isMicToggling) return;
    isMicToggling = true;
    try {
        if (!isMicOn) {
            try {
                localMicStream = await navigator.mediaDevices.getUserMedia({ 
                    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, 
                    video: false 
                });
                if (!audioCtx) initAudio();
                if (audioCtx.state === 'suspended') await audioCtx.resume();

                micSourceNode = audioCtx.createMediaStreamSource(localMicStream);
                micAnalyser = audioCtx.createAnalyser();
                micAnalyser.fftSize = 64;
                micSourceNode.connect(micAnalyser);
                isMicOn = true;

                // Kích hoạt bộ phát dự phòng qua MQTT cho các máy khác mạng Wi-Fi / 4G bị chặn UDP
                startMicRelayProcessor(micSourceNode);

                // Đưa luồng micro vào tất cả kết nối WebRTC với mọi máy trong phòng (bọc try/catch từng peer)
                const audioTrack = localMicStream.getAudioTracks()[0];
                const allPeerIds = new Set([...Object.keys(remotePlayers), ...Object.keys(peerConnections)]);

                for (const peerId of allPeerIds) {
                    try {
                        let pc = peerConnections[peerId];
                        if (!pc) {
                            await initWebRTCPeerConnection(peerId, true);
                        } else {
                            let audioSender = (pc._audioTransceiver && pc._audioTransceiver.sender) ? pc._audioTransceiver.sender : null;
                            if (audioSender) {
                                await audioSender.replaceTrack(audioTrack);
                            } else {
                                const tr = pc.addTransceiver(audioTrack, { direction: 'sendrecv', streams: [localMicStream] });
                                pc._audioTransceiver = tr;
                            }
                            await renegotiatePeerConnection(peerId, pc);
                        }
                    } catch (peerErr) {}
                }

                showToast('🎤 Đã bật Micro! Đã kích hoạt đàm thoại xuyên mạng (WebRTC TURN + Hybrid Relay)');
            } catch (e) {
                stopHardwareMicrophoneSilently();
                showToast('⚠️ Vui lòng cấp quyền Micro trên trình duyệt!');
            }
        } else {
            stopHardwareMicrophoneSilently();
            showToast('🔇 Đã tắt Micro');
        }
    } finally {
        isMicToggling = false;
    }
    renderDockButtons();
    rebuildSidebarParticipants();
    broadcastMyState(true);
}


