// =========================================================================
// Web Audio, Temple Mantra & SFX Manager
// Module: src/audio/audioManager.js
// =========================================================================

// ================= HỆ THỐNG ÂM THANH =================
let audioCtx = null, isAudioMuted = false, templeGain = null, templeOscs = [], meetingGain = null, voiceGain = null, officeNoiseNode = null;
function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    templeGain = audioCtx.createGain(); 
    templeGain.gain.setValueAtTime(0.45, audioCtx.currentTime); 
    templeGain.connect(audioCtx.destination);

    meetingGain = audioCtx.createGain(); 
    meetingGain.gain.setValueAtTime(0.28, audioCtx.currentTime); 
    meetingGain.connect(audioCtx.destination);

    // Kênh khuếch đại giọng nói đàm thoại riêng biệt (luôn rõ tiếng ở mọi khu vực và không bị nhỏ như tiếng ồn nền)
    voiceGain = audioCtx.createGain();
    voiceGain.gain.setValueAtTime(1.35, audioCtx.currentTime);
    voiceGain.connect(audioCtx.destination);

    syncAudioToCurrentWorld();
}
function syncAudioToCurrentWorld() {
    // Đồng bộ trạng thái tắt/bật loa cho toàn bộ thẻ <audio> WebRTC của các máy khác
    document.querySelectorAll('audio[id^="audio_stream_"]').forEach(aEl => {
        aEl.muted = isAudioMuted;
        if (!isAudioMuted && aEl.paused) {
            aEl.play().catch(() => {});
        }
    });
    if (!audioCtx) return;
    if (voiceGain) {
        voiceGain.gain.setTargetAtTime(isAudioMuted ? 0.0001 : 1.35, audioCtx.currentTime, 0.05);
    }
    if (isAudioMuted) {
        if (templeGain) templeGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.1);
        if (meetingGain) meetingGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.1);
        stopTempleMantraAudio();
        stopOfficeAmbience();
        return;
    }
    if (currentMode === 'temple') {
        if (meetingGain) meetingGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.2);
        if (templeGain) templeGain.gain.setTargetAtTime(0.45, audioCtx.currentTime, 0.3);
        startTempleDrone(); stopOfficeAmbience();
    } else {
        if (templeGain) templeGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.2);
        if (meetingGain) meetingGain.gain.setTargetAtTime(0.28, audioCtx.currentTime, 0.3);
        stopTempleDrone(); startOfficeAmbience();
    }
}
function toggleSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    isAudioMuted = !isAudioMuted;
    renderDockButtons();
    syncAudioToCurrentWorld();
}
// =========================================================================
// PHÁT BÀI HÁT: "OM AMI DEWA HRI" (https://youtu.be/0ZaP9SCO72s) VÀ LẶP LẠI LIÊN TỤC
// =========================================================================
const TEMPLE_MANTRA_YT_ID = '0ZaP9SCO72s'; // Link: https://youtu.be/0ZaP9SCO72s?si=Bp6ZvcyHe0Bt6vT7
let isMantraPlaying = false;
let mantraStepTimeout = null;
let mantraAudioEl = null;
let isTempleMantraCollapsed = false;

function toggleTempleMantraCollapse() {
    isTempleMantraCollapsed = !isTempleMantraCollapsed;
    const wrap = document.getElementById('temple-mantra-media-wrap');
    const info = document.getElementById('temple-mantra-info');
    const btn = document.getElementById('temple-mantra-toggle-btn');
    if (wrap) wrap.style.display = isTempleMantraCollapsed ? 'none' : 'block';
    if (info) info.style.display = isTempleMantraCollapsed ? 'none' : 'flex';
    if (btn) btn.innerText = isTempleMantraCollapsed ? 'Mở rộng ▸' : 'Thu gọn ▾';
}

function startTempleDrone() {
    startTempleMantraAudio();
}
function stopTempleDrone() {
    stopTempleMantraAudio();
}

function startTempleMantraAudio() {
    if (currentMode !== 'temple' || isAudioMuted) return;
    // Chỉ phát 1 nguồn nhạc chính (MP3), chỉ fallback sang Web Audio tổng hợp nếu MP3 không phát được (tránh phát chồng 3 nguồn)
    if (!mantraAudioEl) {
        mantraAudioEl = document.getElementById('temple-chant-player');
    }
    if (mantraAudioEl) {
        mantraAudioEl.muted = false;
        mantraAudioEl.volume = 0.55;
        const p = mantraAudioEl.play();
        if (p && typeof p.then === 'function') {
            p.then(() => {
                stopProceduralOmAmiDewaHri();
            }).catch(() => {
                startProceduralOmAmiDewaHri();
            });
        }
    } else {
        startProceduralOmAmiDewaHri();
    }
}

function stopTempleMantraAudio() {
    const mantraBox = document.getElementById('temple-mantra-box');
    if (mantraBox) {
        mantraBox.style.display = 'none';
        const ifr = document.getElementById('temple-yt-iframe');
        if (ifr) ifr.src = '';
    }
    if (mantraAudioEl) {
        try { mantraAudioEl.pause(); } catch(e){}
    }
    stopProceduralOmAmiDewaHri();
}

function startProceduralOmAmiDewaHri() {
    if (isMantraPlaying || !audioCtx || isAudioMuted) return;
    isMantraPlaying = true;
    scheduleNextMantraCycle();
}

function stopProceduralOmAmiDewaHri() {
    isMantraPlaying = false;
    if (mantraStepTimeout) {
        clearTimeout(mantraStepTimeout);
        mantraStepTimeout = null;
    }
    templeOscs.forEach(o => { try { o.stop(); o.disconnect(); } catch(e){} });
    templeOscs = [];
}

// Chu kỳ xướng tụng Thần Chú Om Ami Dewa Hri ngân vang thanh tịnh
function scheduleNextMantraCycle() {
    if (!isMantraPlaying || currentMode !== 'temple' || isAudioMuted || !audioCtx) {
        isMantraPlaying = false;
        return;
    }

    const now = audioCtx.currentTime;
    // 6 Âm tiết thần chú Phật A Di Đà (Om - A - Mi - De - Wa - Hri)
    // 1. "OM" (C4: 261.63Hz + C3: 130.81Hz)
    playMantraSyllable(261.63, 130.81, 2.1, now, 0.40);
    // 2. "A" (D4: 293.66Hz)
    playMantraSyllable(293.66, 146.83, 1.3, now + 2.0, 0.35);
    // 3. "MI" (E4: 329.63Hz)
    playMantraSyllable(329.63, 164.81, 1.7, now + 3.2, 0.38);
    // 4. "DE" (G4: 392.00Hz)
    playMantraSyllable(392.00, 196.00, 1.5, now + 4.8, 0.36);
    // 5. "WA" (A4: 440.00Hz)
    playMantraSyllable(440.00, 220.00, 1.7, now + 6.2, 0.38);
    // 6. "HRI" (E4: 329.63Hz lượn về C4: 261.63Hz với tiếng chuông xoay ngân nga)
    playMantraHriSyllable(now + 7.8);

    mantraStepTimeout = setTimeout(() => {
        scheduleNextMantraCycle();
    }, 11500);
}

function playMantraSyllable(f1, f2, dur, time, vol) {
    if (!audioCtx || !templeGain) return;
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc1.type = 'sine'; osc1.frequency.setValueAtTime(f1, time);
    osc2.type = 'triangle'; osc2.frequency.setValueAtTime(f2, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(vol * 0.32, time + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(gain); osc2.connect(gain);
    gain.connect(templeGain);

    templeOscs.push(osc1, osc2);
    osc1.onended = () => { templeOscs = templeOscs.filter(o => o !== osc1); };
    osc2.onended = () => { templeOscs = templeOscs.filter(o => o !== osc2); };
    osc1.start(time); osc1.stop(time + dur);
    osc2.start(time); osc2.stop(time + dur);
}

function playMantraHriSyllable(time) {
    if (!audioCtx || !templeGain) return;
    const dur = 3.4;
    const osc = audioCtx.createOscillator();
    const oscSub = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(329.63, time);
    osc.frequency.exponentialRampToValueAtTime(261.63, time + 1.8);

    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(130.81, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.38, time + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain); oscSub.connect(gain);
    gain.connect(templeGain);

    templeOscs.push(osc, oscSub);
    osc.onended = () => { templeOscs = templeOscs.filter(o => o !== osc); };
    oscSub.onended = () => { templeOscs = templeOscs.filter(o => o !== oscSub); };
    osc.start(time); osc.stop(time + dur);
    oscSub.start(time); oscSub.stop(time + dur);
}
function playBellSound() {
    if (!audioCtx || currentMode !== 'temple' || isAudioMuted) return;
    const now = audioCtx.currentTime;
    [216, 432, 648, 864].forEach((f, i) => {
        const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle'; osc.frequency.value = f;
        gain.gain.setValueAtTime(0.85 / (i + 1), now); gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.5 - i * 0.4);
        osc.connect(gain); gain.connect(templeGain); osc.start(now); osc.stop(now + 4.5);
    });
}
function playWoodfishSound() {
    if (!audioCtx || currentMode !== 'temple' || isAudioMuted) return;
    const now = audioCtx.currentTime; const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
    osc.frequency.setValueAtTime(540, now); osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
    gain.gain.setValueAtTime(0.85, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain); gain.connect(templeGain); osc.start(now); osc.stop(now + 0.14);
}
function startOfficeAmbience() {
    if (officeNoiseNode) return;
    try {
        const bufferSize = audioCtx.sampleRate * 2; const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0); for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.012;
        officeNoiseNode = audioCtx.createBufferSource(); officeNoiseNode.buffer = buffer; officeNoiseNode.loop = true;
        const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 320;
        officeNoiseNode.connect(filter); filter.connect(meetingGain); officeNoiseNode.start();
    } catch(e) {}
}
function stopOfficeAmbience() { if (officeNoiseNode) { try { officeNoiseNode.stop(); } catch(e){} officeNoiseNode = null; } }
function playMeetingSlideSound() {
    if (!audioCtx || currentMode !== 'meeting' || isAudioMuted) return;
    const now = audioCtx.currentTime; const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
    osc.frequency.setValueAtTime(700, now); osc.frequency.exponentialRampToValueAtTime(300, now + 0.1);
    gain.gain.setValueAtTime(0.2, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain); gain.connect(meetingGain); osc.start(now); osc.stop(now + 0.1);
}


