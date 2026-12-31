// =========================================================================
// TẠO HÌNH NHÂN VẬT 3D BLANK CLAY HUMANOID LIỀN KHỐI MƯỢT (SDF + SKINNEDMESH)
// =========================================================================

const BLANK_PELVIS_Y = 0.49;
const DEFAULT_AVATAR_COLOR = 0xf5f5f4;
const ARM_BIND_SPLAY = 0.44; // ~25.2° A-pose tự nhiên giống ảnh mẫu, tách thoáng khỏi sườn/hông
const LEG_BIND_SPLAY = 0.10; // ~5.7° dáng đứng vững giống mẫu

let _cachedBlankBodyGeo = null;

function normalizeAvatarType() {
    return 'blank';
}

function createNameTagSprite(name, role) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = role === 'host' ? 'rgba(180, 83, 9, 0.85)' : 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(24, 24, 464, 80, 40);
    ctx.fill();
    ctx.strokeStyle = role === 'host' ? '#fbbf24' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const displayText = role === 'host' ? `👑 ${name}` : name;
    ctx.fillText(displayText.slice(0, 22), 256, 65);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.4, 0.35, 1);
    sprite.renderOrder = 999;
    return sprite;
}

function updatePlayerNameTag() {
    if (!playerRig || !playerRig.nameTag) return;
    if (playerRig.nameTag.material) {
        if (playerRig.nameTag.material.map) playerRig.nameTag.material.map.dispose();
        playerRig.nameTag.material.dispose();
    }
    playerRig.root.remove(playerRig.nameTag);
    const tag = createNameTagSprite(playerName, playerRole);
    tag.position.set(0, 1.76, 0);
    playerRig.root.add(tag);
    playerRig.nameTag = tag;
}

function showChatBubble(rig, text) {
    if (!rig || !rig.root) return;
    if (rig.chatBubble) {
        if (rig.chatBubble.material) {
            if (rig.chatBubble.material.map) rig.chatBubble.material.map.dispose();
            rig.chatBubble.material.dispose();
        }
        rig.root.remove(rig.chatBubble);
        rig.chatBubble = null;
    }
    if (rig.chatTimer) clearTimeout(rig.chatTimer);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 160);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.roundRect(16, 16, 480, 108, 28);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(236, 124);
    ctx.lineTo(256, 150);
    ctx.lineTo(276, 124);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const display = text.length > 32 ? `${text.slice(0, 30)}...` : text;
    ctx.fillText(display, 256, 70);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.75, 0.55, 1);
    sprite.position.set(0, 2.12, 0);
    sprite.renderOrder = 1000;
    rig.root.add(sprite);
    rig.chatBubble = sprite;

    rig.chatTimer = setTimeout(() => {
        if (rig.chatBubble) {
            if (rig.chatBubble.material) {
                if (rig.chatBubble.material.map) rig.chatBubble.material.map.dispose();
                rig.chatBubble.material.dispose();
            }
            rig.root.remove(rig.chatBubble);
            rig.chatBubble = null;
        }
    }, 5500);
}

// =========================================================================
// BỘ SINH LƯỚI ĐẤT SÉT LIỀN KHỐI (ANALYTIC SDF + SURFACE NETS + SKINNING)
// =========================================================================

function _clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function _smoothstep(edge0, edge1, x) {
    const t = _clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
}

function _smin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0.0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
}

function _smax(a, b, k) {
    return -_smin(-a, -b, k);
}

// Tapered capsule SDF (đoạn nón tròn bo 2 đầu trơn)
function _sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
    const bax = bx - ax, bay = by - ay, baz = bz - az;
    const l2 = bax * bax + bay * bay + baz * baz;
    const rr = r1 - r2;
    const a2 = l2 - rr * rr;
    const il2 = 1.0 / l2;
    const pax = px - ax, pay = py - ay, paz = pz - az;
    const y = pax * bax + pay * bay + paz * baz;
    const z = y - l2;
    const xax = pax * l2 - bax * y;
    const xay = pay * l2 - bay * y;
    const xaz = paz * l2 - baz * y;
    const x2 = xax * xax + xay * xay + xaz * xaz;
    const y2 = y * y * l2;
    const z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

// Khoảng cách từ điểm p đến đoạn thẳng AB (trả về { dist, t })
function _distToSegment(px, py, pz, ax, ay, az, bx, by, bz) {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const lenSq = abx * abx + aby * aby + abz * abz;
    const t = lenSq > 1e-8 ? _clamp01(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq) : 0;
    const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
    const dx = px - cx, dy = py - cy, dz = pz - cz;
    return { dist: Math.sqrt(dx * dx + dy * dy + dz * dz), t };
}

// Cấu hình tọa độ xương bind-pose (khớp 100% với trường SDF)
const BLANK_RIG_COORDS = {
    pelvisY: BLANK_PELVIS_Y,       // 0.49
    torsoY: 0.63,                  // local +0.14 trên pelvis
    neckY: 0.895,                  // local +0.265 trên torso
    shoulderX: 0.148,
    shoulderY: 0.795,              // local +0.165 trên torso
    upperArmLen: 0.195,
    forearmLen: 0.195,
    hipX: 0.088,
    hipY: 0.475,                   // local -0.015 trên pelvis
    thighLen: 0.20,
    shinLen: 0.20,
    footSoleOffset: 0.073
};

// Tính tọa độ bind-pose thế giới cho các điểm đầu-cuối tay/chân
function _getBindEndpoints() {
    const c = BLANK_RIG_COORDS;
    const sa = Math.sin(ARM_BIND_SPLAY), ca = Math.cos(ARM_BIND_SPLAY);
    const sl = Math.sin(LEG_BIND_SPLAY), cl = Math.cos(LEG_BIND_SPLAY);
    const armTotal = c.upperArmLen + c.forearmLen;
    const legTotal = c.thighLen + c.shinLen;
    return {
        armStartX: c.shoulderX, armStartY: c.shoulderY,
        armMidX: c.shoulderX + sa * c.upperArmLen, armMidY: c.shoulderY - ca * c.upperArmLen,
        armEndX: c.shoulderX + sa * armTotal, armEndY: c.shoulderY - ca * armTotal,
        legStartX: c.hipX, legStartY: c.hipY,
        legMidX: c.hipX + sl * c.thighLen, legMidY: c.hipY - cl * c.thighLen,
        legEndX: c.hipX + sl * legTotal, legEndY: c.hipY - cl * legTotal
    };
}

const _BIND_PTS = _getBindEndpoints();

// Đánh giá khoảng cách từng bộ phận SDF (dùng chung cho tạo lưới & phân bổ skin weights tuyệt đối chính xác)
function _evalBlankPartSDFs(px, py, pz) {
    const ax = Math.abs(px);
    const bp = _BIND_PTS;
    const torsoZ = pz * 1.18;

    const dTorsoMain = _sdRoundCone(ax, py, torsoZ, 0.0, 0.485, 0.0, 0.0, 0.805, 0.0, 0.154, 0.118);
    const dShoulderBridge = _sdRoundCone(ax, py, torsoZ, 0.0, 0.812, 0.0, bp.armStartX * 0.96, bp.armStartY, 0.0, 0.088, 0.062);
    const dTorso = _smin(dTorsoMain, dShoulderBridge, 0.055);

    const dArm = _sdRoundCone(
        ax, py, pz,
        bp.armStartX, bp.armStartY, 0.0,
        bp.armEndX, bp.armEndY, 0.0,
        0.055, 0.072
    );

    const dLeg = _sdRoundCone(
        ax, py, pz,
        bp.legStartX, bp.legStartY, 0.0,
        bp.legEndX, bp.legEndY, 0.006,
        0.076, 0.094
    );

    return { dTorso, dArm, dLeg };
}

// Trường SDF tổng thể cho 1 khối thân-tay-chân liền mạch (đối xứng X)
function _evalBlankBodySDF(px, py, pz) {
    const { dTorso, dArm, dLeg } = _evalBlankPartSDFs(px, py, pz);

    // Hợp nhất liền khối mềm bằng polynomial smooth-min (vai/nách mượt, tuyệt đối không dính màng sườn)
    let d = _smin(dTorso, dArm, 0.028);
    d = _smin(d, dLeg, 0.048);

    // Gọt phẳng nhẹ đế chân chạm sàn y = 0 với mép bo mềm
    d = _smax(d, -py, 0.028);
    // Tạo rãnh cổ gọn gàng phía trên vai để đầu cầu đặt khít lên trên
    d = _smax(d, py - 0.895, 0.022);

    return d;
}

function _evalSDFGrad(x, y, z, out) {
    const e = 0.0025;
    const dx = _evalBlankBodySDF(x + e, y, z) - _evalBlankBodySDF(x - e, y, z);
    const dy = _evalBlankBodySDF(x, y + e, z) - _evalBlankBodySDF(x, y - e, z);
    const dz = _evalBlankBodySDF(x, y, z + e) - _evalBlankBodySDF(x, y, z - e);
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1.0;
    out[0] = dx / len;
    out[1] = dy / len;
    out[2] = dz / len;
}

// Tính skinIndex (4 xương) và skinWeight (4 trọng số) dựa trên SDF từng bộ phận (0 kéo dính hông/sườn)
// Bone indices:
// 0: pelvis, 1: torso, 2: neck,
// 3: leftShoulder, 4: leftElbow, 5: rightShoulder, 6: rightElbow,
// 7: leftHip, 8: leftKnee, 9: rightHip, 10: rightKnee
function _computeVertexSkinning(x, y, z) {
    const bp = _BIND_PTS;
    const w = new Float32Array(11);
    const side = x < 0 ? -1 : 1;
    const ax = Math.abs(x);

    const { dTorso, dArm, dLeg } = _evalBlankPartSDFs(x, y, z);
    const torsoFactor = _smoothstep(0.46, 0.68, y);

    // 1. Vùng Tay: chỉ những đỉnh thực sự thuộc bề mặt cánh tay (dArm < dTorso và dArm < dLeg)
    // Đảm bảo vùng hông/bụng có armWeight = 0 tuyệt đối!
    const armVsBody = Math.min(dTorso, dLeg);
    const armMask = _smoothstep(0.014, -0.014, dArm - armVsBody) * _smoothstep(0.020, 0.004, dArm);

    // 2. Vùng Chân: chỉ những đỉnh thực sự thuộc chân cùng phía (dLeg < dTorso) và tách khe háng
    const legMask = _smoothstep(0.024, -0.024, dLeg - dTorso) * _smoothstep(0.012, 0.044, ax) * (1.0 - armMask);

    // 3. Phân bổ trọng số phần Tay (vai -> khuỷu)
    if (armMask > 0.001) {
        const shIdx = side < 0 ? 3 : 5;
        const elIdx = side < 0 ? 4 : 6;
        const armFull = _distToSegment(
            x, y, z,
            side * bp.armStartX, bp.armStartY, 0,
            side * bp.armEndX, bp.armEndY, 0
        );
        const elbowBlend = _smoothstep(0.42, 0.58, armFull.t);
        w[shIdx] = armMask * (1.0 - elbowBlend);
        w[elIdx] = armMask * elbowBlend;
    }

    // 4. Phân bổ trọng số phần Chân (hông -> gối)
    if (legMask > 0.001) {
        const hipIdx = side < 0 ? 7 : 9;
        const kneeIdx = side < 0 ? 8 : 10;
        const legFull = _distToSegment(
            x, y, z,
            side * bp.legStartX, bp.legStartY, 0,
            side * bp.legEndX, bp.legEndY, 0.006
        );
        const kneeBlend = _smoothstep(0.40, 0.60, legFull.t);
        w[hipIdx] = legMask * (1.0 - kneeBlend);
        w[kneeIdx] = legMask * kneeBlend;
    }

    // 5. Trọng số phần thân & chậu còn lại
    const coreWeight = Math.max(0, 1.0 - armMask - legMask);
    w[0] += coreWeight * (1.0 - torsoFactor);
    w[1] += coreWeight * torsoFactor;

    // Chọn top 4 xương có trọng số lớn nhất và chuẩn hóa tổng = 1
    const pairs = [];
    for (let i = 0; i < 11; i++) {
        if (w[i] > 1e-5) pairs.push([i, w[i]]);
    }
    pairs.sort((a, b) => b[1] - a[1]);
    const top = pairs.slice(0, 4);
    let sum = 0;
    for (let i = 0; i < top.length; i++) sum += top[i][1];
    if (sum < 1e-6) {
        return { idx: [0, 0, 0, 0], wt: [1, 0, 0, 0] };
    }
    const idx = [0, 0, 0, 0];
    const wt = [0, 0, 0, 0];
    for (let i = 0; i < top.length; i++) {
        idx[i] = top[i][0];
        wt[i] = top[i][1] / sum;
    }
    return { idx, wt };
}

// Sinh lưới Surface Nets + làm mượt Taubin + chiếu chính xác lên mặt SDF=0
function _buildSmoothBlankBodyGeometry() {
    if (_cachedBlankBodyGeo) return _cachedBlankBodyGeo.clone();

    const h = 0.019;
    const minX = -0.40, maxX = 0.40;
    const minY = -0.04, maxY = 0.94;
    const minZ = -0.20, maxZ = 0.20;

    const nx = Math.ceil((maxX - minX) / h) + 1;
    const ny = Math.ceil((maxY - minY) / h) + 1;
    const nz = Math.ceil((maxZ - minZ) / h) + 1;

    // 1. Lấy mẫu trường SDF trên lưới 3D
    const field = new Float32Array(nx * ny * nz);
    const gIdx = (x, y, z) => (z * ny + y) * nx + x;

    for (let iz = 0; iz < nz; iz++) {
        const pz = minZ + iz * h;
        for (let iy = 0; iy < ny; iy++) {
            const py = minY + iy * h;
            for (let ix = 0; ix < nx; ix++) {
                const px = minX + ix * h;
                field[gIdx(ix, iy, iz)] = _evalBlankBodySDF(px, py, pz);
            }
        }
    }

    // 2. Tạo 1 đỉnh đối ngẫu cho mỗi ô lưới cắt qua bề mặt (Surface Nets)
    const cxN = nx - 1, cyN = ny - 1, czN = nz - 1;
    const cellVert = new Int32Array(cxN * cyN * czN);
    cellVert.fill(-1);
    const cIdx = (x, y, z) => (z * cyN + y) * cxN + x;

    const verts = []; // [x, y, z, ...]
    const edgeCorners = [
        [0, 1], [2, 3], [4, 5], [6, 7],
        [0, 2], [1, 3], [4, 6], [5, 7],
        [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    const cornerOff = [
        [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
        [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]
    ];
    const cVals = new Float32Array(8);

    for (let iz = 0; iz < czN; iz++) {
        for (let iy = 0; iy < cyN; iy++) {
            for (let ix = 0; ix < cxN; ix++) {
                let mask = 0;
                for (let c = 0; c < 8; c++) {
                    const o = cornerOff[c];
                    const v = field[gIdx(ix + o[0], iy + o[1], iz + o[2])];
                    cVals[c] = v;
                    if (v < 0) mask |= (1 << c);
                }
                if (mask === 0 || mask === 255) continue;

                let sx = 0, sy = 0, sz = 0, count = 0;
                for (let e = 0; e < 12; e++) {
                    const a = edgeCorners[e][0], b = edgeCorners[e][1];
                    const va = cVals[a], vb = cVals[b];
                    if ((va < 0) === (vb < 0)) continue;
                    const t = va / (va - vb);
                    const oa = cornerOff[a], ob = cornerOff[b];
                    sx += oa[0] + (ob[0] - oa[0]) * t;
                    sy += oa[1] + (ob[1] - oa[1]) * t;
                    sz += oa[2] + (ob[2] - oa[2]) * t;
                    count++;
                }
                const inv = 1.0 / count;
                cellVert[cIdx(ix, iy, iz)] = verts.length / 3;
                verts.push(
                    minX + (ix + sx * inv) * h,
                    minY + (iy + sy * inv) * h,
                    minZ + (iz + sz * inv) * h
                );
            }
        }
    }

    // 3. Nối các mặt tứ giác (chia 2 tam giác) qua mọi cạnh đổi dấu
    const indices = [];
    const emitQuad = (v0, v1, v2, v3, flip) => {
        if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
        if (!flip) {
            indices.push(v0, v1, v2, v0, v2, v3);
        } else {
            indices.push(v0, v2, v1, v0, v3, v2);
        }
    };

    for (let iz = 1; iz < czN; iz++) {
        for (let iy = 1; iy < cyN; iy++) {
            for (let ix = 1; ix < cxN; ix++) {
                const v000 = field[gIdx(ix, iy, iz)] < 0;

                // Cạnh song song X: (ix, iy, iz) -> (ix+1, iy, iz)
                if (ix < cxN) {
                    const v100 = field[gIdx(ix + 1, iy, iz)] < 0;
                    if (v000 !== v100) {
                        emitQuad(
                            cellVert[cIdx(ix, iy - 1, iz - 1)],
                            cellVert[cIdx(ix, iy, iz - 1)],
                            cellVert[cIdx(ix, iy, iz)],
                            cellVert[cIdx(ix, iy - 1, iz)],
                            !v000
                        );
                    }
                }
                // Cạnh song song Y: (ix, iy, iz) -> (ix, iy+1, iz)
                if (iy < cyN) {
                    const v010 = field[gIdx(ix, iy + 1, iz)] < 0;
                    if (v000 !== v010) {
                        emitQuad(
                            cellVert[cIdx(ix - 1, iy, iz - 1)],
                            cellVert[cIdx(ix - 1, iy, iz)],
                            cellVert[cIdx(ix, iy, iz)],
                            cellVert[cIdx(ix, iy, iz - 1)],
                            !v000
                        );
                    }
                }
                // Cạnh song song Z: (ix, iy, iz) -> (ix, iy, iz+1)
                if (iz < czN) {
                    const v001 = field[gIdx(ix, iy, iz + 1)] < 0;
                    if (v000 !== v001) {
                        emitQuad(
                            cellVert[cIdx(ix - 1, iy - 1, iz)],
                            cellVert[cIdx(ix, iy - 1, iz)],
                            cellVert[cIdx(ix, iy, iz)],
                            cellVert[cIdx(ix - 1, iy, iz)],
                            !v000
                        );
                    }
                }
            }
        }
    }

    const vCount = verts.length / 3;
    const pos = new Float32Array(verts);

    // 4. Taubin smoothing (3 vòng) + chiếu chính xác lên bề mặt SDF = 0
    const adj = Array.from({ length: vCount }, () => []);
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i], b = indices[i + 1], c = indices[i + 2];
        adj[a].push(b, c);
        adj[b].push(a, c);
        adj[c].push(a, b);
    }

    const tmp = new Float32Array(pos.length);
    const smoothPass = (factor) => {
        for (let i = 0; i < vCount; i++) {
            const nb = adj[i];
            const nLen = nb.length;
            if (nLen === 0) {
                tmp[i * 3] = pos[i * 3];
                tmp[i * 3 + 1] = pos[i * 3 + 1];
                tmp[i * 3 + 2] = pos[i * 3 + 2];
                continue;
            }
            let ax = 0, ay = 0, az = 0;
            for (let j = 0; j < nLen; j++) {
                const k = nb[j] * 3;
                ax += pos[k];
                ay += pos[k + 1];
                az += pos[k + 2];
            }
            const inv = 1.0 / nLen;
            const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
            tmp[i * 3] = px + (ax * inv - px) * factor;
            tmp[i * 3 + 1] = py + (ay * inv - py) * factor;
            tmp[i * 3 + 2] = pz + (az * inv - pz) * factor;
        }
        pos.set(tmp);
    };

    for (let pass = 0; pass < 3; pass++) {
        smoothPass(0.45);
        smoothPass(-0.47);
    }

    // Chiếu đỉnh về chính xác mặt SDF = 0 và tính pháp tuyến giải tích mịn tuyệt đối
    const normals = new Float32Array(vCount * 3);
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);
    const rawWeights = new Float32Array(vCount * 11);
    const rawWeightsTmp = new Float32Array(vCount * 11);
    const grad = [0, 0, 0];

    for (let i = 0; i < vCount; i++) {
        let px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
        for (let iter = 0; iter < 2; iter++) {
            const d = _evalBlankBodySDF(px, py, pz);
            _evalSDFGrad(px, py, pz, grad);
            px -= d * grad[0];
            py -= d * grad[1];
            pz -= d * grad[2];
        }
        pos[i * 3] = px;
        pos[i * 3 + 1] = py;
        pos[i * 3 + 2] = pz;

        _evalSDFGrad(px, py, pz, grad);
        normals[i * 3] = grad[0];
        normals[i * 3 + 1] = grad[1];
        normals[i * 3 + 2] = grad[2];

        const sk = _computeVertexSkinning(px, py, pz);
        for (let k = 0; k < 4; k++) {
            if (sk.wt[k] > 0) rawWeights[i * 11 + sk.idx[k]] += sk.wt[k];
        }
    }

    // 5. Làm mượt trọng số xương dọc theo bề mặt lưới (4 vòng Laplacian diffusion)
    // Tránh tuyệt đối gãy tam giác ở nách/khuỷu/háng và không bao giờ lem qua khoảng trống
    for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < vCount; i++) {
            const nb = adj[i];
            const nLen = nb.length;
            const base = i * 11;
            if (nLen === 0) {
                for (let b = 0; b < 11; b++) rawWeightsTmp[base + b] = rawWeights[base + b];
                continue;
            }
            const inv = 1.0 / nLen;
            for (let b = 0; b < 11; b++) {
                let sumNb = 0;
                for (let j = 0; j < nLen; j++) sumNb += rawWeights[nb[j] * 11 + b];
                rawWeightsTmp[base + b] = rawWeights[base + b] * 0.45 + (sumNb * inv) * 0.55;
            }
        }
        rawWeights.set(rawWeightsTmp);
    }

    // Nén về top-4 xương/đỉnh và chuẩn hóa tổng trọng số = 1
    for (let i = 0; i < vCount; i++) {
        const base = i * 11;
        const pairs = [];
        for (let b = 0; b < 11; b++) {
            const val = rawWeights[base + b];
            if (val > 1e-5) pairs.push([b, val]);
        }
        pairs.sort((a, b) => b[1] - a[1]);
        const top = pairs.slice(0, 4);
        let sum = 0;
        for (let k = 0; k < top.length; k++) sum += top[k][1];
        if (sum < 1e-6) {
            skinIndices[i * 4] = 0;
            skinWeights[i * 4] = 1;
        } else {
            for (let k = 0; k < top.length; k++) {
                skinIndices[i * 4 + k] = top[k][0];
                skinWeights[i * 4 + k] = top[k][1] / sum;
            }
        }
    }

    // Đảm bảo chiều quấn tam giác luôn hướng ra ngoài theo pháp tuyến giải tích
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const fx = uy * vz - uz * vy;
        const fy = uz * vx - ux * vz;
        const fz = ux * vy - uy * vx;
        const nxAvg = normals[a] + normals[b] + normals[c];
        const nyAvg = normals[a + 1] + normals[b + 1] + normals[c + 1];
        const nzAvg = normals[a + 2] + normals[b + 2] + normals[c + 2];
        if (fx * nxAvg + fy * nyAvg + fz * nzAvg < 0) {
            const swap = indices[i + 1];
            indices[i + 1] = indices[i + 2];
            indices[i + 2] = swap;
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    geo.setIndex(indices);
    geo.computeBoundingSphere();

    _cachedBlankBodyGeo = geo;
    return geo.clone();
}

// =========================================================================
// TẠO NHÂN VẬT 3D HOÀN CHỈNH (1 KHỐI SKINNEDMESH MỊN + ĐẦU CẦU TRẮNG TRƠN)
// =========================================================================

function createArticulatedHumanoid(config = {}) {
    const baseColor = typeof config.shirtColor === 'number' ? config.shirtColor : DEFAULT_AVATAR_COLOR;
    const isPlayer = !!config.isPlayer;
    const root = new THREE.Group();
    const c = BLANK_RIG_COORDS;

    // Chất liệu sứ trắng lì mịn (skinning: true bắt buộc cho SkinnedMesh trong Three.js r128)
    const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.58,
        metalness: 0.02,
        skinning: true
    });
    const headMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.58,
        metalness: 0.02
    });
    const shirtMat = bodyMat; // Tương thích API

    // 1. Bóng đổ mềm dưới chân (blob shadow)
    const blobCanvas = document.createElement('canvas');
    blobCanvas.width = 128;
    blobCanvas.height = 128;
    const bCtx = blobCanvas.getContext('2d');
    const bGrad = bCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
    bGrad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
    bGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
    bGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, 0, 128, 128);
    const blobShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.74, 0.54),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobCanvas), transparent: true, depthWrite: false })
    );
    blobShadow.rotation.x = -Math.PI / 2;
    blobShadow.position.y = 0.008;
    root.add(blobShadow);

    // 2. Hệ xương chuẩn (11 THREE.Bone) ở đúng tư thế bind-pose
    const pelvis = new THREE.Bone();
    pelvis.position.set(0, c.pelvisY, 0);

    const torso = new THREE.Bone();
    torso.position.set(0, c.torsoY - c.pelvisY, 0);
    pelvis.add(torso);

    const neck = new THREE.Bone();
    neck.position.set(0, c.neckY - c.torsoY, 0);
    torso.add(neck);

    // Tay trái & phải (bind pose splay ±ARM_BIND_SPLAY)
    const leftShoulder = new THREE.Bone();
    leftShoulder.position.set(-c.shoulderX, c.shoulderY - c.torsoY, 0);
    leftShoulder.rotation.z = -ARM_BIND_SPLAY;
    torso.add(leftShoulder);

    const leftElbow = new THREE.Bone();
    leftElbow.position.set(0, -c.upperArmLen, 0);
    leftShoulder.add(leftElbow);

    const leftHand = new THREE.Group();
    leftHand.position.set(0, -c.forearmLen, 0);
    leftElbow.add(leftHand);

    const rightShoulder = new THREE.Bone();
    rightShoulder.position.set(c.shoulderX, c.shoulderY - c.torsoY, 0);
    rightShoulder.rotation.z = ARM_BIND_SPLAY;
    torso.add(rightShoulder);

    const rightElbow = new THREE.Bone();
    rightElbow.position.set(0, -c.upperArmLen, 0);
    rightShoulder.add(rightElbow);

    const rightHand = new THREE.Group();
    rightHand.position.set(0, -c.forearmLen, 0);
    rightElbow.add(rightHand);

    // Chân trái & phải (bind pose splay ±LEG_BIND_SPLAY)
    const leftHip = new THREE.Bone();
    leftHip.position.set(-c.hipX, c.hipY - c.pelvisY, 0);
    leftHip.rotation.z = -LEG_BIND_SPLAY;
    pelvis.add(leftHip);

    const leftKnee = new THREE.Bone();
    leftKnee.position.set(0, -c.thighLen, 0);
    leftHip.add(leftKnee);

    const leftFoot = new THREE.Group();
    leftFoot.position.set(0, -c.shinLen, 0);
    leftKnee.add(leftFoot);

    const leftSole = new THREE.Object3D();
    leftSole.position.set(0, -c.footSoleOffset, 0);
    leftFoot.add(leftSole);

    const rightHip = new THREE.Bone();
    rightHip.position.set(c.hipX, c.hipY - c.pelvisY, 0);
    rightHip.rotation.z = LEG_BIND_SPLAY;
    pelvis.add(rightHip);

    const rightKnee = new THREE.Bone();
    rightKnee.position.set(0, -c.thighLen, 0);
    rightHip.add(rightKnee);

    const rightFoot = new THREE.Group();
    rightFoot.position.set(0, -c.shinLen, 0);
    rightKnee.add(rightFoot);

    const rightSole = new THREE.Object3D();
    rightSole.position.set(0, -c.footSoleOffset, 0);
    rightFoot.add(rightSole);

    // 3. Lưới cơ thể liền khối SkinnedMesh (0 đường nối eo/vai/háng!)
    const bodyGeo = _buildSmoothBlankBodyGeometry();
    const bodyMesh = new THREE.SkinnedMesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.frustumCulled = false;

    bodyMesh.add(pelvis);
    root.add(bodyMesh);
    root.updateMatrixWorld(true);

    const bones = [
        pelvis, torso, neck,
        leftShoulder, leftElbow, rightShoulder, rightElbow,
        leftHip, leftKnee, rightHip, rightKnee
    ];
    const skeleton = new THREE.Skeleton(bones);
    bodyMesh.bind(skeleton);

    // 4. Đầu cầu lớn trắng mịn tuyệt đối đặt khít trên rãnh vai
    const head = new THREE.Group();
    head.position.set(0, 0.278, 0);
    neck.add(head);

    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 44, 34), headMat);
    headSphere.scale.set(1.0, 1.025, 0.985);
    headSphere.castShadow = true;
    headSphere.receiveShadow = true;
    head.add(headSphere);

    // 5. Đạo cụ quẩy gắn tay phải & eo (chỉ hiện khi bật dance mode tương ứng)
    const lightstickProp = new THREE.Group();
    const lsHandle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.016, 0.12, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    lsHandle.rotation.x = Math.PI / 2;
    lightstickProp.add(lsHandle);
    const lsBlade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.018, 0.26, 12),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0x38bdf8, emissiveIntensity: 3.2, roughness: 0.1 })
    );
    lsBlade.rotation.x = Math.PI / 2;
    lsBlade.position.z = 0.18;
    lightstickProp.add(lsBlade);

    const lsGlowCanvas = document.createElement('canvas');
    lsGlowCanvas.width = 128;
    lsGlowCanvas.height = 128;
    const lgCtx = lsGlowCanvas.getContext('2d');
    const lgGrad = lgCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
    lgGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
    lgGrad.addColorStop(0.35, 'rgba(56,189,248,0.65)');
    lgGrad.addColorStop(1, 'rgba(56,189,248,0)');
    lgCtx.fillStyle = lgGrad;
    lgCtx.fillRect(0, 0, 128, 128);
    const lsGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lsGlowCanvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    lsGlowSprite.scale.set(0.45, 0.45, 1);
    lsGlowSprite.position.z = 0.26;
    lightstickProp.add(lsGlowSprite);
    lightstickProp.position.set(0, -0.02, 0.05);
    lightstickProp.visible = false;
    rightHand.add(lightstickProp);

    const fanProp = new THREE.Group();
    const fanMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x881337, emissiveIntensity: 0.4, side: THREE.DoubleSide, roughness: 0.4 });
    const fanMesh = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16, 0, Math.PI * 0.78), fanMat);
    fanMesh.rotation.z = -Math.PI * 0.39;
    fanProp.add(fanMesh);
    const fanRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.01), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
    fanRib.position.y = 0.04;
    fanProp.add(fanRib);
    fanProp.position.set(0, -0.02, 0.05);
    fanProp.rotation.x = Math.PI / 2;
    fanProp.visible = false;
    rightHand.add(fanProp);

    const towelProp = new THREE.Group();
    const towelGeo = new THREE.PlaneGeometry(0.28, 0.14, 6, 3);
    towelGeo.translate(0.14, 0, 0);
    const towelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.8 });
    const towelMesh = new THREE.Mesh(towelGeo, towelMat);
    towelProp.add(towelMesh);
    towelProp.position.set(0, -0.02, 0.04);
    towelProp.visible = false;
    rightHand.add(towelProp);

    const ribbonGeo = new THREE.PlaneGeometry(0.055, 0.44, 2, 10);
    ribbonGeo.translate(0, -0.22, 0);
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.4, side: THREE.DoubleSide, roughness: 0.5 });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.position.set(0, 0.06, -0.13);
    ribbonMesh.visible = false;
    pelvis.add(ribbonMesh);

    // 6. Hào quang Thiền & vòng Mic nói chuyện
    const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.015, 12, 32),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0 })
    );
    halo.position.set(0, 1.54, 0);
    halo.rotation.x = Math.PI / 2;
    halo.visible = true;
    root.add(halo);

    const micRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.48, 32),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    micRing.rotation.x = -Math.PI / 2;
    micRing.position.y = 0.025;
    micRing.visible = false;
    root.add(micRing);

    let nameTag = null;
    if (!isPlayer && config.labelName) {
        nameTag = createNameTagSprite(config.labelName, config.labelRole || 'guest');
        nameTag.position.set(0, 1.76, 0);
        root.add(nameTag);
    }

    const firstPersonHideList = [head];

    const rig = {
        root,
        avatarType: 'blank',
        bodyMesh,
        skeleton,
        pelvis,
        torso,
        head,
        neck,
        shirtMat,
        bodyMat,
        headMat,
        nameTag,
        blobShadow,
        leftShoulder,
        leftElbow,
        leftHand,
        rightShoulder,
        rightElbow,
        rightHand,
        leftHip,
        leftKnee,
        leftFoot,
        leftSole,
        rightHip,
        rightKnee,
        rightFoot,
        rightSole,
        lightstickProp,
        fanProp,
        towelProp,
        ribbonMesh,
        lsGlowSprite,
        firstPersonHideList,
        halo,
        micRing
    };

    if (typeof currentMode === 'string') {
        setRigOutfitMode(rig, currentMode === 'temple' ? 'temple' : 'meeting');
    }
    return rig;
}

function setRigOutfitMode() {
    // Giữ nguyên tạo hình trắng trơn tinh giản ở cả chế độ Họp và Chùa
}

function setRigShirtColor(rig, hexColor) {
    if (!rig || typeof hexColor !== 'number') return;
    if (rig.bodyMat) rig.bodyMat.color.setHex(hexColor);
    if (rig.headMat) rig.headMat.color.setHex(hexColor);
}

function setRigPropVisible(rig, propType) {
    if (!rig) return;
    if (rig.lightstickProp) rig.lightstickProp.visible = (propType === 'lightstick');
    if (rig.fanProp) rig.fanProp.visible = (propType === 'fan');
    if (rig.towelProp) rig.towelProp.visible = (propType === 'towel');
    if (rig.ribbonMesh) rig.ribbonMesh.visible = (propType === 'ribbon');
}

function pinRigFeetToGround(rig, extraLift = 0) {
    if (!rig || !rig.leftSole || !rig.rightSole || !rig.root || !rig.pelvis) return;
    rig.root.updateMatrixWorld(true);
    const lY = rig.leftSole.getWorldPosition(new THREE.Vector3()).y;
    const rY = rig.rightSole.getWorldPosition(new THREE.Vector3()).y;
    const minSoleY = Math.min(lY, rY);
    const targetGroundY = rig.root.position.y + extraLift;
    const err = minSoleY - targetGroundY;
    rig.pelvis.position.y -= err;
    if (rig.blobShadow) {
        rig.blobShadow.position.y = Math.max(0.008, extraLift * 0.08);
        const s = Math.max(0.55, 1.0 - extraLift * 0.45);
        rig.blobShadow.scale.set(s, s, 1);
    }
}

function preventArmHeadCollision(rig) {
    if (!rig) return;
    [rig.leftShoulder, rig.rightShoulder].forEach((sh, idx) => {
        if (!sh) return;
        const sign = idx === 0 ? -1 : 1;
        if (Math.abs(sh.rotation.x) > 1.2 || sh.rotation.z * sign > 1.35) {
            sh.rotation.z += sign * 0.12;
        }
    });
}

function updateBabyDynamicRibbon(rig, t) {
    if (!rig || !rig.ribbonMesh || !rig.ribbonMesh.visible) return;
    rig.ribbonMesh.rotation.z = Math.sin(t * 7.2) * 0.35;
    rig.ribbonMesh.rotation.x = 0.24 + Math.cos(t * 5.6) * 0.16;
}

// =========================================================================
// DAMPING & HÀM CHUYỂN ĐỘNG HÌNH THỂ (POSES & ANIMATION)
// =========================================================================

function dampEuler(euler, tx, ty, tz, speed, dt) {
    const f = 1 - Math.exp(-speed * Math.min(dt, 0.05));
    euler.x += (tx - euler.x) * f;
    euler.y += (ty - euler.y) * f;
    euler.z += (tz - euler.z) * f;
}

function dampVec3(vec, tx, ty, tz, speed, dt) {
    const f = 1 - Math.exp(-speed * Math.min(dt, 0.05));
    vec.x += (tx - vec.x) * f;
    vec.y += (ty - vec.y) * f;
    vec.z += (tz - vec.z) * f;
}

function dampAngle(cur, target, speed, dt) {
    const f = 1 - Math.exp(-speed * Math.min(dt, 0.05));
    let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * f;
}

function smoothWindow(x, start, end) {
    if (x <= start || x >= end) return 0;
    const mid = (start + end) * 0.5;
    const half = (end - start) * 0.5;
    const u = 1 - Math.abs(x - mid) / half;
    return u * u * (3 - 2 * u);
}

function lerpVal(a, b, t) {
    return a + (b - a) * t;
}

function applyIdlePoseToRig(rig, elapsed = 0, delta = 0.016, handRaised = false) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    const breath = Math.sin(elapsed * 2.1);
    const sway = Math.sin(elapsed * 1.15);

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + breath * 0.005, 0, 12, delta);
    dampEuler(rig.pelvis.rotation, 0, sway * 0.022, 0, 10, delta);
    dampEuler(rig.torso.rotation, breath * 0.016, 0, sway * 0.014, 10, delta);
    dampEuler(rig.head.rotation, breath * 0.018 + Math.sin(elapsed * 0.8) * 0.022, Math.sin(elapsed * 0.65) * 0.04, sway * 0.016, 8, delta);

    dampEuler(rig.leftShoulder.rotation, 0.02 + breath * 0.015, 0, -ARM_BIND_SPLAY - breath * 0.012, 11, delta);
    dampEuler(rig.leftElbow.rotation, -0.04, 0, 0, 11, delta);

    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, 0.02 + breath * 0.015, 0, ARM_BIND_SPLAY + breath * 0.012, 11, delta);
        dampEuler(rig.rightElbow.rotation, -0.04, 0, 0, 11, delta);
    }

    dampEuler(rig.leftHip.rotation, 0, 0, -LEG_BIND_SPLAY, 12, delta);
    dampEuler(rig.leftKnee.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.leftFoot.rotation, 0, 0, 0, 12, delta);

    dampEuler(rig.rightHip.rotation, 0, 0, LEG_BIND_SPLAY, 12, delta);
    dampEuler(rig.rightKnee.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.rightFoot.rotation, 0, 0, 0, 12, delta);

    pinRigFeetToGround(rig);
}

function applyWalkRunPoseToRig(rig, elapsed = 0, delta = 0.016, moveMag = 1, isRunning = false, turnBank = 0, handRaised = false) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;

    const freq = isRunning ? 11.2 : 7.6;
    const phase = elapsed * freq;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const blend = Math.min(1, moveMag);

    const strideAmp = (isRunning ? 0.62 : 0.40) * blend;
    const kneeAmp = (isRunning ? 0.85 : 0.50) * blend;
    const armAmp = (isRunning ? 0.68 : 0.38) * blend;
    const bounce = Math.abs(s) * (isRunning ? 0.034 : 0.016) * blend;
    const leanFwd = (isRunning ? 0.14 : 0.05) * blend;
    const bank = Math.max(-0.18, Math.min(0.18, turnBank || 0));

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + bounce, 0, 18, delta);
    dampEuler(rig.pelvis.rotation, 0, -s * 0.07 * blend, bank * 0.4, 16, delta);
    dampEuler(rig.torso.rotation, leanFwd, s * 0.09 * blend, -s * 0.035 * blend + bank * 0.22, 16, delta);
    dampEuler(rig.head.rotation, -leanFwd * 0.45, -s * 0.05 * blend, 0, 14, delta);

    dampEuler(rig.leftShoulder.rotation, -s * armAmp + 0.06, 0, -ARM_BIND_SPLAY, 18, delta);
    dampEuler(rig.leftElbow.rotation, isRunning ? -0.68 : -0.22 - Math.max(0, -s) * 0.14, 0, 0, 18, delta);

    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, s * armAmp + 0.06, 0, ARM_BIND_SPLAY, 18, delta);
        dampEuler(rig.rightElbow.rotation, isRunning ? -0.68 : -0.22 - Math.max(0, s) * 0.14, 0, 0, 18, delta);
    }

    const lHipX = s * strideAmp;
    const rHipX = -s * strideAmp;
    const lKnee = Math.max(0.02, -c * kneeAmp + 0.12 * blend);
    const rKnee = Math.max(0.02, c * kneeAmp + 0.12 * blend);

    dampEuler(rig.leftHip.rotation, lHipX, 0, -LEG_BIND_SPLAY * 0.85, 18, delta);
    dampEuler(rig.leftKnee.rotation, lKnee, 0, 0, 18, delta);
    dampEuler(rig.leftFoot.rotation, -lHipX * 0.35, 0, 0, 18, delta);

    dampEuler(rig.rightHip.rotation, rHipX, 0, LEG_BIND_SPLAY * 0.85, 18, delta);
    dampEuler(rig.rightKnee.rotation, rKnee, 0, 0, 18, delta);
    dampEuler(rig.rightFoot.rotation, -rHipX * 0.35, 0, 0, 18, delta);

    pinRigFeetToGround(rig, isRunning ? bounce * 0.65 : 0);
}

function applyRaisedHandOverlay(rig, elapsed = 0, alpha = 1) {
    if (!rig || !rig.rightShoulder) return;
    const wave = Math.sin(elapsed * 5.2) * 0.12;
    rig.rightShoulder.rotation.x = lerpVal(rig.rightShoulder.rotation.x, -2.05, alpha);
    rig.rightShoulder.rotation.z = lerpVal(rig.rightShoulder.rotation.z, 0.52 + wave, alpha);
    rig.rightElbow.rotation.x = lerpVal(rig.rightElbow.rotation.x, -0.32, alpha);
    preventArmHeadCollision(rig);
}

function applyJumpOverlay(rig, jumpY = 0, jumpVel = 0, delta = 0.016) {
    if (!rig) return;
    const tuck = Math.max(0, Math.min(1, jumpY * 1.1));
    if (jumpY > 0.015) {
        dampEuler(rig.leftHip.rotation, -0.42 * tuck, 0, -LEG_BIND_SPLAY, 16, delta);
        dampEuler(rig.leftKnee.rotation, 0.68 * tuck, 0, 0, 16, delta);
        dampEuler(rig.rightHip.rotation, -0.42 * tuck, 0, LEG_BIND_SPLAY, 16, delta);
        dampEuler(rig.rightKnee.rotation, 0.68 * tuck, 0, 0, 16, delta);
        dampEuler(rig.leftShoulder.rotation, -0.32 * tuck, 0, -ARM_BIND_SPLAY - 0.48 * tuck, 16, delta);
        dampEuler(rig.rightShoulder.rotation, -0.32 * tuck, 0, ARM_BIND_SPLAY + 0.48 * tuck, 16, delta);
        rig.pelvis.position.y = BLANK_PELVIS_Y;
    }
    if (rig.blobShadow) {
        const s = Math.max(0.45, 1.0 - jumpY * 0.45);
        rig.blobShadow.scale.set(s, s, 1);
    }
}

function applySittingPoseToRig(rig, elapsed = 0, delta = 0.016, handRaised = false) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    const breath = Math.sin(elapsed * 2.0) * 0.014;

    dampVec3(rig.pelvis.position, 0, 0.41, 0, 12, delta);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.torso.rotation, 0.04 + breath, 0, 0, 12, delta);
    dampEuler(rig.head.rotation, breath * 0.8, Math.sin(elapsed * 0.7) * 0.05, 0, 10, delta);

    dampEuler(rig.leftShoulder.rotation, -0.30, 0, -0.32, 12, delta);
    dampEuler(rig.leftElbow.rotation, -0.48, 0, 0, 12, delta);
    if (!handRaised) {
        dampEuler(rig.rightShoulder.rotation, -0.30, 0, 0.32, 12, delta);
        dampEuler(rig.rightElbow.rotation, -0.48, 0, 0, 12, delta);
    }

    dampEuler(rig.leftHip.rotation, -1.38, 0, -LEG_BIND_SPLAY, 14, delta);
    dampEuler(rig.leftKnee.rotation, 1.40, 0, 0, 14, delta);
    dampEuler(rig.leftFoot.rotation, 0, 0, 0, 14, delta);

    dampEuler(rig.rightHip.rotation, -1.38, 0, LEG_BIND_SPLAY, 14, delta);
    dampEuler(rig.rightKnee.rotation, 1.40, 0, 0, 14, delta);
    dampEuler(rig.rightFoot.rotation, 0, 0, 0, 14, delta);
}

function applyMeditatePoseToRig(rig, elapsed = 0, delta = 0.016) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    const breath = Math.sin(elapsed * 1.35) * 0.016;
    if (rig.halo) {
        rig.halo.material.opacity = Math.min(0.85, (rig.halo.material.opacity || 0) + delta * 1.5);
        rig.halo.position.y = 1.22 + breath * 0.8;
    }

    dampVec3(rig.pelvis.position, 0, 0.19, 0, 10, delta);
    dampEuler(rig.pelvis.rotation, 0, 0, 0, 10, delta);
    dampEuler(rig.torso.rotation, 0.02 + breath, 0, 0, 10, delta);
    dampEuler(rig.head.rotation, 0.10 + breath * 0.6, 0, 0, 10, delta);

    dampEuler(rig.leftShoulder.rotation, -0.34, -0.18, -0.30, 10, delta);
    dampEuler(rig.leftElbow.rotation, -0.78, 0, 0, 10, delta);
    dampEuler(rig.rightShoulder.rotation, -0.34, 0.18, 0.30, 10, delta);
    dampEuler(rig.rightElbow.rotation, -0.78, 0, 0, 10, delta);

    dampEuler(rig.leftHip.rotation, -1.24, -0.50, -0.30, 12, delta);
    dampEuler(rig.leftKnee.rotation, 1.82, 0, 0, 12, delta);
    dampEuler(rig.rightHip.rotation, -1.24, 0.50, 0.30, 12, delta);
    dampEuler(rig.rightKnee.rotation, 1.82, 0, 0, 12, delta);
}

function applyBowPoseToRig(rig, timer = 0, elapsed = 0, delta = 0.016) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    const p = Math.min(1, Math.max(0, timer || 0) / 1.8);
    const bowCurve = Math.sin(p * Math.PI);

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y - 0.03 * bowCurve, 0, 12, delta);
    dampEuler(rig.torso.rotation, 0.64 * bowCurve, 0, 0, 12, delta);
    dampEuler(rig.head.rotation, 0.22 * bowCurve, 0, 0, 12, delta);

    dampEuler(rig.leftShoulder.rotation, -0.78 * bowCurve - 0.04, 0.30 * bowCurve, -0.24, 12, delta);
    dampEuler(rig.leftElbow.rotation, -0.76 * bowCurve - 0.06, 0, 0, 12, delta);
    dampEuler(rig.rightShoulder.rotation, -0.78 * bowCurve - 0.04, -0.30 * bowCurve, 0.24, 12, delta);
    dampEuler(rig.rightElbow.rotation, -0.76 * bowCurve - 0.06, 0, 0, 12, delta);

    dampEuler(rig.leftHip.rotation, -0.06 * bowCurve, 0, -LEG_BIND_SPLAY, 12, delta);
    dampEuler(rig.leftKnee.rotation, 0.12 * bowCurve, 0, 0, 12, delta);
    dampEuler(rig.rightHip.rotation, -0.06 * bowCurve, 0, LEG_BIND_SPLAY, 12, delta);
    dampEuler(rig.rightKnee.rotation, 0.12 * bowCurve, 0, 0, 12, delta);
    pinRigFeetToGround(rig);
}

function applyGasshoPoseToRig(rig, timer = 0, elapsed = 0, delta = 0.016) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    const breath = Math.sin(elapsed * 1.8) * 0.014;

    dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y, 0, 12, delta);
    dampEuler(rig.torso.rotation, 0.08 + breath, 0, 0, 12, delta);
    dampEuler(rig.head.rotation, 0.12 + breath * 0.5, 0, 0, 12, delta);

    dampEuler(rig.leftShoulder.rotation, -0.82, 0.36, -0.20, 14, delta);
    dampEuler(rig.leftElbow.rotation, -0.88, 0, 0, 14, delta);
    dampEuler(rig.rightShoulder.rotation, -0.82, -0.36, 0.20, 14, delta);
    dampEuler(rig.rightElbow.rotation, -0.88, 0, 0, 14, delta);

    dampEuler(rig.leftHip.rotation, 0, 0, -LEG_BIND_SPLAY, 12, delta);
    dampEuler(rig.leftKnee.rotation, 0, 0, 0, 12, delta);
    dampEuler(rig.rightHip.rotation, 0, 0, LEG_BIND_SPLAY, 12, delta);
    dampEuler(rig.rightKnee.rotation, 0, 0, 0, 12, delta);
    pinRigFeetToGround(rig);
}

function resetStandingPose(rig) {
    if (!rig) return;
    setRigPropVisible(rig, 'none');
    if (rig.halo) rig.halo.material.opacity = 0;
    rig.pelvis.position.set(0, BLANK_PELVIS_Y, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.torso.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, 0, 0);
    rig.leftShoulder.rotation.set(0, 0, -ARM_BIND_SPLAY);
    rig.leftElbow.rotation.set(0, 0, 0);
    rig.rightShoulder.rotation.set(0, 0, ARM_BIND_SPLAY);
    rig.rightElbow.rotation.set(0, 0, 0);
    rig.leftHip.rotation.set(0, 0, -LEG_BIND_SPLAY);
    rig.leftKnee.rotation.set(0, 0, 0);
    rig.leftFoot.rotation.set(0, 0, 0);
    rig.rightHip.rotation.set(0, 0, LEG_BIND_SPLAY);
    rig.rightKnee.rotation.set(0, 0, 0);
    rig.rightFoot.rotation.set(0, 0, 0);
    pinRigFeetToGround(rig);
}

// =========================================================================
// HỆ THỐNG ĐỘNG TÁC QUẨY / NHẢY (DANCES & JUMP)
// =========================================================================

const DANCE_LABELS = {
    lightstick: '🪄 Vẫy lightstick',
    fan: '🪭 Phẩy quạt',
    towel: '🧣 Vẫy khăn',
    hiphop: '🕺 Hip hop',
    run: '🏃 Chạy tại chỗ',
    breakdance: '🌪️ Breakdance',
    dieu_no: '✨ Điệu nợ'
};

function triggerDanceMove(danceKey) {
    if (charState.action === 'SIT' || charState.action === 'MEDITATE') {
        charState.action = 'IDLE';
    }
    if (!DANCE_LABELS[danceKey]) return;
    if (charState.action === 'DANCE' && charState.dance === danceKey) {
        charState.action = 'IDLE';
        charState.dance = null;
        if (playerRig) setRigPropVisible(playerRig, 'none');
        showToast('⏸ Đã dừng điệu nhảy');
    } else {
        charState.action = 'DANCE';
        charState.dance = danceKey;
        charState.danceStartTime = performance.now() * 0.001;
        showToast(`🔥 Đang quẩy: ${DANCE_LABELS[danceKey]}`);
    }
    updateWorldModeUI();
    broadcastMyState(true);
}

function triggerAvatarJump() {
    if (charState.jumpY > 0.05) return;
    if (charState.action === 'SIT' || charState.action === 'MEDITATE') {
        charState.action = 'IDLE';
        updateWorldModeUI();
    }
    charState.jumpVel = 5.4;
    charState.jumpY = 0.01;
    broadcastMyState(true);
}

function applyDanceAnimationToRig(rig, danceMode, t = 0, dt = 0.016) {
    if (!rig) return;
    if (rig.halo) rig.halo.material.opacity = 0;

    if (danceMode === 'fan') setRigPropVisible(rig, 'fan');
    else if (danceMode === 'towel') setRigPropVisible(rig, 'towel');
    else if (danceMode === 'lightstick') setRigPropVisible(rig, 'lightstick');
    else if (danceMode === 'dieu_no') setRigPropVisible(rig, 'ribbon');
    else setRigPropVisible(rig, 'none');

    let lift = 0;

    if (danceMode === 'lightstick') {
        const beat = Math.sin(t * 7.2);
        const hop = Math.abs(Math.sin(t * 3.6)) * 0.04;
        lift = hop;
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + hop, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.05, beat * 0.14, beat * 0.08, 16, dt);
        dampEuler(rig.head.rotation, beat * 0.12, -beat * 0.08, 0, 14, dt);
        dampEuler(rig.rightShoulder.rotation, -1.85 + beat * 0.36, 0, 0.50 + Math.cos(t * 7.2) * 0.25, 18, dt);
        dampEuler(rig.rightElbow.rotation, -0.42, 0, 0, 18, dt);
        dampEuler(rig.leftShoulder.rotation, -0.38, 0, -0.48 - beat * 0.18, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.60, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, Math.max(0, -beat) * 0.16, 0, -LEG_BIND_SPLAY, 16, dt);
        dampEuler(rig.leftKnee.rotation, Math.max(0, -beat) * 0.28, 0, 0, 16, dt);
        dampEuler(rig.rightHip.rotation, Math.max(0, beat) * 0.16, 0, LEG_BIND_SPLAY, 16, dt);
        dampEuler(rig.rightKnee.rotation, Math.max(0, beat) * 0.28, 0, 0, 16, dt);
        if (rig.lsGlowSprite) rig.lsGlowSprite.material.opacity = 0.75 + Math.sin(t * 14) * 0.25;
    } else if (danceMode === 'fan') {
        const fan = Math.sin(t * 9.5);
        const sway = Math.sin(t * 3.8);
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + Math.abs(sway) * 0.02, 0, 14, dt);
        dampEuler(rig.torso.rotation, 0.04, sway * 0.22, sway * 0.08, 14, dt);
        dampEuler(rig.head.rotation, 0.06, -sway * 0.15, sway * 0.06, 12, dt);
        dampEuler(rig.rightShoulder.rotation, -1.25 + fan * 0.28, -0.25, 0.48 + fan * 0.22, 18, dt);
        dampEuler(rig.rightElbow.rotation, -0.82 - fan * 0.22, 0, 0, 18, dt);
        dampEuler(rig.leftShoulder.rotation, -0.24, 0.24, -0.42, 14, dt);
        dampEuler(rig.leftElbow.rotation, -0.90, 0, 0, 14, dt);
        dampEuler(rig.leftHip.rotation, 0.06 * sway, 0, -LEG_BIND_SPLAY, 14, dt);
        dampEuler(rig.leftKnee.rotation, 0.12, 0, 0, 14, dt);
        dampEuler(rig.rightHip.rotation, -0.06 * sway, 0, LEG_BIND_SPLAY, 14, dt);
        dampEuler(rig.rightKnee.rotation, 0.12, 0, 0, 14, dt);
    } else if (danceMode === 'towel') {
        const spin = t * 9.2;
        const hop = Math.abs(Math.sin(t * 4.6)) * 0.055;
        lift = hop;
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + hop, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.06, Math.sin(t * 4.6) * 0.18, 0, 16, dt);
        dampEuler(rig.head.rotation, Math.sin(t * 4.6) * 0.12, 0, 0, 14, dt);
        dampEuler(rig.rightShoulder.rotation, -2.02 + Math.cos(spin) * 0.42, 0, 0.56 + Math.sin(spin) * 0.38, 20, dt);
        dampEuler(rig.rightElbow.rotation, -0.32, 0, 0, 20, dt);
        dampEuler(rig.leftShoulder.rotation, -0.48, 0, -0.62, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.52, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, 0.18 * Math.sin(t * 4.6), 0, -LEG_BIND_SPLAY, 16, dt);
        dampEuler(rig.rightHip.rotation, -0.18 * Math.sin(t * 4.6), 0, LEG_BIND_SPLAY, 16, dt);
    } else if (danceMode === 'hiphop') {
        const groove = Math.sin(t * 6.5);
        const bounce = Math.abs(Math.sin(t * 6.5)) * 0.045;
        dampVec3(rig.pelvis.position, groove * 0.03, BLANK_PELVIS_Y - 0.03 + bounce, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.12 + bounce * 1.4, groove * 0.24, groove * 0.12, 16, dt);
        dampEuler(rig.head.rotation, 0.12 * Math.sin(t * 13), -groove * 0.12, 0, 16, dt);
        dampEuler(rig.leftShoulder.rotation, -0.65 + groove * 0.45, 0, -0.52, 16, dt);
        dampEuler(rig.leftElbow.rotation, -1.00, 0, 0, 16, dt);
        dampEuler(rig.rightShoulder.rotation, -0.65 - groove * 0.45, 0, 0.52, 16, dt);
        dampEuler(rig.rightElbow.rotation, -1.00, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, -0.18 + Math.max(0, groove) * 0.22, 0, -0.12, 16, dt);
        dampEuler(rig.leftKnee.rotation, 0.36 + Math.max(0, groove) * 0.25, 0, 0, 16, dt);
        dampEuler(rig.rightHip.rotation, -0.18 + Math.max(0, -groove) * 0.22, 0, 0.12, 16, dt);
        dampEuler(rig.rightKnee.rotation, 0.36 + Math.max(0, -groove) * 0.25, 0, 0, 16, dt);
    } else if (danceMode === 'run') {
        const p = t * 11.5;
        const s = Math.sin(p);
        const c = Math.cos(p);
        lift = Math.abs(s) * 0.04;
        dampVec3(rig.pelvis.position, 0, BLANK_PELVIS_Y + lift, 0, 18, dt);
        dampEuler(rig.torso.rotation, 0.16, s * 0.15, 0, 18, dt);
        dampEuler(rig.head.rotation, -0.06, -s * 0.08, 0, 16, dt);
        dampEuler(rig.leftShoulder.rotation, -s * 0.80, 0, -ARM_BIND_SPLAY, 20, dt);
        dampEuler(rig.leftElbow.rotation, -1.05, 0, 0, 20, dt);
        dampEuler(rig.rightShoulder.rotation, s * 0.80, 0, ARM_BIND_SPLAY, 20, dt);
        dampEuler(rig.rightElbow.rotation, -1.05, 0, 0, 20, dt);
        dampEuler(rig.leftHip.rotation, s * 0.68 - 0.15, 0, -LEG_BIND_SPLAY * 0.85, 20, dt);
        dampEuler(rig.leftKnee.rotation, Math.max(0.1, -c * 0.90 + 0.28), 0, 0, 20, dt);
        dampEuler(rig.rightHip.rotation, -s * 0.68 - 0.15, 0, LEG_BIND_SPLAY * 0.85, 20, dt);
        dampEuler(rig.rightKnee.rotation, Math.max(0.1, c * 0.90 + 0.28), 0, 0, 20, dt);
    } else if (danceMode === 'breakdance') {
        const spin = t * 4.8;
        const kick = Math.sin(t * 9.6);
        dampVec3(rig.pelvis.position, 0, 0.36 + Math.abs(kick) * 0.05, 0, 16, dt);
        dampEuler(rig.pelvis.rotation, 0.25, spin, 0.12, 16, dt);
        dampEuler(rig.torso.rotation, 0.22, Math.sin(spin) * 0.25, 0, 16, dt);
        dampEuler(rig.head.rotation, -0.18, 0, 0, 14, dt);
        dampEuler(rig.leftShoulder.rotation, -1.25, 0, -0.78, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.35, 0, 0, 16, dt);
        dampEuler(rig.rightShoulder.rotation, -1.25, 0, 0.78, 16, dt);
        dampEuler(rig.rightElbow.rotation, -0.35, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, -0.85 + Math.max(0, kick) * 0.55, 0, -0.24, 18, dt);
        dampEuler(rig.leftKnee.rotation, 0.75 - Math.max(0, kick) * 0.55, 0, 0, 18, dt);
        dampEuler(rig.rightHip.rotation, -0.85 + Math.max(0, -kick) * 0.55, 0, 0.24, 18, dt);
        dampEuler(rig.rightKnee.rotation, 0.75 - Math.max(0, -kick) * 0.55, 0, 0, 18, dt);
    } else if (danceMode === 'dieu_no') {
        const w = Math.sin(t * 5.4);
        const hop = Math.abs(Math.sin(t * 5.4)) * 0.032;
        lift = hop;
        dampVec3(rig.pelvis.position, w * 0.02, BLANK_PELVIS_Y + hop, 0, 16, dt);
        dampEuler(rig.torso.rotation, 0.05, w * 0.28, w * 0.12, 16, dt);
        dampEuler(rig.head.rotation, Math.sin(t * 10.8) * 0.08, -w * 0.12, w * 0.14, 14, dt);
        dampEuler(rig.leftShoulder.rotation, -1.32 + w * 0.28, 0.2, -0.78, 16, dt);
        dampEuler(rig.leftElbow.rotation, -0.55, 0, 0, 16, dt);
        dampEuler(rig.rightShoulder.rotation, -1.32 - w * 0.28, -0.2, 0.78, 16, dt);
        dampEuler(rig.rightElbow.rotation, -0.55, 0, 0, 16, dt);
        dampEuler(rig.leftHip.rotation, Math.max(0, w) * 0.28, 0, -LEG_BIND_SPLAY, 16, dt);
        dampEuler(rig.leftKnee.rotation, Math.max(0, w) * 0.45, 0, 0, 16, dt);
        dampEuler(rig.rightHip.rotation, Math.max(0, -w) * 0.28, 0, LEG_BIND_SPLAY, 16, dt);
        dampEuler(rig.rightKnee.rotation, Math.max(0, -w) * 0.45, 0, 0, 16, dt);
        updateBabyDynamicRibbon(rig, t);
    }

    preventArmHeadCollision(rig);
    if (danceMode !== 'breakdance') {
        pinRigFeetToGround(rig, lift);
    }
}

function toggleCameraViewMode() {
    cameraViewMode = cameraViewMode === '3rd' ? '1st' : '3rd';
    if (playerRig && playerRig.firstPersonHideList) {
        const show = cameraViewMode !== '1st';
        playerRig.firstPersonHideList.forEach(mesh => {
            if (mesh) mesh.visible = show;
        });
    }
    const btn = document.getElementById('hud-cam-btn');
    if (btn) {
        btn.innerText = cameraViewMode === '1st' ? '👁️ Góc nhìn: 1st' : '🎥 Góc nhìn: 3rd';
    }
    showToast(cameraViewMode === '1st' ? '👁️ Đã chuyển sang góc nhìn Thứ 1' : '🎥 Đã chuyển sang góc nhìn Thứ 3');
}
