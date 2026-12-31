// =========================================================================
// Three.js + CSS3D Engine, Occlusion Fading & Main Render Loop
// Module: src/engine/engine.js
// =========================================================================

function initEngine() {
    const container = document.getElementById('webgl-canvas-container');
    scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x0c0a09, 0.025);
    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 1000);
    clock = new THREE.Clock();

    // Khởi tạo CSS3DRenderer gắn vào #css3d-layer (nằm dưới WebGL canvas đúng kiến trúc .ledlayer của web concert)
    const cssMount = document.getElementById('css3d-layer');
    const tvDomBox = document.getElementById('tv-youtube-container');
    cssScene = new THREE.Scene();
    cssRenderer = new THREE.CSS3DRenderer();
    cssRenderer.setSize(window.innerWidth, window.innerHeight);
    cssRenderer.domElement.style.position = 'absolute';
    cssRenderer.domElement.style.top = '0';
    cssRenderer.domElement.style.left = '0';
    cssRenderer.domElement.style.pointerEvents = 'none';
    cssMount.innerHTML = '';
    cssMount.appendChild(cssRenderer.domElement);

    cssScreenObj = new THREE.CSS3DObject(tvDomBox);
    cssScreenObj.position.set(TV_POS.x, TV_POS.y, TV_POS.z);
    cssScreenObj.scale.setScalar(TV_W / LED_IFRAME_W);
    cssScene.add(cssScreenObj);
    cssRenderer.render(cssScene, camera);

    // WebGLRenderer nằm đè lên trên với alpha: true, stencil: true để tấm this.hole (THREE.NoBlending) đục lỗ xuyên xuống lớp CSS3D
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x090d16, 1);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Tone mapping chuẩn điện ảnh: Khắc phục triệt để hiện tượng chói lóa, cháy sáng màu trắng
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    container.appendChild(renderer.domElement);

    templeWorldGroup = new THREE.Group(); meetingWorldGroup = new THREE.Group();
    scene.add(templeWorldGroup); scene.add(meetingWorldGroup);

    buildCommonLighting(); buildTempleEnvironment(); buildMeetingRoomStatic(); rebuildDynamicMeeting();

    playerRig = createArticulatedHumanoid({
        avatarType: playerAvatarType,
        shirtColor: playerShirtColor, pantsColor: 0x1e293b,
        isPlayer: true, labelName: playerName, labelRole: playerRole
    });
    playerRig.root.position.copy(charState.pos); scene.add(playerRig.root);

    initRealtimeInternetNetwork();
    initYouTubeSync();
    setupChatUI();
    setupEventListeners(container);
    setupVirtualJoystick();
    checkInviteLinkSession();
    animate();
}

function buildCommonLighting() {
    // Ánh sáng chung dịu nhẹ, mở rộng vùng shadow camera cho cả hội trường & sân chùa
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x334155, 0.45); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff8ee, 0.80); sun.position.set(12, 22, 16);
    sun.castShadow = true; sun.shadow.mapSize.width = 2048; sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 90;
    sun.shadow.camera.left = -28; sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
}


function updateCameraOcclusionFading() {
    if (!inRoomView) return;

    // Nếu đang ở góc nhìn thứ 1 POV, camera ở vị trí mắt nhân vật nên khôi phục hết vật thể
    if (cameraViewMode !== '3rd') {
        if (occludedMeshesMap.size > 0) {
            occludedMeshesMap.forEach((orig, mesh) => restoreOccludedMaterial(mesh, orig));
            occludedMeshesMap.clear();
        }
        return;
    }

    _occCharTarget.set(charState.pos.x, charState.pos.y + charState.jumpY + 1.40, charState.pos.z);
    const camPos = camera.position;
    _occRayDir.subVectors(_occCharTarget, camPos);
    const rayDist = _occRayDir.length();

    if (rayDist < 0.25) return;
    _occRayDir.multiplyScalar(1 / rayDist);

    occlusionRaycaster.set(camPos, _occRayDir);
    occlusionRaycaster.near = 0.15;
    occlusionRaycaster.far = Math.max(0.1, rayDist - 0.25);

    const targetGroup = (currentMode === 'meeting') ? dynamicMeetingGroup : ((currentMode === 'temple') ? templeWorldGroup : null);
    if (!targetGroup) return;

    const hits = occlusionRaycaster.intersectObject(targetGroup, true);
    _occHitSet.clear();

    for (let h = 0; h < hits.length; h++) {
        const obj = hits[h].object;
        if (!obj.isMesh || !obj.material) continue;
        if (obj === screenDisplayMesh || obj === tvHoleMesh) continue;
        if (obj.userData && obj.userData.isScreen) continue;
        if (meetingWalkables.includes(obj) || templeWalkables.includes(obj)) continue;
        if (!occludedMeshesMap.has(obj) && (Array.isArray(obj.material) ? obj.material.some(m => m.transparent) : obj.material.transparent)) continue;

        _occHitSet.add(obj);

        if (!occludedMeshesMap.has(obj)) {
            if (!obj.userData.hasClonedMat) {
                obj.material = Array.isArray(obj.material) ? obj.material.map(m => m.clone()) : obj.material.clone();
                obj.userData.hasClonedMat = true;
            }
            const activeMat = obj.material;
            if (Array.isArray(activeMat)) {
                occludedMeshesMap.set(obj, {
                    opacity: activeMat.map(m => m.opacity),
                    transparent: activeMat.map(m => m.transparent),
                    depthWrite: activeMat.map(m => m.depthWrite)
                });
                activeMat.forEach(m => {
                    const changed = !m.transparent;
                    m.transparent = true;
                    m.opacity = Math.min(m.opacity, 0.20);
                    m.depthWrite = false;
                    if (changed) m.needsUpdate = true;
                });
            } else {
                occludedMeshesMap.set(obj, {
                    opacity: activeMat.opacity,
                    transparent: activeMat.transparent,
                    depthWrite: activeMat.depthWrite
                });
                const changed = !activeMat.transparent;
                activeMat.transparent = true;
                activeMat.opacity = 0.20;
                activeMat.depthWrite = false;
                if (changed) activeMat.needsUpdate = true;
            }
        }
    }

    // Khôi phục vật thể đã không còn chắn tầm nhìn camera
    occludedMeshesMap.forEach((orig, mesh) => {
        if (!_occHitSet.has(mesh)) {
            restoreOccludedMaterial(mesh, orig);
            occludedMeshesMap.delete(mesh);
        }
    });
}

// ================= VÒNG LẶP RENDER (ANIMATE) =================
function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    let targetY = 0;
    if (charState.action !== 'SIT') {
        _groundRayOrigin.set(charState.pos.x, 10, charState.pos.z);
        raycaster.set(_groundRayOrigin, _groundRayDown);
        const hits = raycaster.intersectObjects(currentMode === 'temple' ? templeWalkables : meetingWalkables, true);
        if (hits.length > 0) targetY = hits[0].point.y;
        const groundAlpha = 1 - Math.exp(-16 * delta);
        charState.pos.y += (targetY - charState.pos.y) * groundAlpha;
    }

    let moveX = joyVecX, moveZ = joyVecY;
    if (keys.w) moveZ -= 1; if (keys.s) moveZ += 1; if (keys.a) moveX -= 1; if (keys.d) moveX += 1;
    const moveMag = Math.min(1, Math.hypot(moveX, moveZ)), isMovingInput = (moveMag > 0.08);

    if (charState.action === 'SIT' && isMovingInput) handleMeetingAction('sit');
    if (charState.action === 'MEDITATE' && isMovingInput) {
        charState.action = 'WALK';
        if (playerRig && playerRig.halo) playerRig.halo.material.opacity = 0;
        resetStandingPose(playerRig);
    }
    if (charState.action === 'DANCE' && isMovingInput) {
        charState.action = 'WALK';
        charState.dance = 'none';
        resetStandingPose(playerRig);
        renderDockButtons();
    }

    // Vật lý nhảy bật lên (Jump Physics)
    if (charState.jumpY > 0 || charState.jumpVel > 0) {
        charState.jumpY += charState.jumpVel * delta;
        charState.jumpVel -= 16.5 * delta;
        if (charState.jumpY <= 0) {
            charState.jumpY = 0;
            charState.jumpVel = 0;
        }
    }

    if (charState.action === 'IDLE' || charState.action === 'WALK') {
        if (isMovingInput) {
            charState.action = 'WALK';
            charState.isRunning = !!keys.shift;
            setRigPropVisible(playerRig, 'none');

            const targetAngle = camYaw + Math.atan2(moveX, moveZ);
            // Xoay hướng nhân vật mượt mà theo góc ngắn nhất + nghiêng thân nhẹ khi rẽ
            let angleDiff = targetAngle - charState.rotY;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            const turnAlpha = 1 - Math.exp(-13 * delta);
            charState.rotY += angleDiff * turnAlpha;
            const targetBank = Math.max(-0.22, Math.min(0.22, -angleDiff * 0.35));
            charState.turnBank += (targetBank - (charState.turnBank || 0)) * (1 - Math.exp(-10 * delta));

            const curSpeed = charState.isRunning ? (charState.sprintSpeed || 8.0) : charState.speed;
            const stepDist = curSpeed * moveMag * delta;
            const candX = charState.pos.x + Math.sin(targetAngle) * stepDist;
            const candZ = charState.pos.z + Math.cos(targetAngle) * stepDist;

            if (currentMode === 'meeting') {
                if (currentRoomType === 'auditorium') {
                    charState.pos.x = Math.max(-14.6, Math.min(14.6, candX));
                    charState.pos.z = Math.max(-10.2, Math.min(22.0, candZ));
                } else if (currentRoomType === 'cinema') {
                    charState.pos.x = Math.max(-10.8, Math.min(10.8, candX));
                    charState.pos.z = Math.max(-9.0, Math.min(16.8, candZ));
                } else if (currentRoomType === 'music_lounge') {
                    charState.pos.x = Math.max(-12.5, Math.min(12.5, candX));
                    charState.pos.z = Math.max(-9.2, Math.min(19.5, candZ));
                } else {
                    const sidePairs = Math.max(2, Math.min(9, Math.ceil(participantCount / 2)));
                    const tableZLen = Math.min(13.2, Math.max(4.5, sidePairs * 1.38 + 1.0));
                    const tMinZ = 0.2 - tableZLen / 2 - 0.25;
                    const tMaxZ = 0.2 + tableZLen / 2 + 0.25;
                    const clampedX = Math.max(-8.8, Math.min(8.8, candX));
                    const clampedZ = Math.max(-6.8, Math.min(13.0, candZ));
                    const collidesTable = (x, z) => (Math.abs(x) < 1.55 && z > tMinZ && z < tMaxZ);
                    if (!collidesTable(clampedX, charState.pos.z)) charState.pos.x = clampedX;
                    if (!collidesTable(charState.pos.x, clampedZ)) charState.pos.z = clampedZ;
                }
            } else {
                charState.pos.x = Math.max(-32, Math.min(32, candX));
                charState.pos.z = Math.max(-22, Math.min(48, candZ));
            }

            applyWalkRunPoseToRig(playerRig, elapsed, delta, moveMag, charState.isRunning, charState.turnBank, isHandRaised);
            broadcastMyState();
        } else {
            charState.action = 'IDLE';
            charState.isRunning = false;
            charState.turnBank = (charState.turnBank || 0) * (1 - Math.exp(-10 * delta));
            applyIdlePoseToRig(playerRig, elapsed, delta, isHandRaised);
            broadcastMyState();
        }
    } else if (charState.action === 'SIT') {
        charState.isRunning = false;
        applySittingPoseToRig(playerRig, elapsed, delta, isHandRaised);
    } else if (charState.action === 'MEDITATE') {
        charState.isRunning = false;
        applyMeditatePoseToRig(playerRig, elapsed, delta);
    } else if (charState.action === 'DANCE' && charState.dance !== 'none') {
        charState.isRunning = false;
        applyDanceAnimationToRig(playerRig, charState.dance, elapsed, delta);
        broadcastMyState();
    }

    if (charState.action === 'BOW') {
        charState.actionTimer += delta / 3.4; // chu kỳ 3.4 giây trang nghiêm
        if (charState.actionTimer < 1.0) {
            applyBowPoseToRig(playerRig, charState.actionTimer, elapsed, delta);
        } else {
            charState.action = 'IDLE';
            charState.actionTimer = 0;
            resetStandingPose(playerRig);
        }
    } else if (charState.action === 'GASSHO') {
        charState.actionTimer += delta / 2.2;
        if (charState.actionTimer < 1.0) {
            applyGasshoPoseToRig(playerRig, charState.actionTimer, elapsed, delta);
        } else {
            charState.action = 'IDLE';
            charState.actionTimer = 0;
            resetStandingPose(playerRig);
        }
    }

    // Tư thế bật nhảy trên không
    if (charState.jumpY > 0.02) {
        applyJumpOverlay(playerRig, charState.jumpY, charState.jumpVel, delta);
    }

    playerRig.root.position.set(charState.pos.x, charState.pos.y + charState.jumpY, charState.pos.z);
    if (cameraViewMode === '1st' && !isMovingInput && charState.action !== 'SIT') {
        charState.rotY = camYaw + Math.PI;
    }
    playerRig.root.rotation.y = charState.rotY;

    // Xử lý Micro & Nhận diện nói (tái sử dụng Uint8Array thay vì cấp phát mỗi frame)
    if (isMicOn && micAnalyser) {
        if (!_micFreqBuffer || _micFreqBuffer.length !== micAnalyser.frequencyBinCount) {
            _micFreqBuffer = new Uint8Array(micAnalyser.frequencyBinCount);
        }
        micAnalyser.getByteFrequencyData(_micFreqBuffer);
        let sum = 0;
        for (let i = 0; i < _micFreqBuffer.length; i++) sum += _micFreqBuffer[i];
        micVolume = sum / _micFreqBuffer.length;

        const isSpeaking = micVolume > 15;
        if (playerRig.micRing) {
            playerRig.micRing.visible = true;
            const scale = 1.0 + (micVolume / 128.0) * 1.4;
            playerRig.micRing.scale.set(scale, scale, 1);
        }
        const myCamBox = document.getElementById('my-cam-box');
        if (myCamBox) {
            myCamBox.classList.toggle('speaking', isSpeaking);
        }
    } else if (playerRig && playerRig.micRing) {
        playerRig.micRing.visible = false;
    }

    const now = Date.now();
    let hasHostDisconnected = false;
    const peerAlpha = 1 - Math.exp(-14 * delta);
    Object.keys(remotePlayers).forEach(id => {
        const rp = remotePlayers[id];
        if (now - rp.lastSeen > 16000) {
            if (rp.role === 'host') hasHostDisconnected = true;
            const leftName = rp.name;
            removeRemotePlayer(id);
            updatePeerCountUI(); rebuildSidebarParticipants();
            showToast(`🚪 ${leftName} đã rời phòng`);
            return;
        }
        const distToTarget = rp.rig.root.position.distanceTo(rp.targetPos);
        rp.rig.root.position.lerp(rp.targetPos, peerAlpha);
        rp.rig.root.rotation.y = dampAngle(rp.rig.root.rotation.y, rp.rotY, peerAlpha);
        rp.rig.root.visible = (rp.mode === currentMode);

        if (rp.action === 'SIT') {
            applySittingPoseToRig(rp.rig, elapsed, delta, !!rp.handRaised);
        } else if (rp.action === 'DANCE' && rp.dance && rp.dance !== 'none') {
            applyDanceAnimationToRig(rp.rig, rp.dance, elapsed, delta);
        } else if (rp.action === 'MEDITATE') {
            applyMeditatePoseToRig(rp.rig, elapsed, delta);
        } else if (rp.action === 'BOW') {
            applyBowPoseToRig(rp.rig, (elapsed * 0.3) % 1.0, elapsed, delta);
        } else if (rp.action === 'GASSHO') {
            applyGasshoPoseToRig(rp.rig, 0.5, elapsed, delta);
        } else if (rp.action === 'WALK' || distToTarget > 0.04) {
            applyWalkRunPoseToRig(rp.rig, elapsed, delta, Math.min(1, Math.max(0.5, distToTarget * 3)), !!rp.isRunning, 0, !!rp.handRaised);
        } else {
            applyIdlePoseToRig(rp.rig, elapsed, delta, !!rp.handRaised);
        }
    });

    if (hasHostDisconnected) {
        handleHostSuccessionCheck();
    }

    // HỆ THỐNG 2 GÓC NHÌN CAMERA (Căn chuẩn tầm mắt linh vật Zen & Chill ~1.42m)
    if (cameraViewMode === '1st') {
        if (playerRig.firstPersonHideList) {
            playerRig.firstPersonHideList.forEach(part => { part.visible = false; });
        }
        if (playerRig.chatBubble) playerRig.chatBubble.visible = false;

        const eyeH = (charState.action === 'SIT') ? 1.10 : (charState.action === 'MEDITATE' ? 0.86 : 1.19);
        const forwardOffsetX = -Math.sin(camYaw) * 0.14;
        const forwardOffsetZ = -Math.cos(camYaw) * 0.14;
        const eyeX = charState.pos.x + forwardOffsetX;
        const eyeY = charState.pos.y + charState.jumpY + eyeH;
        const eyeZ = charState.pos.z + forwardOffsetZ;

        camera.position.set(eyeX, eyeY, eyeZ);
        const lookDirX = eyeX - Math.sin(camYaw) * Math.cos(camPitch) * 12;
        const lookDirY = eyeY - Math.sin(camPitch) * 12;
        const lookDirZ = eyeZ - Math.cos(camYaw) * Math.cos(camPitch) * 12;
        camera.lookAt(lookDirX, lookDirY, lookDirZ);
    } else {
        if (playerRig.firstPersonHideList) {
            playerRig.firstPersonHideList.forEach(part => { part.visible = true; });
        }
        if (playerRig.chatBubble) playerRig.chatBubble.visible = !!playerRig.chatBubbleActive;

        const targetLookX = charState.pos.x;
        const targetLookY = charState.pos.y + charState.jumpY + 1.15;
        const targetLookZ = charState.pos.z;

        const destX = charState.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
        const destY = Math.max(0.45, targetLookY + Math.sin(camPitch) * camDist);
        const destZ = charState.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
        _camDestVec.set(destX, destY, destZ);
        const camAlpha = 1 - Math.exp(-10 * delta);
        camera.position.lerp(_camDestVec, camAlpha);
        camera.lookAt(targetLookX, targetLookY - Math.sin(camPitch) * 1.1, targetLookZ);
    }

    // Tự động làm mờ vật thể chắn giữa Camera và Nhân vật để nhìn xuyên thấu
    updateCameraOcclusionFading();

    // Cập nhật khung hình Video thiết bị / Chia sẻ màn hình / Luồng WebRTC từ xa mượt mà
    if (inRoomView && currentMode === 'meeting') {
        if (playerRole === 'host' && currentScreenMode === 'device_video') {
            const nowMs = performance.now();
            if (nowMs - lastDeviceVideoDrawTime >= 24) {
                lastDeviceVideoDrawTime = nowMs;
                drawCurrentDeviceVideoFrameToScreen(true);
            }
        } else if (playerRole === 'host' && currentScreenMode === 'screen_share') {
            const projVid = document.getElementById('projector-video');
            drawVideoElementFitToScreen(projVid);
        } else if (hasActiveRemoteWebRTCVideo && (currentScreenMode === 'device_video' || currentScreenMode === 'screen_share')) {
            const remVid = document.getElementById('webrtc-remote-video');
            drawVideoElementFitToScreen(remVid);
        }
    }

    // Hiệu ứng đèn Moving Head / Laser quét theo nhịp & Quả cầu gương Disco xoay đổi màu trong Phòng Video Ca Nhạc
    if (inRoomView && currentMode === 'meeting' && currentRoomType === 'music_lounge') {
        if (musicStageLasers.length > 0) {
            musicStageLasers.forEach((ls) => {
                ls.pivot.rotation.z = Math.sin(elapsed * 1.8 + ls.phase) * 0.42;
                ls.pivot.rotation.x = 0.38 + Math.cos(elapsed * 1.4 + ls.phase) * 0.22;
            });
        }
        if (musicLoungeDiscoBall) {
            musicLoungeDiscoBall.rotation.y = elapsed * 1.25;
        }
        if (musicLoungeDiscoSparkles) {
            musicLoungeDiscoSparkles.material.size = 0.15 + Math.sin(elapsed * 12.0) * 0.04;
            musicLoungeDiscoSparkles.material.opacity = 0.92 + Math.sin(elapsed * 8.0) * 0.08;
        }
        if (musicLoungeDiscoCenterLight) {
            musicLoungeDiscoCenterLight.intensity = 3.2 + Math.sin(elapsed * 14.0) * 1.8 + Math.cos(elapsed * 21.0) * 0.9;
        }
        if (musicLoungeDiscoLights && musicLoungeDiscoLights.length > 0) {
            musicLoungeDiscoLights.forEach((spot, i) => {
                spot.color.setHSL((elapsed * 0.18 + i * 0.25) % 1.0, 1.0, 0.60);
                spot.target.position.x = Math.sin(elapsed * 1.5 + i * 1.57) * 1.4;
                spot.target.position.y = 5.3 + Math.cos(elapsed * 2.0 + i) * 0.5;
                spot.target.position.z = 2.5 + Math.cos(elapsed * 1.5 + i * 1.57) * 1.4;
            });
        }
    }

    const css3dVisible = syncTvScreenVisibility();
    renderer.render(scene, camera);

    // Video YouTube / Google Drive: render CSS3D không lặp lại syncTvScreenVisibility() lần 2
    if (css3dVisible && cssRenderer && cssScene) {
        cssRenderer.render(cssScene, camera);
    }

    if (templeWorldGroup.visible) {
        const smokeStep = 0.72 * delta;
        if (incenseParticles) {
            const pos = incenseParticles.geometry.attributes.position.array;
            for (let i = 1; i < pos.length; i += 3) {
                pos[i] += smokeStep;
                if (pos[i] > 5.8) pos[i] = 3.2;
            }
            incenseParticles.geometry.attributes.position.needsUpdate = true;
        }
        if (templeUrnSmokeParticles) {
            const uPos = templeUrnSmokeParticles.geometry.attributes.position.array;
            for (let i = 1; i < uPos.length; i += 3) {
                uPos[i] += smokeStep * 1.1;
                if (uPos[i] > 5.4) uPos[i] = 2.2;
            }
            templeUrnSmokeParticles.geometry.attributes.position.needsUpdate = true;
        }
        // Đàn cá Koi bơi lượn mềm mại dưới mặt nước hồ sen
        if (templeKoiList && templeKoiList.length > 0) {
            templeKoiList.forEach(koi => {
                const ang = elapsed * koi.speed * koi.dir + koi.phase;
                const nx = koi.cx + Math.cos(ang) * koi.r;
                const nz = koi.cz + Math.sin(ang) * (koi.r * 0.65);
                const dx = -Math.sin(ang) * koi.r * koi.dir;
                const dz = Math.cos(ang) * (koi.r * 0.65) * koi.dir;
                koi.mesh.position.set(nx, -0.02, nz);
                koi.mesh.rotation.y = Math.atan2(dx, dz);
                if (koi.tail) koi.tail.rotation.y = Math.sin(elapsed * 9.5 + koi.phase) * 0.35;
            });
        }
        // Cánh hoa đào & đốm sáng thiền rơi nhẹ trong gió
        if (templeFallingPetals) {
            const pArr = templeFallingPetals.geometry.attributes.position.array;
            const fallStep = 0.84 * delta;
            const driftStep = 0.48 * delta;
            for (let i = 0; i < pArr.length; i += 3) {
                pArr[i] += Math.sin(elapsed * 0.8 + i) * driftStep;
                pArr[i + 1] -= fallStep;
                if (pArr[i + 1] < 0.2) pArr[i + 1] = 14.0;
            }
            templeFallingPetals.geometry.attributes.position.needsUpdate = true;
        }
    }
    if (bellWaveRing && bellWaveRing.material.opacity > 0.01) {
        bellWaveRing.scale.x += 3.6 * delta;
        bellWaveRing.scale.y += 3.6 * delta;
        bellWaveRing.material.opacity *= Math.pow(0.95, delta * 60);
    }
}

document.addEventListener('click', (e) => {
    const clickedDockBtn = e.target.closest('#dock-media .dock-btn, #dock-dances .dock-btn, #dock-actions .dock-btn, #top-actions-menu .hud-btn');
    if (clickedDockBtn) {
        if (clickedDockBtn.getAttribute('data-keep-open') === '1') return;
        setTimeout(() => {
            autoCollapseMenusOnSelect();
        }, 10);
        return;
    }
    const topMenu = document.getElementById('top-actions-menu');
    const topBtn = document.getElementById('mobile-top-btn');
    if (topMenu && topBtn && !topMenu.contains(e.target) && !topBtn.contains(e.target) && mobileTopMenuOpen) {
        closeMobileTopMenu();
    }
});

window.onload = () => { initEngine(); };

