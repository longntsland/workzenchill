# WorkZenChill 3D — Đi Chùa Sau Những Giờ Họp Căng Thẳng

Ứng dụng web 3D đa không gian thời gian thực (*PAGODA, HELL/Phòng họp, Hội trường, CINEMA, BAR*) viết bằng Three.js, CSS3DRenderer, MQTT, WebRTC và PDF.js.

- **Trang web trực tuyến (GitHub Pages)**: https://longntsland.github.io/workzenchill/

## Cấu trúc thư mục

```text
workzenchill/
├── index.html                          # Bản đa module chuẩn (~14 KB, không nhúng base64)
├── final 1.html                        # Bản đơn tệp đã được vá đầy đủ lỗi P0/P1/P2
├── package.json
├── styles/
│   └── main.css                        # CSS tách riêng
├── assets/thumbs/
│   ├── meeting-room.jpg                # Ảnh trích xuất từ base64
│   └── auditorium.jpg                  # Ảnh trích xuất từ base64
└── src/
    ├── core/state.js                   # Trạng thái lõi, hằng số, hàm dispose GPU & cầu nối ES Module
    ├── audio/audioManager.js           # Web Audio, nhạc nền Chùa 1 nguồn + fallback, SFX
    ├── avatar/humanoid.js              # Rig nhân vật 3D, màu áo, bảng tên, dải lụa in-place & 7 điệu nhảy
    ├── network/realtime.js             # MQTT pool, WebRTC mesh, Voice relay & Micro
    ├── worlds/templeWorld.js           # Không gian Chùa 3D (mái cong, hồ sen, cá Koi, Chánh điện)
    ├── worlds/meetingRooms.js          # 4 phòng họp 3D (HELL, Hội trường, Cinema, Bar)
    ├── media/mediaManager.js           # YouTube sync, Google Drive, PDF.js, Video thiết bị & Screen Share
    ├── ui/hudAndControls.js            # Sảnh, HUD, Chat chống XSS, Joystick đa điểm & Docks
    ├── engine/engine.js                # WebGL/CSS3D engine, làm mờ vật cản & vòng lặp render
    ├── main.js                         # ES Module điều phối tính năng mở rộng
    └── features/
        ├── templeEnhancements.js       # Tia nắng God Rays & Thả Đèn Hoa Đăng cầu an
        ├── graphicsQuality.js          # Chế độ đồ họa Cao / Trung bình / Thấp (lưu localStorage)
        ├── templePersistence.js        # Lưu hồ sơ & công đức Chùa (lạy Phật, lần hạt, gõ mõ, chuông, hoa đăng)
        └── voiceAndChatUX.js           # Push-to-Talk (phím T) & dấu thời gian / chống spam Chat
```

## Cách chạy trên máy (Local)

Mở terminal tại thư mục `/Volumes/Data/workzenchill` và chạy:

```bash
npm run dev
# hoặc: python3 -m http.server 8080
```

Sau đó mở trình duyệt tại `http://localhost:8080/` (nên chạy qua `http://localhost` thay vì mở trực tiếp `file://` để ES Modules, YouTube IFrame API và WebRTC hoạt động đầy đủ).
