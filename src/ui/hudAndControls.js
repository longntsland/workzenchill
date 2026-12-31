// =========================================================================
// Gateway, HUD, Chat, Sidebar, Virtual Joystick, Inputs & Docks
// Module: src/ui/hudAndControls.js
// =========================================================================

function checkInviteLinkSession() {
    const roomInput = document.getElementById('room-name-input');
    if (roomInput) roomInput.value = currentRoomId;

    if (isSharedLinkSession) {
        document.getElementById('gateway-desc').innerHTML = `🎉 Bạn đang tham gia phòng: <strong style="color:#38bdf8">${currentRoomId}</strong>.<br>Vui lòng đặt tên hiển thị trước khi vào:`;
        document.getElementById('invited-join-box').style.display = 'block';
        document.getElementById('normal-gateway-cards').style.display = 'none';
        if (roomInput) roomInput.setAttribute('readonly', 'true');
    }
}

function confirmJoinInvitedMeeting() {
    const nameVal = document.getElementById('player-name-input').value.trim();
    if (!nameVal) {
        showToast('⚠️ Vui lòng nhập tên hiển thị của bạn!');
        document.getElementById('player-name-input').focus();
        return;
    }
    playerName = nameVal;
    playerRole = 'guest';
    startAppWithMode('meeting');
}

function selectAvatarColor(el) {
    document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
    el.classList.add('selected'); playerShirtColor = parseInt(el.getAttribute('data-color'));
    if (playerRig) setRigShirtColor(playerRig, playerShirtColor);
}

function selectAvatarType(el) {
    document.querySelectorAll('.mascot-pill').forEach(p => p.classList.remove('selected'));
    el.classList.add('selected');
    playerAvatarType = normalizeAvatarType(el.getAttribute('data-avatar'));
    if (scene && playerRig) {
        if (playerRig.chatTimer) { clearTimeout(playerRig.chatTimer); playerRig.chatTimer = null; }
        scene.remove(playerRig.root);
        disposeObject3D(playerRig.root);
        playerRig = createArticulatedHumanoid({
            avatarType: playerAvatarType,
            shirtColor: playerShirtColor, pantsColor: 0x1e293b,
            isPlayer: true, labelName: playerName, labelRole: playerRole
        });
        playerRig.root.position.copy(charState.pos);
        scene.add(playerRig.root);
        updatePlayerNameTag();
        broadcastMyState(true);
    }
}

function setPlayerRole(newRole, notify = true) {
    playerRole = newRole;
    updateRoleHUD();
    updatePlayerNameTag();
    renderDockButtons();
    rebuildSidebarParticipants();
    updateIframeInteractionState();
    broadcastMyState(true);
    if (notify) {
        if (playerRole === 'host') showToast('👑 Bạn hiện là CHỦ PHÒNG (Toàn quyền điều khiển)');
        else showToast('👤 Bạn là THÀNH VIÊN');
    }
}

function updateRoleHUD() {
    const badge = document.getElementById('hud-role-badge');
    if (!badge) return;
    badge.className = playerRole === 'host' ? 'role-pill host' : 'role-pill guest';
    badge.innerText = playerRole === 'host' ? '👑 Chủ Phòng' : '👤 Thành Viên';
}

function requireHostPermission() {
    if (playerRole === 'host') return true;
    showToast('🔒 Chỉ Chủ Phòng mới có quyền điều khiển!');
    return false;
}

function copyRoomLink() {
    const url = window.location.origin + window.location.pathname + '#' + encodeURIComponent(currentRoomId);
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
            showToast(`📋 Đã sao chép link phòng: ${url}`);
        }).catch(() => {
            fallbackCopyText(url);
        });
    } else {
        fallbackCopyText(url);
    }
}
function fallbackCopyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
    showToast(`📋 Link phòng: ${text}`);
}

function toggleChatWindow() {
    const p = document.getElementById('chat-panel');
    p.style.display = (p.style.display === 'flex') ? 'none' : 'flex';
    if (p.style.display === 'flex') {
        document.getElementById('chat-input').focus();
    }
}

// ================= MODAL QUẢN LÝ THÀNH VIÊN (HOST/KICK) =================
function onParticipantClick(peerId, peerName) {
    if (playerRole !== 'host') return;
    selectedMemberId = peerId;
    selectedMemberName = peerName;
    document.getElementById('target-member-name').innerText = `Quản Lý: ${peerName}`;
    document.getElementById('member-action-modal').style.display = 'flex';
}

function closeMemberActionModal() {
    document.getElementById('member-action-modal').style.display = 'none';
    selectedMemberId = null;
    selectedMemberName = null;
}

function executeTransferHost() {
    if (!selectedMemberId) return;
    transferHostTo(selectedMemberId, selectedMemberName);
    closeMemberActionModal();
}

function executeKickMember() {
    if (playerRole !== 'host' || !selectedMemberId) return;
    sendNetworkMessage('kick', {
        id: myClientId,
        targetId: selectedMemberId,
        targetName: selectedMemberName,
        hostName: playerName
    });
    showToast(`🚫 Đã kick ${selectedMemberName} khỏi phòng họp`);
    closeMemberActionModal();
}


function setupChatUI() {
    const input = document.getElementById('chat-input');
    const btn = document.getElementById('chat-btn');
    const sendMsg = () => {
        const text = input.value.trim().slice(0, 300);
        if (!text) return;
        input.value = '';
        appendChatHistory(playerName, text, true);
        showChatBubble(playerRig, text);
        sendNetworkMessage('chat', { id: myClientId, name: playerName, text: text });
    };
    btn.onclick = sendMsg;
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            sendMsg();
        }
    });
}

function appendChatHistory(name, text, isMe) {
    const hist = document.getElementById('chat-history');
    if (!hist) return;
    const safeName = String(name ?? 'Ẩn danh').slice(0, 40);
    const safeText = String(text ?? '').slice(0, 300);
    const div = document.createElement('div');
    div.className = 'chat-msg' + (isMe ? ' me' : '');
    const nameSpan = document.createElement('span');
    nameSpan.className = 'c-name';
    nameSpan.textContent = safeName + ':';
    const textSpan = document.createElement('span');
    textSpan.textContent = ' ' + safeText;
    div.appendChild(nameSpan);
    div.appendChild(textSpan);
    hist.appendChild(div);
    while (hist.children.length > 200) {
        hist.removeChild(hist.firstChild);
    }
    hist.scrollTop = hist.scrollHeight;
}


function updatePeerCountUI() {
    const total = 1 + Object.keys(remotePlayers).length;
    const el = document.getElementById('peer-count-val');
    if (el) el.innerText = total;
    updateDynamicChairCapacity(total);
}

// Tự động điều chỉnh số ghế phòng họp: Mặc định có 4 ghế, khi có người thứ 5, 6... vào phòng sẽ tự động tăng tương ứng
function updateDynamicChairCapacity(totalPeople) {
    if (currentRoomType !== 'meeting_room') return;
    // Mặc định luôn tối thiểu 4 ghế. Khi tổng số người trong phòng > 4 thì số ghế tự động tăng bằng hoặc dư 1 ghế chẵn (theo cặp)
    const requiredChairs = Math.max(4, totalPeople % 2 === 0 ? totalPeople : totalPeople + 1);
    if (participantCount !== requiredChairs) {
        participantCount = requiredChairs;
        rebuildDynamicMeeting();
    }
}

function rebuildSidebarParticipants() {
    const sidebar = document.getElementById('meeting-sidebar'); if (!sidebar) return;
    sidebar.textContent = '';

    const createSlot = ({ id, icon, label, isSpeaking, isHost, isSelf, onClick }) => {
        const slot = document.createElement('div');
        slot.className = 'cam-slot' + (isSpeaking ? ' speaking' : '') + (isHost ? ' host-slot' : '');
        if (isSelf) slot.id = 'my-cam-box';
        if (onClick) {
            slot.addEventListener('click', onClick);
            if (playerRole === 'host') slot.title = 'Bấm để quản lý hoặc kick';
        }
        const avatarEl = document.createElement('span');
        avatarEl.className = 'avatar-icon';
        avatarEl.textContent = icon;
        const nameEl = document.createElement('span');
        nameEl.className = 'cam-name';
        nameEl.textContent = (isHost ? '👑 ' : '👤 ') + label;
        const micEl = document.createElement('span');
        micEl.className = 'cam-mic';
        micEl.textContent = isSpeaking ? '🎤' : '🔇';
        slot.appendChild(avatarEl);
        slot.appendChild(nameEl);
        slot.appendChild(micEl);
        return slot;
    };

    sidebar.appendChild(createSlot({
        id: myClientId,
        icon: '🧑‍💻',
        label: `${playerName} (Bạn)`,
        isSpeaking: isMicOn && micVolume > 15,
        isHost: playerRole === 'host',
        isSelf: true
    }));
    // Ghi đè biểu tượng mic cho chính mình phản ánh trạng thái bật/tắt mic
    const myMicEl = sidebar.querySelector('#my-cam-box .cam-mic');
    if (myMicEl) myMicEl.textContent = isMicOn ? '🎤' : '🔇';

    Object.values(remotePlayers).forEach(rp => {
        const isHost = (rp.role === 'host');
        sidebar.appendChild(createSlot({
            id: rp.id,
            icon: '🧑‍💼',
            label: String(rp.name || 'Thành viên'),
            isSpeaking: !!rp.isSpeaking,
            isHost,
            isSelf: false,
            onClick: () => onParticipantClick(rp.id, String(rp.name || 'Thành viên'))
        }));
    });
}


// ================= VIRTUAL JOYSTICK =================
function setupVirtualJoystick() {
    const joyZone = document.getElementById('joy-zone'), joyStick = document.getElementById('joy-stick');
    let joyActive = false;
    let joyTouchId = null;
    function getMaxRadius() {
        const rect = joyZone.getBoundingClientRect();
        return Math.max(28, (rect.width / 2) - 16);
    }
    function updateStick(clientX, clientY) {
        const rect = joyZone.getBoundingClientRect(), centerX = rect.left + rect.width / 2, centerY = rect.top + rect.height / 2;
        let dx = clientX - centerX, dy = clientY - centerY; const dist = Math.hypot(dx, dy);
        const maxRadius = getMaxRadius();
        if (dist > maxRadius) { dx = (dx / dist) * maxRadius; dy = (dy / dist) * maxRadius; }
        joyStick.style.transform = `translate(${dx}px, ${dy}px)`; joyVecX = dx / maxRadius; joyVecY = dy / maxRadius;
    }
    function resetStick() { joyActive = false; joyTouchId = null; joyStick.style.transform = `translate(0px, 0px)`; joyVecX = 0; joyVecY = 0; }
    joyZone.addEventListener('touchstart', (e) => {
        if (e.target.classList.contains('dpad-btn')) return;
        e.stopPropagation();
        const t = e.changedTouches[0];
        if (!t) return;
        joyActive = true;
        joyTouchId = t.identifier;
        updateStick(t.clientX, t.clientY);
    }, { passive: false });
    joyZone.addEventListener('touchmove', (e) => {
        if (!joyActive) return;
        for (let i = 0; i < e.touches.length; i++) {
            if (e.touches[i].identifier === joyTouchId) {
                e.stopPropagation(); e.preventDefault();
                updateStick(e.touches[i].clientX, e.touches[i].clientY);
                break;
            }
        }
    }, { passive: false });
    const endJoyTouch = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === joyTouchId) { resetStick(); break; }
        }
    };
    joyZone.addEventListener('touchend', endJoyTouch);
    joyZone.addEventListener('touchcancel', endJoyTouch);
    joyZone.addEventListener('mousedown', (e) => { if (e.button !== 0 || e.target.classList.contains('dpad-btn')) return; e.stopPropagation(); joyActive = true; updateStick(e.clientX, e.clientY); });
    window.addEventListener('mousemove', (e) => { if (!joyActive) return; updateStick(e.clientX, e.clientY); }); window.addEventListener('mouseup', () => { if (joyActive) resetStick(); });
    
    document.querySelectorAll('.dpad-btn').forEach(btn => {
        const dir = btn.getAttribute('data-dir');
        const press = (e) => { e.stopPropagation(); e.preventDefault(); keys[dir] = true; btn.classList.add('pressed'); };
        const release = (e) => { e.stopPropagation(); keys[dir] = false; btn.classList.remove('pressed'); };
        btn.addEventListener('touchstart', press, { passive: false }); btn.addEventListener('touchend', release); btn.addEventListener('touchcancel', release);
        btn.addEventListener('mousedown', press); btn.addEventListener('mouseup', release); btn.addEventListener('mouseleave', release);
    });
}


function setupEventListeners(domElem) {
    const resetAllInputs = () => {
        keys.w = keys.a = keys.s = keys.d = keys.shift = false;
        isMouseDown = false;
        joyVecX = 0; joyVecY = 0;
    };
    window.addEventListener('blur', resetAllInputs);
    document.addEventListener('visibilitychange', () => { if (document.hidden) resetAllInputs(); });

    window.addEventListener('keydown', (e) => {
        if (!inRoomView) return;
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
        const k = e.key.toLowerCase();
        if (k === 'v') { toggleCameraViewMode(); return; }
        if (e.key === 'Shift') keys.shift = true;
        if (k === 'w' || e.key === 'ArrowUp') keys.w = true;
        if (k === 's' || e.key === 'ArrowDown') keys.s = true;
        if (k === 'a' || e.key === 'ArrowLeft') keys.a = true;
        if (k === 'd' || e.key === 'ArrowRight') keys.d = true;

        if (currentMode === 'temple') {
            if (k === '1') handleTempleAction('bow'); if (k === '2') handleTempleAction('gassho'); if (k === '3') handleTempleAction('mala'); if (k === '4') handleTempleAction('bell'); if (k === '5') handleTempleAction('woodfish'); if (e.key === ' ') { e.preventDefault(); handleTempleAction('meditate'); }
        } else {
            if (k === '1') handleMeetingAction('hand'); if (k === '2') handleMeetingAction('emoji'); if (k === '3') handleMeetingAction('sit');
            if (k === '4' && (currentScreenMode === 'pdf' || currentScreenMode === 'slide')) nextSlideOrScreen();
            if (k === '6' && (currentScreenMode === 'pdf' || currentScreenMode === 'slide')) prevSlideAction();
            if (k === '5') handleMeetingAction('note');
            if (k === 'm') openScreenModal();
            if (k === 'p' && currentScreenMode === 'youtube') toggleYouTubePlay();
            if (k === 'f') {
                camYaw = 0; camPitch = cameraViewMode === '1st' ? -0.05 : 0.2;
                charState.rotY = Math.PI;
                showToast('🎥 Đã hướng góc nhìn về màn hình lớn');
            }
            
            if (e.key === ' ') { e.preventDefault(); toggleHardwareMicrophone(); }
        }
    });
    window.addEventListener('keyup', (e) => {
        const k = e.key.toLowerCase();
        if (e.key === 'Shift') keys.shift = false;
        if (k === 'w' || e.key === 'ArrowUp') keys.w = false;
        if (k === 's' || e.key === 'ArrowDown') keys.s = false;
        if (k === 'a' || e.key === 'ArrowLeft') keys.a = false;
        if (k === 'd' || e.key === 'ArrowRight') keys.d = false;
    });
    
    domElem.addEventListener('mousedown', (e) => { if (e.button !== 0) return; isMouseDown = true; prevMouseX = e.clientX; prevMouseY = e.clientY; });
    window.addEventListener('mousemove', (e) => { if (!isMouseDown) return; camYaw -= (e.clientX - prevMouseX) * 0.005; camPitch = Math.max(-0.55, Math.min(1.1, camPitch + (e.clientY - prevMouseY) * 0.004)); prevMouseX = e.clientX; prevMouseY = e.clientY; });
    window.addEventListener('mouseup', () => { isMouseDown = false; }); window.addEventListener('wheel', (e) => { camDist = Math.max(3.2, Math.min(14, camDist + e.deltaY * 0.005)); }, { passive: true });

    let touchRotating = false, lastTouchX = 0, lastTouchY = 0, lastPinchDist = 0;
    domElem.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { touchRotating = true; lastTouchX = e.touches[0].clientX; lastTouchY = e.touches[0].clientY; } else if (e.touches.length === 2) { touchRotating = false; lastPinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); } }, { passive: true });
    domElem.addEventListener('touchmove', (e) => {
        if (e.touches.length === 1 && touchRotating) { const tx = e.touches[0].clientX, ty = e.touches[0].clientY; camYaw -= (tx - lastTouchX) * 0.006; camPitch = Math.max(-0.55, Math.min(1.1, camPitch + (ty - lastTouchY) * 0.005)); lastTouchX = tx; lastTouchY = ty; }
        else if (e.touches.length === 2) { const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (lastPinchDist > 0) camDist = Math.max(3.2, Math.min(14, camDist + (lastPinchDist - dist) * 0.02)); lastPinchDist = dist; }
    }, { passive: true });
    domElem.addEventListener('touchend', () => { touchRotating = false; lastPinchDist = 0; });
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (cssRenderer) cssRenderer.setSize(window.innerWidth, window.innerHeight);
        applyMediaDockState();
    });
}

function handleTempleAction(act) {
    if (act === 'bow') { snapToNearestCushion(); if (playerRig && playerRig.halo) playerRig.halo.material.opacity = 0; charState.action = 'BOW'; charState.actionTimer = 0; bowCount++; document.getElementById('hud-bows').innerText = bowCount; playWoodfishSound(); showToast(`Lạy Phật thành kính (Lần thứ ${bowCount}/108)`); }
    else if (act === 'gassho') { if (playerRig && playerRig.halo) playerRig.halo.material.opacity = 0; charState.action = 'GASSHO'; charState.actionTimer = 0; showToast('Chắp tay bái lễ'); }
    else if (act === 'meditate') {
        if (charState.action === 'MEDITATE') { charState.action = 'IDLE'; if (playerRig && playerRig.halo) playerRig.halo.material.opacity = 0; resetStandingPose(playerRig); showToast('Xả thiền'); }
        else { snapToNearestCushion(); charState.action = 'MEDITATE'; showToast('An trú hơi thở · Tọa thiền kiết già'); }
    } else if (act === 'bell') { bellCount++; document.getElementById('hud-bell').innerText = bellCount; playBellSound(); bellWaveRing.scale.set(1, 1, 1); bellWaveRing.material.opacity = 0.9; showToast('Đại Hồng Chung ngân vang trầm hùng'); }
    else if (act === 'woodfish') { woodfishCount++; document.getElementById('hud-woodfish').innerText = woodfishCount; playWoodfishSound(); showToast(`Gõ mõ tịnh tâm (Công đức: ${woodfishCount})`); }
    else if (act === 'mala') { openMalaModal(); }
    broadcastMyState(true);
}
function snapToNearestCushion() { let closest = null, minD = Infinity; cushions.forEach(c => { const d = Math.hypot(c.position.x - charState.pos.x, c.position.z - charState.pos.z); if (d < minD) { minD = d; closest = c; } }); if (closest && minD < 7.5) { charState.pos.x = closest.position.x; charState.pos.y = closest.position.y; charState.pos.z = closest.position.z + 0.25; charState.rotY = Math.PI; } }

function handleMeetingAction(act) {
    if (act === 'sit') {
        if (charState.action === 'SIT') {
            charState.action = 'IDLE'; charState.seatedChair = null; resetStandingPose(playerRig);
            // Bước lùi nhẹ khỏi ghế theo cả 2 trục X và Z
            charState.pos.x += Math.sin(charState.rotY + Math.PI) * 0.45;
            charState.pos.z += Math.cos(charState.rotY + Math.PI) * 0.45;
            showToast('Đã rời ghế đứng dậy');
        } else {
            let closest = null, minD = Infinity;
            chairs.forEach(c => {
                const d = c.position.distanceTo(charState.pos);
                if (d < minD) { minD = d; closest = c; }
            });
            if (closest && minD < 3.8) {
                charState.action = 'SIT';
                charState.seatedChair = closest;
                charState.pos.x = (closest.userData && typeof closest.userData.cx === 'number') ? closest.userData.cx : closest.position.x;
                charState.pos.y = (closest.userData && typeof closest.userData.seatY === 'number') ? closest.userData.seatY : 0;
                charState.pos.z = (closest.userData && typeof closest.userData.cz === 'number') ? closest.userData.cz : closest.position.z;
                charState.rotY = (closest.userData && typeof closest.userData.faceRotY === 'number') ? closest.userData.faceRotY : Math.PI;
                if (currentRoomType === 'auditorium') {
                    camYaw = 0;
                }
                applySittingPoseToRig(playerRig);
                showToast(currentRoomType === 'auditorium'
                    ? '🪑 Đã ngồi vào ghế Hội Trường (Hướng thẳng về màn hình lớn)'
                    : '🪑 Đã ngồi vào ghế Phòng Họp');
            } else {
                showToast('⚠️ Hãy di chuyển lại gần một chiếc ghế bất kỳ để ngồi!');
            }
        }
    } else if (act === 'hand') {
        isHandRaised = !isHandRaised;
        showToast(isHandRaised ? `✋ Bạn đang giơ tay phát biểu` : 'Đã hạ tay xuống');
    } else if (act === 'emoji') {
        createFloatingEmoji('❤️'); showToast('Đã thả tim trong phòng họp');
    } else if (act === 'note') {
        if (!requireHostPermission()) return;
        if (currentScreenMode !== 'slide') {
            showToast('📌 Hãy mở Slide mẫu trước để dán ghi chú (tránh ngắt video/PDF đang chiếu)!');
            return;
        }
        const noteText = window.prompt('Nhập nội dung ghi chú dán lên màn chiếu:', 'Ghi chú #' + (stickyNotes.length + 1));
        if (noteText === null) return;
        const cleanText = noteText.trim().slice(0, 60) || ('Ghi chú #' + (stickyNotes.length + 1));
        const colors = ['#fef08a', '#bbf7d0', '#fbcfe8', '#bae6fd'];
        stickyNotes.push({ x: Math.random() * 680 + 80, y: Math.random() * 320 + 80, color: colors[Math.floor(Math.random() * colors.length)], author: playerName, text: cleanText });
        if (stickyNotes.length > 4) stickyNotes.shift();
        renderMeetingSlide();
        playMeetingSlideSound();
        broadcastScreenSync({ screenMode: 'slide', slideIndex: slideIndex, stickyNotes: stickyNotes });
        showToast('📌 Chủ phòng đã dán ghi chú lên màn chiếu');
    }
    broadcastMyState(true);
}

function nextSlideOrScreen() {
    if (!requireHostPermission()) return;
    if (currentScreenMode === 'pdf' && currentPdfDoc) {
        renderAndBroadcastPdfPage(currentPdfPage + 1);
    } else if (currentScreenMode === 'slide') {
        slideIndex = (slideIndex + 1) % 2;
        renderMeetingSlide();
        playMeetingSlideSound();
        broadcastScreenSync({ screenMode: 'slide', slideIndex: slideIndex, stickyNotes: stickyNotes });
    }
}
function prevSlideAction() {
    if (!requireHostPermission()) return;
    if (currentScreenMode === 'pdf' && currentPdfDoc) {
        renderAndBroadcastPdfPage(currentPdfPage - 1);
    } else if (currentScreenMode === 'slide') {
        slideIndex = (slideIndex + 1) % 2;
        renderMeetingSlide();
        playMeetingSlideSound();
        broadcastScreenSync({ screenMode: 'slide', slideIndex: slideIndex, stickyNotes: stickyNotes });
    }
}
function cycleParticipants(delta) {
    if (!requireHostPermission()) return;
    participantCount += delta; if (participantCount > 14) participantCount = 4; if (participantCount < 4) participantCount = 14;
    if (charState.action === 'SIT') handleMeetingAction('sit');
    rebuildDynamicMeeting(); renderDockButtons(); broadcastScreenSync({ screenMode: 'resize_table', pCount: participantCount }); showToast(`👑 Chủ phòng đã chỉnh bàn họp cho ${participantCount} ghế`);
}

// Tạo mã phòng mới tinh tại Sảnh
function generateNewFreshRoomCode() {
    const randomNum = Math.floor(Math.random() * 899 + 100);
    const newCode = (currentRoomType === 'auditorium' ? 'hoitruong' : 'phonghop') + randomNum;
    const roomInput = document.getElementById('room-name-input');
    if (roomInput) {
        roomInput.removeAttribute('readonly');
        roomInput.value = newCode;
    }
    isSharedLinkSession = false;
    currentRoomId = newCode;
    resetAllRoomMedia();
    showToast(`✨ Đã tạo mã phòng mới: ${newCode} (Phòng trống chưa chạy media)`);
}

// Tạo và chuyển ngay sang một phòng mới tinh hoàn toàn trống khi đang ở trong phòng
function createAndEnterFreshRoomQuick() {
    const randomNum = Math.floor(Math.random() * 899 + 100);
    const newCode = (currentRoomType === 'auditorium' ? 'hoitruong' : 'phonghop') + randomNum;
    const roomInput = document.getElementById('room-name-input');
    if (roomInput) {
        roomInput.removeAttribute('readonly');
        roomInput.value = newCode;
    }
    isSharedLinkSession = false;
    playerRole = 'host';
    startAppWithMode('meeting');
    showToast(`🆕 Đã tạo & vào phòng mới "${newCode}" — Không chạy bất kỳ media nào!`);
}

function startAppWithMode(mode, initialRoomType) {
    const nameVal = document.getElementById('player-name-input').value.trim();
    if (nameVal) playerName = nameVal;

    const roomVal = sanitizeRoomString(document.getElementById('room-name-input').value);
    if (roomVal) currentRoomId = roomVal;

    if (initialRoomType) {
        currentRoomType = normalizeRoomType(initialRoomType);
    }

    document.getElementById('hud-room-name').innerText = currentRoomId;
    window.location.hash = encodeURIComponent(currentRoomId);
    inRoomView = true;
    closeMobileTopMenu();

    // Khi tạo / vào phòng: dọn sạch hoàn toàn mọi media cũ để phòng mới KHÔNG tự chạy bất kỳ media nào
    resetAllRoomMedia();

    // Nếu người dùng chủ động tạo/vào phòng (không qua link khách mời), cấp quyền Chủ Phòng mặc định
    if (!isSharedLinkSession) {
        playerRole = 'host';
    }

    updatePlayerNameTag();
    updateRoleHUD();
    updateRoomTypeHUD();
    initAudio();
    document.getElementById('gateway').style.display = 'none';
    document.getElementById('hud').style.display = 'flex';
    
    if (window.innerWidth <= 900) {
        mediaDockCollapsed = true;
        danceDockCollapsed = true;
        actionsDockCollapsed = true;
    }
    subscribeRoomTopics();
    rebuildDynamicMeeting();
    setWorldMode(mode);

    broadcastMyState(true);
    sendNetworkMessage('join_hello', { id: myClientId, name: playerName, room: currentRoomId });
    sendNetworkMessage('sync_req', { id: myClientId, room: currentRoomId });
    if (joinRoomSyncTimeout) clearTimeout(joinRoomSyncTimeout);
    joinRoomSyncTimeout = setTimeout(() => {
        joinRoomSyncTimeout = null;
        if (!inRoomView) return;
        checkAndClaimInitialHost();
        broadcastMyState(true);
        sendNetworkMessage('join_hello', { id: myClientId, name: playerName, room: currentRoomId });
        sendNetworkMessage('sync_req', { id: myClientId, room: currentRoomId });
    }, 550);
}

let joinRoomSyncTimeout = null;

function toggleWorldSwitch() { setWorldMode(currentMode === 'temple' ? 'meeting' : 'temple'); }

function cleanupRoomSession() {
    if (joinRoomSyncTimeout) { clearTimeout(joinRoomSyncTimeout); joinRoomSyncTimeout = null; }
    if (inRoomView) {
        sendNetworkMessage('leave', { id: myClientId, name: playerName });
    }
    stopHardwareMicrophoneSilently();
    stopTempleMantraAudio();
    stopOfficeAmbience();
    resetAllRoomMedia();
    Object.keys(remotePlayers).forEach(pid => removeRemotePlayer(pid));
    Object.keys(peerConnections).forEach(pid => removeRemotePlayer(pid));
    unsubscribeAllCurrentRoomTopics();
    updatePeerCountUI();
    rebuildSidebarParticipants();
}

function returnToGateway() {
    cleanupRoomSession();
    inRoomView = false;
    const roomInput = document.getElementById('room-name-input');
    if (roomInput) roomInput.removeAttribute('readonly');
    isSharedLinkSession = false;
    document.getElementById('invited-join-box').style.display = 'none';
    document.getElementById('normal-gateway-cards').style.display = 'grid';
    document.getElementById('hud').style.display = 'none';
    document.getElementById('gateway').style.display = 'flex';
}

window.addEventListener('beforeunload', () => {
    if (inRoomView) {
        sendNetworkMessage('leave', { id: myClientId, name: playerName });
    }
});

function setWorldMode(mode) {
    const wasDancing = (charState.action === 'DANCE' || charState.dance !== 'none');
    currentMode = mode;
    charState.action = 'IDLE';
    charState.dance = 'none';
    charState.jumpY = 0;
    charState.jumpVel = 0;
    charState.seatedChair = null;
    setRigPropVisible(playerRig, 'none');
    setRigOutfitMode(playerRig, mode);
    resetStandingPose(playerRig);
    if (playerRig && playerRig.halo) playerRig.halo.material.opacity = 0;
    const title = document.getElementById('hud-title'), switchBtn = document.getElementById('btn-switch-space');
    const templeStats = document.getElementById('temple-stats'), meetingSidebar = document.getElementById('meeting-sidebar');
    const roomTypeBtn = document.getElementById('btn-room-type');

    if (mode === 'temple') {
        templeWorldGroup.visible = true; meetingWorldGroup.visible = false;
        charState.pos.set(0, 0, 24); camYaw = Math.PI; camPitch = 0.12; camDist = 5.2;
        // Bầu trời dịu êm thanh khiết, không chói lóa
        scene.fog.color.setHex(0xd0dfef); scene.fog.density = 0.0035;
        renderer.setClearColor(0xc4d8ec, 1);
        title.innerText = '🏯 PAGODA'; switchBtn.innerText = '🔥 Sang HELL';
        templeStats.style.display = 'flex'; meetingSidebar.style.display = 'none';
        if (roomTypeBtn) roomTypeBtn.style.display = 'none';

        startTempleMantraAudio();
        showToast(wasDancing ? '🏯 Đã vào Chùa (dừng điệu nhảy) · Om Ami Dewa Hri' : '🎵 Đang phát bài hát: Om Ami Dewa Hri (Lặp lại liên tục)');
    } else {
        templeWorldGroup.visible = false; meetingWorldGroup.visible = true;
        applyCurrentRoomAtmosphere();
        const meta = ROOM_TYPE_META[normalizeRoomType(currentRoomType)];
        charState.pos.set(meta && typeof meta.spawnX === 'number' ? meta.spawnX : 0, meta && typeof meta.spawnY === 'number' ? meta.spawnY : 0, meta ? meta.spawnZ : 4.5);
        camYaw = 0; camPitch = 0.22; camDist = 5.8;
        updateRoomTypeHUD();
        switchBtn.innerText = '🏯 Sang PAGODA';
        templeStats.style.display = 'none'; meetingSidebar.style.display = 'flex';
        if (roomTypeBtn) roomTypeBtn.style.display = 'inline-flex';
        rebuildSidebarParticipants();
        if (meta) showToast(meta.toast);
    }
    syncAudioToCurrentWorld(); renderDockButtons(); broadcastMyState(true);
    ytApplyLocal();
}

// ---- Thanh nút dưới đáy: 2 nhóm ----
//  Nhóm "media" (thu gọn được): âm thanh, mic, trình chiếu / chia sẻ hình ảnh
//  Nhóm "actions": chat, thả tim, giơ tay, ngồi/đứng, nhìn TV...
// Mặc định cả trên máy tính & điện thoại: Thu gọn các nút cài đặt và tính năng
let mediaDockCollapsed = true;
let danceDockCollapsed = true;
let actionsDockCollapsed = true;
let mobileTopMenuOpen = false;
try {
    if (localStorage.getItem('mediaDockCollapsed') !== null) mediaDockCollapsed = (localStorage.getItem('mediaDockCollapsed') === '1');
    if (localStorage.getItem('danceDockCollapsed') !== null) danceDockCollapsed = (localStorage.getItem('danceDockCollapsed') === '1');
    if (localStorage.getItem('actionsDockCollapsed') !== null) actionsDockCollapsed = (localStorage.getItem('actionsDockCollapsed') === '1');
} catch (e) {}

function toggleMobileTopMenu() {
    mobileTopMenuOpen = !mobileTopMenuOpen;
    const m = document.getElementById('top-actions-menu');
    const btn = document.getElementById('mobile-top-btn');
    if (m) m.classList.toggle('show-mobile-menu', mobileTopMenuOpen);
    if (btn) btn.innerHTML = mobileTopMenuOpen ? '✖ Đóng' : '⚙️ Tiện ích ▾';
}
function closeMobileTopMenu() {
    mobileTopMenuOpen = false;
    const m = document.getElementById('top-actions-menu');
    const btn = document.getElementById('mobile-top-btn');
    if (m) m.classList.remove('show-mobile-menu');
    if (btn) btn.innerHTML = '⚙️ Tiện ích ▾';
}

function saveDockCollapseStates() {
    try {
        localStorage.setItem('mediaDockCollapsed', mediaDockCollapsed ? '1' : '0');
        localStorage.setItem('danceDockCollapsed', danceDockCollapsed ? '1' : '0');
        localStorage.setItem('actionsDockCollapsed', actionsDockCollapsed ? '1' : '0');
    } catch (e) {}
}

function autoCollapseMenusOnSelect() {
    mediaDockCollapsed = true;
    danceDockCollapsed = true;
    actionsDockCollapsed = true;
    saveDockCollapseStates();
    applyMediaDockState();
    closeMobileTopMenu();
}

function toggleActionsDock() {
    actionsDockCollapsed = !actionsDockCollapsed;
    if (!actionsDockCollapsed) {
        mediaDockCollapsed = true;
        danceDockCollapsed = true;
    }
    saveDockCollapseStates();
    applyMediaDockState();
}
function toggleMediaDock() {
    mediaDockCollapsed = !mediaDockCollapsed;
    if (!mediaDockCollapsed) {
        danceDockCollapsed = true;
        actionsDockCollapsed = true;
    }
    saveDockCollapseStates();
    applyMediaDockState();
}
function toggleDanceDock() {
    danceDockCollapsed = !danceDockCollapsed;
    if (!danceDockCollapsed) {
        mediaDockCollapsed = true;
        actionsDockCollapsed = true;
    }
    saveDockCollapseStates();
    applyMediaDockState();
}
function applyMediaDockState() {
    // Đã bỏ toàn bộ động tác nhảy trong Chùa; chỉ cho phép nhảy trong phòng BAR
    const allowDancing = (currentMode === 'meeting' && currentRoomType === 'music_lounge');

    const d = document.getElementById('dock-media'), t = document.getElementById('media-dock-toggle');
    if (d) {
        d.style.display = mediaDockCollapsed ? 'none' : 'flex';
        d.classList.toggle('vertical-menu', !mediaDockCollapsed);
    }
    if (t) {
        t.innerText = mediaDockCollapsed ? '🎛️ Âm thanh & Chiếu ▸' : '🎛️ Âm thanh & Chiếu ▾';
        t.classList.toggle('active-open', !mediaDockCollapsed);
    }

    const dd = document.getElementById('dock-dances'), dt = document.getElementById('dance-dock-toggle'), dg = document.getElementById('dance-group');
    if (dt) dt.style.display = allowDancing ? 'inline-flex' : 'none';
    if (dg) dg.style.display = allowDancing ? 'flex' : 'none';
    if (dd) {
        if (!allowDancing) {
            dd.style.display = 'none';
        } else {
            dd.style.display = danceDockCollapsed ? 'none' : 'flex';
            dd.classList.toggle('vertical-menu', !danceDockCollapsed);
        }
    }
    if (dt) {
        dt.innerText = danceDockCollapsed ? '🕺 7 Điệu Nhảy ▸' : '🕺 7 Điệu Nhảy ▾';
        dt.classList.toggle('active-open', !danceDockCollapsed);
    }

    // Quản lý dãy tương tác trên cả máy tính & điện thoại (mặc định thu gọn, khi bấm mở sẽ xổ dọc)
    const ad = document.getElementById('dock-actions'), at = document.getElementById('actions-dock-toggle');
    if (ad) {
        ad.style.display = actionsDockCollapsed ? 'none' : 'flex';
        ad.classList.toggle('vertical-menu', !actionsDockCollapsed);
    }
    if (at) {
        at.innerText = actionsDockCollapsed ? '⚡ Tương tác ▸' : '⚡ Tương tác ▾';
        at.classList.toggle('active-open', !actionsDockCollapsed);
    }
}

function renderDockButtons() {
    const actionsDock = document.getElementById('dock-actions');
    const mediaDock = document.getElementById('dock-media');
    const chatBtn = `<button class="dock-btn chat-btn" id="chat-toggle-btn" onclick="toggleChatWindow()">💬 Chat</button>`;
    const soundBtn = `<button class="dock-btn ${isAudioMuted ? 'active-off' : ''}" onclick="toggleSound()">${isAudioMuted ? '🔇 Âm thanh: Tắt' : '🔊 Âm thanh'}</button>`;

    if (currentMode === 'temple') {
        actionsDock.innerHTML = `
            ${chatBtn}
            <button class="dock-btn" onclick="handleTempleAction('bow')"><kbd>1</kbd> 🙏 Lạy Phật</button>
            <button class="dock-btn" onclick="handleTempleAction('gassho')"><kbd>2</kbd> 🤲 Chắp Tay</button>
            <button class="dock-btn" onclick="handleTempleAction('mala')"><kbd>3</kbd> 📿 Tràng Hạt</button>
            <button class="dock-btn" data-keep-open="1" onclick="handleTempleAction('bell')"><kbd>4</kbd> 🔔 Chuông</button>
            <button class="dock-btn" data-keep-open="1" onclick="handleTempleAction('woodfish')"><kbd>5</kbd> 🪵 Gõ Mõ</button>
            <button class="dock-btn" onclick="window.WorkZenFeatures?.openLanternModal()">🏮 Hoa Đăng</button>
            <button class="dock-btn" onclick="handleTempleAction('meditate')"><kbd>Space</kbd> 🧘 Tọa Thiền</button>
        `;
        mediaDock.innerHTML = soundBtn;
    } else {
        const isHost = (playerRole === 'host');
        const lockClass = isHost ? 'active-btn' : 'locked-btn';
        const lockIcon = isHost ? '📺' : '🔒';

        let screenActionButtons = '';
        if (currentScreenMode === 'pdf') {
            screenActionButtons = `
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="prevSlideAction()"><kbd>6</kbd> ◀ Trước</button>
                <button class="dock-btn ${lockClass}" data-keep-open="1" onclick="nextSlideOrScreen()"><kbd>4</kbd> Kế ▶ (${currentPdfPage}/${totalPdfPages})</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Đổi Nguồn</button>
            `;
        } else if (currentScreenMode === 'youtube') {
            screenActionButtons = `
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Đổi Nguồn</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="ytSeekBy(-10)">⏪ -10s</button>
                <button class="dock-btn ${isHost ? 'active-btn' : 'locked-btn'}" data-keep-open="1" onclick="toggleYouTubePlay()"><kbd>P</kbd> ⏯️ Dừng / Phát</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="ytSeekBy(10)">⏩ +10s</button>
                <button class="dock-btn ${ytMutedLocal ? 'active-off' : ''}" data-keep-open="1" onclick="ytToggleMute()">${ytMutedLocal ? '🔇 Bật tiếng' : '🔊 Tiếng'}</button>
            `;
        } else if (currentScreenMode === 'gdrive') {
            screenActionButtons = `
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Đổi Nguồn</button>
                <button class="dock-btn ${gdriveInteractive ? 'active-btn' : ''}" onclick="toggleGoogleDriveInteractive()">${gdriveInteractive ? '👆 Chạm Màn Hình: Bật' : '🔄 Xoay 3D (Khóa chạm)'}</button>
                <button class="dock-btn" onclick="reloadGoogleDriveIframe()">🔄 Tải lại Drive</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" onclick="stopAllMediaByHost()">🛑 Dừng Drive</button>
            `;
        } else if (currentScreenMode === 'device_video') {
            const devVid = document.getElementById('device-video-player');
            const isPaused = devVid ? devVid.paused : true;
            const isVidMuted = devVid ? devVid.muted : false;
            screenActionButtons = `
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Đổi Nguồn</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="seekDeviceVideo(-10)">⏪ -10s</button>
                <button class="dock-btn ${isHost ? 'active-btn' : 'locked-btn'}" data-keep-open="1" onclick="toggleDeviceVideoPlay()">⏯️ ${isPaused ? 'Phát Video' : 'Tạm Dừng'}</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="seekDeviceVideo(10)">⏩ +10s</button>
                <button class="dock-btn ${isVidMuted ? 'active-off' : ''}" data-keep-open="1" onclick="toggleDeviceVideoMute()">${isVidMuted ? '🔇 Bật tiếng' : '🔊 Tiếng Video'}</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" onclick="stopAllMediaByHost()">🛑 Dừng Video</button>
            `;
        } else if (currentScreenMode === 'image') {
            screenActionButtons = `
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Đổi Nguồn</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" onclick="stopAllMediaByHost()">🛑 Đóng Ảnh</button>
            `;
        } else if (currentScreenMode === 'screen_share') {
            screenActionButtons = `
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> 💻 Màn Hình</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" onclick="stopAllMediaByHost()">🛑 Dừng Chiếu</button>
            `;
        } else if (currentScreenMode === 'slide') {
            screenActionButtons = `
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="prevSlideAction()"><kbd>6</kbd> ◀ Trang trước</button>
                <button class="dock-btn ${lockClass}" data-keep-open="1" onclick="nextSlideOrScreen()"><kbd>4</kbd> Trang kế ▶ (${slideIndex + 1}/2)</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" data-keep-open="1" onclick="handleMeetingAction('note')"><kbd>5</kbd> 📌 Ghi chú</button>
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Nguồn Chiếu</button>
                <button class="dock-btn ${isHost ? '' : 'locked-btn'}" onclick="stopAllMediaByHost()">⏹️ Tắt Slide</button>
            `;
        } else {
            screenActionButtons = `
                <button class="dock-btn ${lockClass}" onclick="openScreenModal()"><kbd>M</kbd> ${lockIcon} Nguồn Chiếu</button>
            `;
        }

        mediaDock.innerHTML = `
            ${soundBtn}
            <button class="dock-btn ${!isMicOn ? 'active-off' : ''}" data-keep-open="1" onclick="toggleHardwareMicrophone()"><kbd>Space</kbd> ${isMicOn ? '🎤 Mic Bật' : '🔇 Mic Tắt'}</button>
            ${screenActionButtons}
        `;
        actionsDock.innerHTML = `
            ${chatBtn}
            <button class="dock-btn" onclick="handleMeetingAction('sit')"><kbd>3</kbd> 🪑 Ngồi/Đứng</button>
            <button class="dock-btn" onclick="camYaw = 0; camPitch = cameraViewMode === '1st' ? -0.05 : 0.2; charState.rotY = Math.PI; showToast('🎥 Đã hướng góc nhìn về màn hình');"><kbd>F</kbd> 🎥 Nhìn Màn Hình</button>
            <button class="dock-btn" data-keep-open="1" onclick="handleMeetingAction('hand')"><kbd>1</kbd> ✋ Giơ Tay</button>
            <button class="dock-btn" data-keep-open="1" onclick="handleMeetingAction('emoji')"><kbd>2</kbd> ❤️ Tim</button>
        `;
    }

    const dancesDock = document.getElementById('dock-dances');
    if (dancesDock) {
        const dBtn = (key, label) => `<button class="dock-btn ${charState.action === 'DANCE' && charState.dance === key ? 'active-btn' : ''}" onclick="triggerDanceMove('${key}')">${label}</button>`;
        dancesDock.innerHTML = `
            <button class="dock-btn" onclick="triggerAvatarJump()">⬆️ Nhảy bật</button>
            ${dBtn('lightstick', '🪄 Vẫy lightstick')}
            ${dBtn('fan', '🪭 Phẩy quạt')}
            ${dBtn('towel', '🧣 Vẫy khăn')}
            ${dBtn('hiphop', '🕺 Hip hop')}
            ${dBtn('run', '🏃 Chạy tại chỗ')}
            ${dBtn('breakdance', '🌪️ Breakdance')}
            ${dBtn('dieu_no', '✨ Điệu nợ')}
        `;
    }
    applyMediaDockState();
}

function createFloatingEmoji(char) {
    const vec = new THREE.Vector3(playerRig.root.position.x, playerRig.root.position.y + 2.0, playerRig.root.position.z); vec.project(camera);
    const x = (vec.x * 0.5 + 0.5) * window.innerWidth, y = (-(vec.y * 0.5) + 0.5) * window.innerHeight;
    const el = document.createElement('div'); el.className = 'floating-emoji'; el.innerText = char;
    el.style.left = (x - 20) + 'px'; el.style.top = y + 'px'; document.getElementById('emoji-layer').appendChild(el); setTimeout(() => el.remove(), 2000);
}
function showToast(text) { const el = document.getElementById('toast-msg'); el.innerText = text; el.classList.add('show'); clearTimeout(el.timer); el.timer = setTimeout(() => el.classList.remove('show'), 2600); }
function openMalaModal() { document.getElementById('mala-modal').style.display = 'flex'; }
function closeMalaModal() { document.getElementById('mala-modal').style.display = 'none'; }
function advanceMala() { malaCount = (malaCount + 1) % 109; if(malaCount === 0) malaCount = 1; document.getElementById('hud-mala').innerText = malaCount; document.getElementById('modal-mala-val').innerText = malaCount; playWoodfishSound(); }


// =========================================================================
// TÍNH NĂNG NHÌN XUYÊN THẦU: LÀM MỜ VẬT THỂ (BÀN, GHẾ, TƯỜNG...) CHẮN TRƯỚC MẶT CAMERA
// =========================================================================

