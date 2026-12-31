// =========================================================================
// 3D Pagoda / Temple Environment Builder
// Module: src/worlds/templeWorld.js
// =========================================================================

// ------------------ KHU CHÙA 3D ------------------
function buildTempleEnvironment() {
    // =========================================================================
    // CHÙA 3D (SƠN TỰ) - THIẾT KẾ Y HỆT PHỐI CẢNH RENDER
    // Chánh Điện Đại Hùng Bảo Điện, Mái 2 tầng ngói mũi hài, Lưỡng Long Chầu Nguyệt,
    // Đỉnh đồng & Hạc chầu, Bảo Tháp 7 tầng, Lầu Trống, Cổng Tam Quan, Hồ Sen cá Koi,
    // Cầu đá trắng, Lầu Lục Giác, Hòn Non Bộ, Cây Bồ Đề và Núi non Tràng An ngập tràn nắng vàng
    // =========================================================================
    templeKoiList = [];
    templeHaloRings = [];
    templeFallingPetals = null;

    // --- 1. TẠO TEXTURE PROCEDURAL CHÂN THỰC ---
    function createRoofTileTexture() {
        const c = document.createElement('canvas'); c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#7c2414'; ctx.fillRect(0, 0, 512, 512);
        const rows = 16, cols = 16;
        const rw = 512 / cols, rh = 512 / rows;
        for (let r = 0; r < rows; r++) {
            for (let col = 0; col < cols; col++) {
                const x = col * rw + (r % 2 === 0 ? 0 : rw / 2);
                const y = r * rh;
                const grad = ctx.createLinearGradient(x, y, x, y + rh);
                grad.addColorStop(0, '#5a180c');
                grad.addColorStop(0.55, '#8f2c19');
                grad.addColorStop(1, '#431108');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(x + rw / 2, y + rh * 0.4, rw * 0.48, 0, Math.PI, false);
                ctx.fill();
                ctx.strokeStyle = 'rgba(30, 8, 4, 0.55)';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 4);
        return tex;
    }

    function createBatTrangCourtyardTexture() {
        const c = document.createElement('canvas'); c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#8f3420'; ctx.fillRect(0, 0, 512, 512);
        const step = 64;
        for (let y = 0; y < 512; y += step) {
            for (let x = 0; x < 512; x += step) {
                const shade = ((x / step + y / step) % 2 === 0) ? '#9e3b24' : '#852f1b';
                ctx.fillStyle = shade;
                ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
                ctx.strokeStyle = '#4a1a0f';
                ctx.lineWidth = 3;
                ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(16, 16);
        return tex;
    }

    function createCarvedStoneTexture() {
        const c = document.createElement('canvas'); c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#64615b'; ctx.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 1800; i++) {
            ctx.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
            ctx.fillRect(Math.random() * 512, Math.random() * 512, 6, 6);
        }
        ctx.strokeStyle = '#44403c'; ctx.lineWidth = 4;
        for (let y = 0; y < 512; y += 64) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
            for (let x = (y % 128 === 0 ? 0 : 64); x < 512; x += 128) {
                ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 64); ctx.stroke();
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(8, 8);
        return tex;
    }

    function createHorizontalPlaqueTexture(titleText, subText) {
        const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#450a0a'; ctx.fillRect(0, 0, 1024, 256);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 16;
        ctx.strokeRect(12, 12, 1000, 232);
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4;
        ctx.strokeRect(26, 26, 972, 204);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '900 76px "Playfair Display", serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 12;
        ctx.fillText(titleText, 512, 112);
        if (subText) {
            ctx.fillStyle = '#fef08a';
            ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(subText, 512, 192);
        }
        return new THREE.CanvasTexture(c);
    }

    function createVerticalCoupletTexture(linesArr) {
        const c = document.createElement('canvas'); c.width = 128; c.height = 1024;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#450a0a'; ctx.fillRect(0, 0, 128, 1024);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, 116, 1012);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 40px "Playfair Display", serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const stepY = 900 / (linesArr.length + 1);
        linesArr.forEach((word, idx) => {
            ctx.fillText(word, 64, 62 + (idx + 1) * stepY);
        });
        return new THREE.CanvasTexture(c);
    }

    const roofTileTex = createRoofTileTexture();
    const courtyardTileTex = createBatTrangCourtyardTexture();
    const stoneTex = createCarvedStoneTexture();

    // --- 2. VẬT LIỆU KIẾN TRÚC & CẢNH QUAN ---
    // Tông màu tự nhiên trầm ấm, đá xanh cổ, gỗ lim sơn son sẫm - TRIỆT TIÊU HOÀN TOÀN HIỆN TƯỢNG CHÓI LÓA
    const darkIronwoodMat = new THREE.MeshStandardMaterial({ color: 0x3d170a, roughness: 0.62, metalness: 0.04 });
    const lacquerRedWoodMat = new THREE.MeshStandardMaterial({ color: 0x54180d, roughness: 0.58, metalness: 0.06 });
    const gildedGoldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.82 });
    const roofTileMat = new THREE.MeshStandardMaterial({ map: roofTileTex, roughness: 0.68, metalness: 0.03 });
    const stoneCarvedMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.78 });
    const greenBluestoneMat = new THREE.MeshStandardMaterial({ color: 0x485249, roughness: 0.75 });
    // Đá hoa cương xám nhạt tự nhiên (Ninh Bình / Thanh Hóa), không dùng trắng toát 100% gây chói lóa
    const whiteMarbleMat = new THREE.MeshStandardMaterial({ color: 0xa8a59e, roughness: 0.82, metalness: 0.0 });
    const courtyardBrickMat = new THREE.MeshStandardMaterial({ map: courtyardTileTex, roughness: 0.78 });
    const pagodaWoodFloorMat = new THREE.MeshStandardMaterial({ color: 0x3e1f11, roughness: 0.48 });
    const waterEmeraldMat = new THREE.MeshStandardMaterial({ color: 0x145a58, roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.90 });
    const lotusLeafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.65 });
    const lotusPinkMat = new THREE.MeshStandardMaterial({ color: 0xdb6b9f, roughness: 0.45 });
    const lotusWhiteMat = new THREE.MeshStandardMaterial({ color: 0xded8d0, roughness: 0.42 });
    const bronzeAntiqueMat = new THREE.MeshStandardMaterial({ color: 0x7c4013, roughness: 0.42, metalness: 0.80 });
    const redSilkLanternMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, emissive: 0x7f1d1d, emissiveIntensity: 0.50 });
    const warmFlameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false });
    const bambooGreenMat = new THREE.MeshStandardMaterial({ color: 0x155e2d, roughness: 0.55 });
    const foliageDarkGreenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.75 });
    const foliageVibrantMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.70 });
    // Tán hoa đào & hoa mai dịu nhẹ tự nhiên, không bị rực màu
    const blossomPinkMat = new THREE.MeshStandardMaterial({ color: 0xde95b0, roughness: 0.65 });
    const apricotYellowMat = new THREE.MeshStandardMaterial({ color: 0xcca02d, roughness: 0.60 });
    const barkBrownMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.88 });

    // Hàm tạo bộ mái chùa cong vút 4 mặt chi tiết (với ngói âm dương, bờ nóc, kìm nóc và 4 đầu đao rồng phượng cong vút)
    function buildDetailedCurvedPagodaRoof(width, length, height, addRidgeOrnament = true) {
        const roofGrp = new THREE.Group();
        // Xoay geometry 45° trước khi scale không đều để mái chữ nhật không bị méo thành hình thoi
        const coreConeGeo = new THREE.ConeGeometry(Math.SQRT1_2, height, 4);
        coreConeGeo.rotateY(Math.PI / 4);
        const coreCone = new THREE.Mesh(coreConeGeo, roofTileMat);
        coreCone.scale.set(width * 1.04, 1, length * 1.04);
        coreCone.position.y = height / 2;
        coreCone.castShadow = true;
        roofGrp.add(coreCone);

        const eaveT = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.24, length + 0.5), darkIronwoodMat);
        eaveT.position.y = 0.12;
        const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.62, 0.10, length + 0.62), gildedGoldMat);
        goldTrim.position.y = 0.18;
        roofGrp.add(eaveT, goldTrim);

        // Hệ đấu củng chạy dọc dưới diềm mái
        const stepX = 1.8;
        for (let bx = -width / 2 + 1.0; bx <= width / 2 - 1.0; bx += stepX) {
            [-length / 2 + 0.2, length / 2 - 0.2].forEach(bz => {
                const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 0.55), lacquerRedWoodMat);
                bracket.position.set(bx, -0.15, bz);
                roofGrp.add(bracket);
            });
        }

        // 4 Góc đầu đao cong vút nhiều nấc y hệt ảnh phối cảnh
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(c => {
            const cx = c[0] * (width / 2);
            const cz = c[1] * (length / 2);
            const angleY = Math.atan2(c[0], c[1]);
            const eaveCurve = new THREE.Group();
            eaveCurve.position.set(cx, 0.15, cz);
            eaveCurve.rotation.y = angleY;

            for (let seg = 0; seg < 6; seg++) {
                const segLen = 0.42;
                const segPiece = new THREE.Mesh(
                    new THREE.BoxGeometry(0.32 - seg * 0.04, 0.18 - seg * 0.02, segLen),
                    seg >= 3 ? gildedGoldMat : roofTileMat
                );
                const pitch = 0.22 + seg * 0.20;
                segPiece.position.set(0, Math.pow(seg, 1.55) * 0.11, seg * 0.32);
                segPiece.rotation.x = -pitch;
                eaveCurve.add(segPiece);
            }
            const tipFinial = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 8), gildedGoldMat);
            tipFinial.position.set(0, 1.15, 1.75);
            tipFinial.rotation.x = -0.25;
            eaveCurve.add(tipFinial);
            roofGrp.add(eaveCurve);
        });

        // Bờ nóc đắp Lưỡng Long Chầu Nguyệt (Twin dragons flanking dharma wheel)
        if (addRidgeOrnament) {
            const ridgeLen = width * 0.52;
            const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.38, 0.36), stoneCarvedMat);
            ridgeBeam.position.y = height - 0.12;
            const ridgeGoldLine = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen + 0.2, 0.12, 0.40), gildedGoldMat);
            ridgeGoldLine.position.y = height + 0.08;
            roofGrp.add(ridgeBeam, ridgeGoldLine);

            [-ridgeLen / 2, ridgeLen / 2].forEach(rx => {
                const kim = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 8), gildedGoldMat);
                kim.position.set(rx, height + 0.45, 0);
                kim.rotation.z = (rx < 0 ? 0.35 : -0.35);
                roofGrp.add(kim);
            });

            const dharmaWheel = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.06, 12, 24), gildedGoldMat);
            dharmaWheel.position.set(0, height + 0.65, 0);
            const pearlCore = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), warmFlameMat);
            pearlCore.position.set(0, height + 0.65, 0);
            roofGrp.add(dharmaWheel, pearlCore);
        }
        return roofGrp;
    }

    // --- 3. MẶT ĐẤT THẢM CỎ & SÂN GẠCH BÁT TRÀNG ĐỎ RỘNG LỚN ---
    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({ color: 0x1e361d, roughness: 0.90 }));
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.receiveShadow = true;
    templeWorldGroup.add(outerGround);
    templeWalkables.push(outerGround);

    // Sân gạch Bát Tràng đỏ rực rỡ y hệt phối cảnh
    const mainCourtyard = new THREE.Mesh(new THREE.BoxGeometry(46, 0.12, 28), courtyardBrickMat);
    mainCourtyard.position.set(0, 0.06, 6.0);
    mainCourtyard.receiveShadow = true;
    templeWorldGroup.add(mainCourtyard);
    templeWalkables.push(mainCourtyard);

    // --- 4. HỒ SEN NGỌC BÍCH, ĐÀN CÁ KOI, HOA SEN, LẦU LỤC GIÁC & HÒN NON BỘ ---
    const pondW = 42, pondL = 16, pondZ = 28.0;
    const pondWater = new THREE.Mesh(new THREE.BoxGeometry(pondW, 0.35, pondL), waterEmeraldMat);
    pondWater.position.set(0, -0.06, pondZ);
    templeWorldGroup.add(pondWater);

    // Bờ kè đá chạm bao quanh hồ sen
    [-pondW / 2 - 0.45, pondW / 2 + 0.45].forEach(x => {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, pondL + 1.8), whiteMarbleMat);
        rim.position.set(x, 0.22, pondZ);
        templeWorldGroup.add(rim);
    });
    [pondZ - pondL / 2 - 0.45, pondZ + pondL / 2 + 0.45].forEach(z => {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(pondW + 1.8, 0.55, 0.9), whiteMarbleMat);
        rim.position.set(0, 0.22, z);
        templeWorldGroup.add(rim);
    });

    // Lan can đá hoa cương trắng chạm búp sen ôm bờ hồ phía trước sân Chùa (như ảnh render)
    [-1, 1].forEach(side => {
        const rimRail = new THREE.Mesh(new THREE.BoxGeometry((pondW - 5.0) / 2, 0.65, 0.22), whiteMarbleMat);
        rimRail.position.set(side * (pondW / 4 + 1.25), 0.85, pondZ - pondL / 2);
        templeWorldGroup.add(rimRail);
    });

    // Đàn cá Koi bơi lượn dưới làn nước ngọc bích
    const koiColors = [0xff4500, 0xfacc15, 0xfef2f2, 0xf97316, 0xef4444, 0xfbbf24];
    for (let k = 0; k < 18; k++) {
        const koiGrp = new THREE.Group();
        const kCol = new THREE.MeshStandardMaterial({ color: koiColors[k % koiColors.length], roughness: 0.25 });
        const kBody = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 10), kCol);
        kBody.rotation.x = Math.PI / 2;
        const kTail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 6), kCol);
        kTail.rotation.x = -Math.PI / 2;
        kTail.position.z = -0.34;
        koiGrp.add(kBody, kTail);

        const sideSign = (k % 2 === 0) ? -1 : 1;
        const centerX = sideSign * (6.8 + (k % 3) * 3.4);
        const centerZ = pondZ + ((k % 4) - 1.5) * 2.2;
        const radius = 1.6 + (k % 3) * 0.9;
        const speed = 0.55 + (k % 4) * 0.18;
        const phase = k * 1.1;
        koiGrp.position.set(centerX, 0.08, centerZ);
        templeWorldGroup.add(koiGrp);
        templeKoiList.push({ mesh: koiGrp, tail: kTail, cx: centerX, cz: centerZ, r: radius, speed, phase, dir: sideSign });
    }

    // Hoa sen hồng, sen bạch & lá sen bồng bềnh phủ ven hồ
    const lotusSpots = [
        [-14, 23], [-9, 22], [-16, 29], [-8, 33], [-12, 26], [-6, 25], [-15, 34],
        [8, 23], [13, 24], [16, 31], [9, 34], [12, 28], [6, 26], [15, 22],
        [-3.6, 22.5], [3.6, 23.5], [-3.8, 33.5], [3.8, 34.5]
    ];
    lotusSpots.forEach((loc, idx) => {
        const leafR = 0.68 + (idx % 3) * 0.24;
        const leaf = new THREE.Mesh(new THREE.CylinderGeometry(leafR, leafR * 0.95, 0.025, 18), lotusLeafMat);
        leaf.position.set(loc[0], 0.13, loc[1]);
        templeWorldGroup.add(leaf);

        const flower = new THREE.Group();
        const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), lotusLeafMat);
        fStem.position.y = 0.22;
        const fPod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.16, 14), gildedGoldMat);
        fPod.position.y = 0.46;
        flower.add(fStem, fPod);

        const pMat = (idx % 4 === 0) ? lotusWhiteMat : lotusPinkMat;
        for (let layer = 0; layer < 2; layer++) {
            for (let p = 0; p < 8; p++) {
                const ang = (p / 8) * Math.PI * 2 + layer * 0.38;
                const petal = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.34, 8), pMat);
                const dist = layer === 0 ? 0.16 : 0.24;
                petal.position.set(Math.sin(ang) * dist, 0.48 - layer * 0.04, Math.cos(ang) * dist);
                petal.rotation.x = Math.cos(ang) * (0.42 + layer * 0.28);
                petal.rotation.z = -Math.sin(ang) * (0.42 + layer * 0.28);
                flower.add(petal);
            }
        }
        flower.position.set(loc[0] + 0.32, 0.05, loc[1] + 0.22);
        templeWorldGroup.add(flower);
    });

    // Lầu Lục Giác Tịnh Tâm bên bờ Đông hồ sen (y hệt góc phải ảnh render)
    const pavGroup = new THREE.Group();
    pavGroup.position.set(16.5, 0.18, 28.0);
    const pavBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.45, 6), whiteMarbleMat);
    pavBase.position.y = 0.22;
    pavGroup.add(pavBase);
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 12), lacquerRedWoodMat);
        col.position.set(Math.sin(ang) * 2.6, 1.82, Math.cos(ang) * 2.6);
        pavGroup.add(col);
    }
    const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.85, 6), roofTileMat);
    pavRoof.position.y = 4.25;
    const pavFinial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), gildedGoldMat);
    pavFinial.position.y = 5.25;
    pavGroup.add(pavRoof, pavFinial);
    templeWorldGroup.add(pavGroup);

    // Hòn Non Bộ Đá Thái Hồ bên bờ Tây hồ sen (y hệt góc trái ảnh render)
    const rockeryGroup = new THREE.Group();
    rockeryGroup.position.set(-16.5, 0.12, 28.0);
    [
        [0, 1.5, 0, 1.7, 3.0, 1.5], [-1.2, 1.0, 0.8, 1.3, 1.9, 1.2],
        [1.1, 1.1, -0.6, 1.2, 2.2, 1.3], [0.4, 0.7, 1.2, 1.0, 1.3, 1.0]
    ].forEach(rk => {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), stoneCarvedMat);
        rock.position.set(rk[0], rk[1], rk[2]);
        rock.scale.set(rk[3], rk[4], rk[5]);
        rockeryGroup.add(rock);
    });
    templeWorldGroup.add(rockeryGroup);

    // --- 5. CẦU ĐÁ TRẮNG VÒM CONG BẮC QUA HỒ SEN (VỊ TRÍ TIỀN CẢNH TRUNG TÂM) ---
    const bridgeW = 4.6, bridgeL = pondL + 2.8;
    const bridgeGroup = new THREE.Group();
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, 0.42, bridgeL), whiteMarbleMat);
    bridgeDeck.position.set(0, 0.44, pondZ);
    bridgeDeck.receiveShadow = true;
    bridgeGroup.add(bridgeDeck);
    templeWalkables.push(bridgeDeck);

    // Bậc cấp 2 đầu cầu đá
    [-1, 1].forEach(dir => {
        for (let s = 0; s < 2; s++) {
            const bStep = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, 0.16 * (2 - s), 0.65), whiteMarbleMat);
            bStep.position.set(0, (0.16 * (2 - s)) / 2, pondZ + dir * (bridgeL / 2 + 0.32 + s * 0.58));
            bridgeGroup.add(bStep);
            templeWalkables.push(bStep);
        }
    });

    // Lan can đá hoa cương trắng chạm búp sen 2 bên thành cầu (y hệt ảnh render)
    [-bridgeW / 2 + 0.18, bridgeW / 2 - 0.18].forEach(bx => {
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, bridgeL), whiteMarbleMat);
        railTop.position.set(bx, 1.20, pondZ);
        const railMid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, bridgeL), whiteMarbleMat);
        railMid.position.set(bx, 0.82, pondZ);
        bridgeGroup.add(railTop, railMid);

        for (let rp = -bridgeL / 2; rp <= bridgeL / 2; rp += 2.0) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.98, 0.30), whiteMarbleMat);
            post.position.set(bx, 0.96, pondZ + rp);
            const lotusBud = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 12), whiteMarbleMat);
            lotusBud.position.set(bx, 1.58, pondZ + rp);
            bridgeGroup.add(post, lotusBud);
        }
    });
    templeWorldGroup.add(bridgeGroup);

    // --- 6. ĐỈNH ĐỒNG TAM CÚC & ĐÔI HẠC ĐỨNG TRÊN LƯNG RÙA GIỮA SÂN CHÙA ---
    // Đỉnh đồng ba chân lớn giữa sân chùa (x = 0, z = 10.5)
    const mainUrn = new THREE.Group();
    mainUrn.position.set(0, 0.08, 10.5);
    const urnPedestal = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 1.8), whiteMarbleMat);
    urnPedestal.position.y = 0.275;
    const urnBelly = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.65, 1.25, 24), bronzeAntiqueMat);
    urnBelly.position.y = 1.15;
    const urnLid = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.65, 24), gildedGoldMat);
    urnLid.position.y = 2.05;
    mainUrn.add(urnPedestal, urnBelly, urnLid);

    // Khói trầm hương bay bồng bềnh từ đỉnh đồng
    const urnSmokeGeo = new THREE.BufferGeometry();
    const urnSmokePos = new Float32Array(40 * 3);
    for (let i = 0; i < 120; i += 3) {
        urnSmokePos[i] = (Math.random() - 0.5) * 0.25;
        urnSmokePos[i + 1] = 2.3 + Math.random() * 2.2;
        urnSmokePos[i + 2] = (Math.random() - 0.5) * 0.25;
    }
    urnSmokeGeo.setAttribute('position', new THREE.BufferAttribute(urnSmokePos, 3));
    const urnSmoke = new THREE.Points(urnSmokeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.45 }));
    templeUrnSmokeParticles = urnSmoke;
    mainUrn.add(urnSmoke);

    // Đôi hạc đồng ngậm hoa sen đứng trên lưng rùa chầu 2 bên đỉnh đồng (y hệt ảnh render)
    [-2.1, 2.1].forEach(hx => {
        const crane = new THREE.Group();
        const turtle = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), bronzeAntiqueMat);
        turtle.scale.set(1, 0.45, 1.35); turtle.position.y = 0.17;
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8), bronzeAntiqueMat);
        legs.position.y = 0.82;
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), bronzeAntiqueMat);
        body.scale.set(0.85, 1.15, 1.6); body.position.y = 1.45;
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.05, 8), bronzeAntiqueMat);
        neck.position.set(0, 2.05, 0.2); neck.rotation.x = -0.25;
        const lotusMouth = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.35, 8), gildedGoldMat);
        lotusMouth.position.set(0, 2.58, 0.35);
        crane.add(turtle, legs, body, neck, lotusMouth);
        crane.position.set(hx, 0, 0);
        mainUrn.add(crane);
    });
    templeWorldGroup.add(mainUrn);

    // --- 7. BẢO THÁP 7 TẦNG BÁT GIÁC CỔ KÍNH BÊN CÁNH ĐÔNG (GÓC PHẢI) ---
    const stupaGroup = new THREE.Group();
    stupaGroup.position.set(17.5, 0, 3.5);
    const stupaBase = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 1.4, 8), stoneCarvedMat);
    stupaBase.position.y = 0.7;
    stupaGroup.add(stupaBase);
    for (let tier = 0; tier < 7; tier++) {
        const scale = 1.0 - tier * 0.105;
        const ty = 1.4 + tier * 2.1;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3 * scale, 2.5 * scale, 1.55, 8), lacquerRedWoodMat);
        body.position.y = ty + 0.78;
        const eave = new THREE.Mesh(new THREE.ConeGeometry(3.4 * scale, 0.82, 8), roofTileMat);
        eave.position.y = ty + 1.8;
        const goldRing = new THREE.Mesh(new THREE.CylinderGeometry(2.55 * scale, 2.55 * scale, 0.12, 8), gildedGoldMat);
        goldRing.position.y = ty + 1.42;
        stupaGroup.add(body, eave, goldRing);
    }
    const stupaSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.42, 3.2, 12), gildedGoldMat);
    stupaSpire.position.y = 17.5;
    stupaGroup.add(stupaSpire);
    templeWorldGroup.add(stupaGroup);

    // --- 8. LẦU TRỐNG 2 TẦNG MÁI & CỔNG TAM QUAN BÊN CÁNH TÂY (GÓC TRÁI) ---
    // Lầu Trống treo Trống Sấm đại cổ bên cánh Tây (x = -16.5, z = 3.5)
    const drumTower = new THREE.Group();
    drumTower.position.set(-16.5, 0, 3.5);
    const dtBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.4, 6.2), stoneCarvedMat);
    dtBase.position.y = 0.7;
    drumTower.add(dtBase);
    [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]].forEach(c => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 4.4, 14), lacquerRedWoodMat);
        col.position.set(c[0], 3.6, c[1]);
        drumTower.add(col);
    });
    const bigDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.95, 1.45, 24), lacquerRedWoodMat);
    bigDrum.rotation.x = Math.PI / 2;
    bigDrum.position.y = 2.9;
    const drumFaceF = new THREE.Mesh(new THREE.CircleGeometry(1.02, 24), whiteMarbleMat);
    drumFaceF.position.set(0, 2.9, 0.73);
    const drumRoof = buildDetailedCurvedPagodaRoof(7.4, 7.4, 2.6, true);
    drumRoof.position.y = 5.8;
    drumTower.add(bigDrum, drumFaceF, drumRoof);
    templeWorldGroup.add(drumTower);

    // Cổng Tam Quan 3 vòm cổ kính bên cánh Tây (y hệt góc trái ảnh render)
    const tamQuanGroup = new THREE.Group();
    tamQuanGroup.position.set(-25.5, 0, 8.5);
    tamQuanGroup.rotation.y = Math.PI / 3.2;
    const tqPillars = [-4.5, -1.8, 1.8, 4.5];
    tqPillars.forEach((px, idx) => {
        const isCenter = (idx === 1 || idx === 2);
        const pH = isCenter ? 5.8 : 4.6;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, pH, 0.8), whiteMarbleMat);
        pillar.position.set(px, pH / 2, 0);
        const pRoof = buildDetailedCurvedPagodaRoof(2.8, 1.8, 0.85, false);
        pRoof.position.set(px, pH, 0);
        tamQuanGroup.add(pillar, pRoof);
    });
    const tqLintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.8, 0.75), whiteMarbleMat);
    tqLintel.position.set(0, 4.4, 0);
    const tqRoofMain = buildDetailedCurvedPagodaRoof(5.4, 2.4, 1.25, true);
    tqRoofMain.position.set(0, 5.2, 0);
    tamQuanGroup.add(tqLintel, tqRoofMain);
    templeWorldGroup.add(tamQuanGroup);

    // --- 9. BỆ THỀM CHÁNH ĐIỆN, 3 DÃY BẬC RỒNG ĐÁ CHẦU & LAN CAN SEN ---
    const platW = 28.0, platL = 22.0, platH = 1.15, platZ = -9.0;
    const platform = new THREE.Mesh(new THREE.BoxGeometry(platW, platH, platL), stoneCarvedMat);
    platform.position.set(0, platH / 2, platZ);
    platform.receiveShadow = true;
    templeWorldGroup.add(platform);
    templeWalkables.push(platform);

    // Sàn gỗ lim ấm cúng trong Chánh Điện
    const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(platW - 1.0, 0.08, platL - 1.0), pagodaWoodFloorMat);
    innerFloor.position.set(0, platH + 0.04, platZ);
    innerFloor.receiveShadow = true;
    templeWorldGroup.add(innerFloor);
    templeWalkables.push(innerFloor);

    // 3 Dãy bậc tam cấp đá xanh dẫn lên Chánh Điện (Chính giữa và 2 bên tả hữu như ảnh render)
    const stairFrontZ = platZ + platL / 2;
    [0, -8.5, 8.5].forEach(stairX => {
        for (let i = 0; i < 5; i++) {
            const stepH = platH / 5;
            const step = new THREE.Mesh(new THREE.BoxGeometry(stairX === 0 ? 8.5 : 4.2, stepH * (5 - i), 0.65), whiteMarbleMat);
            step.position.set(stairX, (stepH * (5 - i)) / 2, stairFrontZ + 0.32 + i * 0.62);
            step.receiveShadow = true;
            templeWorldGroup.add(step);
            templeWalkables.push(step);
        }
    });

    // 4 Thành bậc Rồng đá chầu uốn lượn hai bên lối lên chính giữa (y hệt ảnh render)
    [-4.5, 4.5].forEach(dx => {
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 3.6), greenBluestoneMat);
        ramp.position.set(dx, platH * 0.55, stairFrontZ + 1.55);
        ramp.rotation.x = 0.34;
        const dragonHead = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.72), gildedGoldMat);
        dragonHead.position.set(dx, 0.48, stairFrontZ + 3.25);
        templeWorldGroup.add(ramp, dragonHead);
    });

    // Lan can đá hoa cương trắng chạm búp sen bao quanh sảnh Chánh Điện
    [-1, 1].forEach(side => {
        const railFront = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.82, 0.25), whiteMarbleMat);
        railFront.position.set(side * 11.2, platH + 0.41, stairFrontZ - 0.2);
        const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.82, platL), whiteMarbleMat);
        railSide.position.set(side * (platW / 2 - 0.25), platH + 0.41, platZ);
        templeWorldGroup.add(railFront, railSide);
    });

    // --- 10. CHÁNH ĐIỆN ĐẠI HÙNG BẢO ĐIỆN: CỬA BỨC BÀN MỞ TOANG, CỘT GỖ LIM & MÁI CHÙA 2 TẦNG ---
    const columnH = 7.4;
    // 6 Cột gỗ lim mặt tiền hiên Chùa (như ảnh render)
    const frontColX = [-11.0, -6.6, -2.2, 2.2, 6.6, 11.0];
    frontColX.forEach(cx => {
        const lotusPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.42, 20), whiteMarbleMat);
        lotusPedestal.position.set(cx, platH + 0.21, stairFrontZ - 0.5);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, columnH, 20), lacquerRedWoodMat);
        col.position.set(cx, platH + 0.42 + columnH / 2, stairFrontZ - 0.5);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.32, 1.2), darkIronwoodMat);
        cap.position.set(cx, platH + columnH + 0.5, stairFrontZ - 0.5);
        templeWorldGroup.add(lotusPedestal, col, cap);
    });

    // Hàng cột nội điện
    [-11.0, -4.4, 4.4, 11.0].forEach(cx => {
        [platZ - 7.5, platZ - 1.5].forEach(cz => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, columnH, 18), lacquerRedWoodMat);
            col.position.set(cx, platH + 0.42 + columnH / 2, cz);
            templeWorldGroup.add(col);
        });
    });

    // Tường hậu và 2 tường hồi xây gạch truyền thống (Mặt tiền mở toang để lộ rõ nội điện như ảnh render)
    const wallH = 6.8;
    const backSanctuaryWall = new THREE.Mesh(new THREE.BoxGeometry(platW - 3.6, wallH, 0.45), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }));
    backSanctuaryWall.position.set(0, platH + wallH / 2, platZ - platL / 2 + 1.4);
    templeWorldGroup.add(backSanctuaryWall);

    [-1, 1].forEach(side => {
        const wx = side * (platW / 2 - 1.8);
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, wallH, platL - 4.5), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }));
        sideWall.position.set(wx, platH + wallH / 2, platZ - 0.8);
        templeWorldGroup.add(sideWall);
    });

    // Cửa bức bàn chạm trổ gỗ mở sang 2 bên (Folded wooden panel doors revealing the golden interior)
    [-1, 1].forEach(side => {
        const doorWing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.2, 0.12), lacquerRedWoodMat);
        doorWing.position.set(side * 4.6, platH + 2.6, stairFrontZ - 1.6);
        const doorWingSide = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.2, 0.12), lacquerRedWoodMat);
        doorWingSide.position.set(side * 8.8, platH + 2.6, stairFrontZ - 1.6);
        templeWorldGroup.add(doorWing, doorWingSide);
    });

    // Hoành Phi "ĐẠI HÙNG BẢO ĐIỆN" sơn son thếp vàng treo chính giữa mặt tiền Chánh Điện
    const mainPlaqueTex = createHorizontalPlaqueTexture('ĐẠI HÙNG BẢO ĐIỆN', 'PHẬT QUANG PHỔ CHIẾU');
    const mainPlaque = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.55), new THREE.MeshBasicMaterial({ map: mainPlaqueTex }));
    mainPlaque.position.set(0, platH + 6.35, stairFrontZ - 0.85);
    const mainPlaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(6.9, 1.75, 0.16), gildedGoldMat);
    mainPlaqueFrame.position.set(0, platH + 6.35, stairFrontZ - 0.95);
    templeWorldGroup.add(mainPlaque, mainPlaqueFrame);

    // Đèn lồng lụa đỏ treo dọc dưới hiên Chánh Điện (y hệt ảnh render)
    frontColX.forEach((cx, idx) => {
        if (idx > 0 && idx < frontColX.length) {
            const lx = (frontColX[idx - 1] + cx) / 2;
            const lantern = new THREE.Group();
            const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 6), darkIronwoodMat);
            cord.position.y = 0.4;
            const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14), redSilkLanternMat);
            body.scale.set(1, 1.15, 1);
            const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.10, 14), gildedGoldMat);
            capT.position.y = 0.48;
            const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 8), gildedGoldMat);
            tassel.position.y = -0.72; tassel.rotation.x = Math.PI;
            lantern.add(cord, body, capT, tassel);
            lantern.position.set(lx, platH + columnH - 0.4, stairFrontZ - 0.5);
            templeWorldGroup.add(lantern);

            const lLight = new THREE.PointLight(0xf59e0b, 0.95, 10);
            lLight.position.set(lx, platH + columnH - 0.8, stairFrontZ - 0.5);
            templeWorldGroup.add(lLight);
        }
    });

    // MÁI CHÙA 2 TẦNG CHỒNG DIÊM CỔ KÍNH ĐẦU ĐAO CONG VÚT
    const roofBaseY = platH + columnH + 0.9;
    const lowerPagodaRoof = buildDetailedCurvedPagodaRoof(platW + 4.6, platL + 4.6, 3.6, false);
    lowerPagodaRoof.position.set(0, roofBaseY, platZ);
    templeWorldGroup.add(lowerPagodaRoof);

    const clerestoryBox = new THREE.Mesh(new THREE.BoxGeometry(20.5, 2.0, 17.5), lacquerRedWoodMat);
    clerestoryBox.position.set(0, roofBaseY + 3.2, platZ);
    const clerestoryGoldBorder = new THREE.Mesh(new THREE.BoxGeometry(20.8, 0.22, 17.8), gildedGoldMat);
    clerestoryGoldBorder.position.set(0, roofBaseY + 4.1, platZ);
    templeWorldGroup.add(clerestoryBox, clerestoryGoldBorder);

    const upperPagodaRoof = buildDetailedCurvedPagodaRoof(23.5, 20.0, 4.2, true);
    upperPagodaRoof.position.set(0, roofBaseY + 4.2, platZ);
    templeWorldGroup.add(upperPagodaRoof);

    // --- 11. TƯỢNG PHẬT THÍCH CA MÂU NI MẠ VÀNG TỌA ĐÀI SEN VÀ ĐÔI BỒ TÁT THỊ GIẢ ---
    const buddhaGroup = new THREE.Group();
    const sumeruBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.85, 4.0), stoneCarvedMat);
    sumeruBase.position.y = 0.425;
    const sumeruGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 4.2), gildedGoldMat);
    sumeruGoldTrim.position.y = 0.88;
    buddhaGroup.add(sumeruBase, sumeruGoldTrim);

    // Đài sen vàng 3 tầng điêu khắc tinh xảo
    const lotusTier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.45, 0.42, 28), gildedGoldMat);
    lotusTier1.position.y = 1.12;
    const lotusTier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.75, 0.38, 28), gildedGoldMat);
    lotusTier2.position.y = 1.50;
    const lotusPlatform = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.35, 28), gildedGoldMat);
    lotusPlatform.position.y = 1.82;
    buddhaGroup.add(lotusTier1, lotusTier2, lotusPlatform);

    for (let ring = 0; ring < 2; ring++) {
        for (let p = 0; p < 16; p++) {
            const ang = (p / 16) * Math.PI * 2 + ring * 0.2;
            const petal = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 10), ring === 0 ? gildedGoldMat : lotusPinkMat);
            const rDist = 1.92 - ring * 0.12;
            petal.position.set(Math.sin(ang) * rDist, 1.45 + ring * 0.35, Math.cos(ang) * rDist);
            petal.rotation.x = Math.cos(ang) * 0.36;
            petal.rotation.z = -Math.sin(ang) * 0.36;
            buddhaGroup.add(petal);
        }
    }

    // Hai chân xếp bằng kiết già & kim thân tượng Phật
    const crossedLegs = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.34, 14, 24, Math.PI * 1.15), gildedGoldMat);
    crossedLegs.rotation.x = Math.PI / 2; crossedLegs.rotation.z = -0.22; crossedLegs.position.set(0, 2.15, 0.12);
    const torsoLower = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.15, 1.45, 20), gildedGoldMat);
    torsoLower.position.set(0, 2.85, 0);
    const chestShoulders = new THREE.Mesh(new THREE.SphereGeometry(1.05, 22, 18), gildedGoldMat);
    chestShoulders.scale.set(1.25, 0.85, 0.72); chestShoulders.position.set(0, 3.65, 0);

    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 1.15, 14), gildedGoldMat);
    leftArm.position.set(-0.85, 3.05, 0.25); leftArm.rotation.z = -0.45; leftArm.rotation.x = 0.4;
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 1.15, 14), gildedGoldMat);
    rightArm.position.set(0.85, 3.15, 0.28); rightArm.rotation.z = 0.35; rightArm.rotation.x = -0.35;
    const meditationHands = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), gildedGoldMat);
    meditationHands.scale.set(1.5, 0.6, 1.0); meditationHands.position.set(0, 2.52, 0.72);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.35, 16), gildedGoldMat);
    neck.position.set(0, 4.22, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 26, 24), gildedGoldMat);
    head.scale.set(0.95, 1.08, 0.96); head.position.set(0, 4.78, 0);
    const ushnisha = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 18), gildedGoldMat);
    ushnisha.position.set(0, 5.42, -0.02);
    const urnaGem = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), warmFlameMat);
    urnaGem.position.set(0, 4.92, 0.58);
    [-0.58, 0.58].forEach(ex => {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.58, 10), gildedGoldMat);
        ear.position.set(ex, 4.68, 0);
        buddhaGroup.add(ear);
    });

    // Vòng hào quang kép tỏa sáng rực rỡ sau đầu Phật
    const mandorlaBack = new THREE.Mesh(new THREE.ConeGeometry(2.65, 5.4, 32), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.78, roughness: 0.30 }));
    mandorlaBack.scale.set(1.0, 1.0, 0.12); mandorlaBack.position.set(0, 4.1, -0.75);
    const haloRing1 = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.25, 48), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
    haloRing1.position.set(0, 4.78, -0.52);
    const haloRing2 = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.55, 48), new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide }));
    haloRing2.position.set(0, 4.78, -0.48);
    templeHaloRings.push(haloRing1, haloRing2);

    buddhaGroup.add(
        crossedLegs, torsoLower, chestShoulders, leftArm, rightArm, meditationHands,
        neck, head, ushnisha, urnaGem, mandorlaBack, haloRing1, haloRing2
    );

    // Đôi tượng Bồ Tát đứng thị giả hai bên tả - hữu (y hệt ảnh render)
    [-3.8, 3.8].forEach(bx => {
        const bodhi = new THREE.Group();
        const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.98, 0.55, 20), gildedGoldMat);
        bBase.position.y = 0.28;
        const bRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 2.35, 18), gildedGoldMat);
        bRobe.position.y = 1.72;
        const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 18), gildedGoldMat);
        bHead.position.y = 3.18;
        const bCrown = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.48, 12), gildedGoldMat);
        bCrown.position.y = 3.55;
        const bHalo = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.92, 32), new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide }));
        bHalo.position.set(0, 3.18, -0.25);
        bodhi.add(bBase, bRobe, bHead, bCrown, bHalo);
        bodhi.position.set(bx, 0, 0.35);
        buddhaGroup.add(bodhi);
    });

    buddhaGroup.position.set(0, platH + 0.08, -16.8);
    templeWorldGroup.add(buddhaGroup);

    const buddhaGlowLight = new THREE.PointLight(0xffedd5, 2.8, 28);
    buddhaGlowLight.position.set(0, platH + 5.2, -14.5);
    templeWorldGroup.add(buddhaGlowLight);

    // --- 12. BÀN THỜ HƯƠNG ÁN NỘI ĐIỆN, NẾN, BỒ ĐOÀN, ĐẠI HỒNG CHUNG & MÕ ---
    const altarGroup = new THREE.Group();
    altarGroup.position.set(0, platH + 0.08, -13.0);
    const altarBody = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.05, 2.3), lacquerRedWoodMat);
    altarBody.position.y = 0.525;
    const altarCarvedFront = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.72, 0.12), gildedGoldMat);
    altarCarvedFront.position.set(0, 0.54, 1.15);
    const altarTop = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 2.55), darkIronwoodMat);
    altarTop.position.y = 1.10;
    altarGroup.add(altarBody, altarCarvedFront, altarTop);

    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.44, 0.75, 24), bronzeAntiqueMat);
    burner.position.set(0, 1.52, 0);
    altarGroup.add(burner);

    [-3.1, 3.1].forEach(vx => {
        const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.78, 16), whiteMarbleMat);
        vase.position.set(vx, 1.55, -0.35);
        const bouquet = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 12), lotusPinkMat);
        bouquet.position.set(vx, 2.12, -0.35);
        altarGroup.add(vase, bouquet);
    });
    [-1.55, 1.55].forEach(fx => {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.25, 0.26, 18), gildedGoldMat);
        plate.position.set(fx, 1.30, 0.32);
        const topFruit = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 }));
        topFruit.position.set(fx, 1.62, 0.32);
        altarGroup.add(plate, topFruit);
    });
    [-3.8, 3.8].forEach(cx => {
        const candleStand = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.45, 16), bronzeAntiqueMat);
        candleStand.position.set(cx, 1.38, 0.2);
        const candleStick = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.72, 14), redSilkLanternMat);
        candleStick.position.set(cx, 1.85, 0.2);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 10), warmFlameMat);
        flame.position.set(cx, 2.30, 0.2);
        altarGroup.add(candleStand, candleStick, flame);
    });
    templeWorldGroup.add(altarGroup);

    // Khói trầm hương nội điện
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(90 * 3);
    for (let i = 0; i < 270; i += 3) {
        pPos[i] = (Math.random() - 0.5) * 0.28;
        pPos[i + 1] = platH + 2.2 + Math.random() * 2.4;
        pPos[i + 2] = -13.0 + (Math.random() - 0.5) * 0.28;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    incenseParticles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xf3f4f6, size: 0.13, transparent: true, opacity: 0.55 }));
    templeWorldGroup.add(incenseParticles);

    // 12 Bồ đoàn gấm vàng nâu
    cushions = [];
    [-6.5, -8.5, -10.5].forEach(z => {
        [-4.2, -1.4, 1.4, 4.2].forEach(x => {
            const c = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.70, 0.18, 24), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 }));
            c.position.set(x, platH + 0.17, z);
            c.receiveShadow = true;
            templeWorldGroup.add(c);
            cushions.push(c);
        });
    });

    // Đại Hồng Chung bên tả
    const bellFrame = new THREE.Group();
    const framePostL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.0, 0.36), darkIronwoodMat);
    framePostL.position.set(-1.25, 2.0, 0);
    const framePostR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.0, 0.36), darkIronwoodMat);
    framePostR.position.set(1.25, 2.0, 0);
    const frameBeam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 0.48), lacquerRedWoodMat);
    frameBeam.position.set(0, 3.8, 0);
    const bellObj = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.15, 1.9, 28), bronzeAntiqueMat);
    bellObj.position.set(0, 2.25, 0);
    bellFrame.add(framePostL, framePostR, frameBeam, bellObj);
    bellFrame.position.set(-8.5, platH + 0.08, -6.5);
    templeWorldGroup.add(bellFrame);
    bell3D = bellObj;

    bellWaveRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.25, 32), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
    bellWaveRing.rotation.x = Math.PI / 2;
    bellWaveRing.position.set(-8.5, platH + 0.9, -6.5);
    templeWorldGroup.add(bellWaveRing);

    // Mõ gỗ lớn bên hữu
    const woodfishGroup = new THREE.Group();
    woodfishGroup.position.set(8.5, platH + 0.08, -6.5);
    const wfBody = new THREE.Mesh(new THREE.SphereGeometry(0.52, 22, 18), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.38 }));
    wfBody.scale.set(1.18, 0.82, 1.08);
    wfBody.position.y = 0.55;
    woodfishGroup.add(wfBody);
    templeWorldGroup.add(woodfishGroup);

    // --- 13. CÂY BỒ ĐỀ CỔ THỤ RỄ CHÙM, RỪNG TRÚC, ĐÀO HỒNG, MAI VÀNG & ĐÈN ĐÁ ---
    // Cây Bồ Đề cổ thụ rễ chùm vĩ đại bên cánh Tây Chánh Điện (y hệt góc trên trái ảnh render)
    function buildGrandBodhiTree(x, z, scale = 1.0) {
        const bTree = new THREE.Group();
        bTree.position.set(x, 0, z);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.8 * scale, 1.6 * scale, 5.5 * scale, 14), barkBrownMat);
        trunk.position.y = 2.75 * scale;
        bTree.add(trunk);
        // Các rễ phụ rủ từ cành xuống đất đặc trưng cây Bồ Đề
        for (let r = 0; r < 8; r++) {
            const rAng = (r / 8) * Math.PI * 2;
            const rootStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 4.8 * scale, 8), barkBrownMat);
            rootStalk.position.set(Math.sin(rAng) * 1.8 * scale, 2.4 * scale, Math.cos(rAng) * 1.8 * scale);
            rootStalk.rotation.z = Math.sin(rAng) * 0.12;
            bTree.add(rootStalk);
        }
        // Các tầng tán lá xanh tươi tốt
        [
            [0, 5.8, 0, 3.8], [-2.2, 5.2, -1.2, 2.8], [2.2, 5.2, 1.2, 2.8],
            [-1.4, 6.5, 1.6, 2.6], [1.4, 6.5, -1.6, 2.6]
        ].forEach(cl => {
            const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(cl[3] * scale, 1), foliageVibrantMat);
            canopy.scale.set(1.2, 0.8, 1.2);
            canopy.position.set(cl[0] * scale, cl[1] * scale, cl[2] * scale);
            bTree.add(canopy);
        });
        templeWorldGroup.add(bTree);
    }
    buildGrandBodhiTree(-22.0, -3.0, 1.65);
    buildGrandBodhiTree(22.0, -3.0, 1.45);

    // Rừng trúc xanh tươi tốt bên cánh Đông (y hệt góc phải ảnh render)
    [16.5, 19.5, 22.5].forEach(bx => {
        [-3, 4, 11].forEach(bz => {
            const grove = new THREE.Group();
            grove.position.set(bx, 0, bz);
            for (let c = 0; c < 8; c++) {
                const ox = ((c % 3) - 1) * 0.45;
                const oz = (Math.floor(c / 3) - 1) * 0.45;
                const h = 6.2 + (c % 3) * 0.8;
                const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, h, 8), bambooGreenMat);
                stalk.position.set(ox, h / 2, oz);
                const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 7), foliageVibrantMat);
                leaves.position.set(ox, h - 0.2, oz);
                grove.add(stalk, leaves);
            }
            templeWorldGroup.add(grove);
        });
    });

    // Cây hoa đào hồng thắm & hoa mai vàng rực rỡ nở cạnh Lầu Trống và Bảo Tháp
    function buildBlossomTree(x, z, colMat, scale = 1.0) {
        const tree = new THREE.Group();
        tree.position.set(x, 0, z);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * scale, 0.42 * scale, 3.4 * scale, 10), barkBrownMat);
        trunk.position.y = 1.7 * scale;
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1 * scale, 1), colMat);
        crown.scale.set(1.2, 0.85, 1.2);
        crown.position.y = 3.8 * scale;
        tree.add(trunk, crown);
        templeWorldGroup.add(tree);
    }
    buildBlossomTree(-11.5, 2.5, blossomPinkMat, 1.15);
    buildBlossomTree(11.5, 2.5, apricotYellowMat, 1.15);
    buildBlossomTree(-10.5, 16.5, blossomPinkMat, 1.05);
    buildBlossomTree(10.5, 16.5, apricotYellowMat, 1.05);

    // Đèn lồng đá sân vườn dọc lối đi và sân Chùa
    [
        [-4.5, 4.0], [4.5, 4.0], [-4.5, 16.5], [4.5, 16.5],
        [-14.5, 10.5], [14.5, 10.5]
    ].forEach(lp => {
        const lantern = new THREE.Group();
        const lPed = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.38, 6), whiteMarbleMat);
        lPed.position.y = 0.19;
        const lCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 6), greenBluestoneMat);
        lCol.position.y = 0.95;
        const lChamber = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.48, 6), warmFlameMat);
        lChamber.position.y = 1.75;
        const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.48, 6), greenBluestoneMat);
        lCap.position.y = 2.18;
        lantern.add(lPed, lCol, lChamber, lCap);
        lantern.position.set(lp[0], 0, lp[1]);
        templeWorldGroup.add(lantern);
    });

    // --- 14. DÃY NÚI ĐÁ VÔI HÙNG VĨ & TIA NẮNG CHIẾU RỌI QUA KHE NÚI (GOD RAYS) ---
    const mountainRing = [
        [-55, -62, 46, 58, 0x3d4b47], [0, -72, 58, 68, 0x33413d], [55, -62, 46, 58, 0x3d4b47],
        [-72, -25, 42, 52, 0x404e4a], [72, -25, 42, 52, 0x404e4a],
        [-75, 22, 40, 48, 0x384541], [75, 22, 40, 48, 0x384541],
        [-58, 68, 45, 52, 0x2e3b37], [58, 68, 45, 52, 0x2e3b37]
    ];
    mountainRing.forEach(m => {
        const mMat = new THREE.MeshStandardMaterial({ color: m[4], roughness: 0.92, flatShading: true });
        const peak = new THREE.Mesh(new THREE.ConeGeometry(m[2], m[3], 12), mMat);
        peak.position.set(m[0], m[3] / 2 - 2, m[1]);
        const subPeak = new THREE.Mesh(new THREE.ConeGeometry(m[2] * 0.65, m[3] * 0.72, 10), mMat);
        subPeak.position.set(m[0] + (m[0] < 0 ? 14 : -14), m[3] * 0.35 - 2, m[1] + 8);
        templeWorldGroup.add(peak, subPeak);
    });

    // Cánh hoa đào hồng bay nhẹ trong gió sân chùa
    const petalCount = 180;
    const petalGeo = new THREE.BufferGeometry();
    const petalPos = new Float32Array(petalCount * 3);
    const petalCol = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
        petalPos[i * 3] = (Math.random() - 0.5) * 56;
        petalPos[i * 3 + 1] = 0.6 + Math.random() * 14;
        petalPos[i * 3 + 2] = -18 + Math.random() * 64;
        const c = new THREE.Color();
        if (i % 3 === 0) c.setHex(0xfef08a);
        else c.setHex(0xde95b0);
        petalCol[i * 3] = c.r; petalCol[i * 3 + 1] = c.g; petalCol[i * 3 + 2] = c.b;
    }
    petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
    petalGeo.setAttribute('color', new THREE.BufferAttribute(petalCol, 3));
    templeFallingPetals = new THREE.Points(
        petalGeo,
        new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false })
    );
    templeWorldGroup.add(templeFallingPetals);

    // Ánh sáng tự nhiên dịu nhẹ, mở rộng shadow camera phủ trọn sân chùa
    const templeSoftSun = new THREE.DirectionalLight(0xfffaed, 0.65);
    templeSoftSun.position.set(24, 38, 22);
    templeSoftSun.castShadow = true;
    templeSoftSun.shadow.mapSize.width = 1024;
    templeSoftSun.shadow.mapSize.height = 1024;
    templeSoftSun.shadow.camera.near = 2;
    templeSoftSun.shadow.camera.far = 115;
    templeSoftSun.shadow.camera.left = -36;
    templeSoftSun.shadow.camera.right = 36;
    templeSoftSun.shadow.camera.top = 36;
    templeSoftSun.shadow.camera.bottom = -36;
    templeSoftSun.shadow.bias = -0.0006;
    templeWorldGroup.add(templeSoftSun);
}


