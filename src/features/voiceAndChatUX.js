// =========================================================================
// Voice Push-to-Talk (Phím T) & Chat Timestamps / Anti-Spam Guard
// ES Module: src/features/voiceAndChatUX.js
// =========================================================================

let pttEnabled = false;
let pttHolding = false;
let lastChatSendAt = 0;

function updatePttButtonUI() {
    const btn = document.getElementById('btn-ptt-mode');
    if (btn) {
        btn.textContent = pttEnabled ? '🎙️ Push-to-Talk (Phím T): Bật' : '🎙️ Push-to-Talk: Tắt';
    }
}

export function togglePushToTalkMode() {
    pttEnabled = !pttEnabled;
    pttHolding = false;
    updatePttButtonUI();
    try { localStorage.setItem('wzc_pttEnabled', pttEnabled ? '1' : '0'); } catch (e) {}
    if (typeof window.showToast === 'function') {
        window.showToast(pttEnabled
            ? '🎙️ Đã bật Push-to-Talk: Nhấn giữ phím [T] để nói, thả ra để tắt micro!'
            : '🎙️ Đã tắt chế độ Push-to-Talk');
    }
}

export function initVoiceAndChatUX() {
    try {
        pttEnabled = localStorage.getItem('wzc_pttEnabled') === '1';
    } catch (e) {}
    updatePttButtonUI();

    // Push-to-Talk với phím T
    window.addEventListener('keydown', (e) => {
        if (!pttEnabled || pttHolding || e.repeat || !window.inRoomView) return;
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
        if (e.key.toLowerCase() === 't') {
            pttHolding = true;
            if (!window.isMicOn && typeof window.toggleHardwareMicrophone === 'function') {
                window.toggleHardwareMicrophone();
            }
        }
    });

    const releasePtt = () => {
        if (!pttHolding) return;
        pttHolding = false;
        if (window.isMicOn && typeof window.toggleHardwareMicrophone === 'function') {
            window.toggleHardwareMicrophone();
        }
    };
    window.addEventListener('keyup', (e) => {
        if (e.key.toLowerCase() === 't') releasePtt();
    });
    window.addEventListener('blur', releasePtt);

    // Bổ sung dấu thời gian [HH:MM] và chống spam chat (tối đa 1 tin / 400ms)
    if (typeof window.appendChatHistory === 'function') {
        const origAppend = window.appendChatHistory;
        window.appendChatHistory = function (name, text, isMe) {
            if (isMe) {
                const now = Date.now();
                if (now - lastChatSendAt < 400) return;
                lastChatSendAt = now;
            }
            origAppend.call(this, name, text, isMe);
            const hist = document.getElementById('chat-history');
            const last = hist && hist.lastElementChild;
            if (last) {
                const d = new Date();
                const hh = String(d.getHours()).padStart(2, '0');
                const mm = String(d.getMinutes()).padStart(2, '0');
                const ts = document.createElement('span');
                ts.style.cssText = 'font-size:0.64rem; color:#64748b; margin-right:5px;';
                ts.textContent = `[${hh}:${mm}]`;
                last.insertBefore(ts, last.firstChild);
            }
        };
    }
}
