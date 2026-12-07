/**
 * 开场：浅金星星从树底沿螺旋升到树顶，留下一条光带和星尘，
 * 粒子再飞回各自的位置，然后标题淡入。配色仍是现在这套花瓣粉彩。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { controls, mainGroup } from './scene.js';
import { particleSystem } from './particle.js';
import { getStar } from './tree.js';

const APPEAR = 0.7;
const SPIRAL = 3.3;
const ASSEMBLE = 2.6;
const TITLE = 1.15;
const TURNS = 4.2;

const _helix = new THREE.Vector3();

let elapsed = 0;
let running = false;
let onDone = null;
let firstPlay = true;
let restPos = null;
let ribbon = null;
let ribbonMat = null;
let fallMesh = null;
let fallMat = null;
let fallState = null;

export function isIntroRunning() {
    return running;
}

/** @param {{ onDone?: (info: { firstPlay: boolean }) => void }} [hooks] */
export function startIntro(hooks = {}) {
    onDone = hooks.onDone || null;
    firstPlay = true;
    begin();
}

export function replayIntro(hooks = {}) {
    if (hooks.onDone) onDone = hooks.onDone;
    firstPlay = false;
    begin();
}

function begin() {
    const star = getStar();
    if (!star || !mainGroup) return;

    if (!restPos) restPos = star.position.clone();
    ensureRibbon();
    assignIntroSlots();

    elapsed = 0;
    running = true;
    STATE.introPlaying = true;
    STATE.introReveal = 0;
    STATE.introAssemble = 0;
    STATE.mode = 'TREE';
    STATE.focusTarget = null;
    STATE.hand.detected = false;

    document.body.classList.add('intro-active');
    document.body.classList.remove('intro-title');
    if (controls) controls.enabled = false;

    star.position.copy(helixPoint(0));
    star.scale.setScalar(0.001);
    ribbon.visible = true;
    fallMesh.visible = true;
    ribbonMat.opacity = 0.75;
    fallMat.opacity = 0.95;
    resetFall();
}

export function updateIntro(dt) {
    if (!running) return;

    elapsed += dt;
    const star = getStar();
    if (!star) return;

    const revealEnd = APPEAR + SPIRAL;
    const assembleEnd = revealEnd + ASSEMBLE;
    const titleEnd = assembleEnd + TITLE;

    if (elapsed < APPEAR) {
        const k = ease(elapsed / APPEAR);
        STATE.introReveal = 0;
        STATE.introAssemble = 0;
        star.position.copy(helixPoint(0));
        star.scale.setScalar(k);
        writeRibbon(0);
        spawnFall(star.position, Math.max(8, Math.round(dt * 80)));
        stepFall(dt);
    } else if (elapsed < revealEnd) {
        const k = ease((elapsed - APPEAR) / SPIRAL);
        STATE.introReveal = k;
        STATE.introAssemble = 0;
        star.position.copy(helixPoint(k));
        star.scale.setScalar(1);
        writeRibbon(k);
        spawnFall(star.position, Math.max(4, Math.round(dt * 150)));
        stepFall(dt);
    } else if (elapsed < assembleEnd) {
        const k = ease((elapsed - revealEnd) / ASSEMBLE);
        STATE.introReveal = 1;
        STATE.introAssemble = k;
        star.position.copy(restPos);
        star.scale.setScalar(1);
        const fade = 1 - k;
        ribbonMat.opacity = 0.75 * fade;
        fallMat.opacity = 0.95 * fade;
        writeRibbon(1);
        stepFall(dt);
    } else if (elapsed < titleEnd) {
        STATE.introReveal = 1;
        STATE.introAssemble = 1;
        star.position.copy(restPos);
        document.body.classList.add('intro-title');
        ribbonMat.opacity = 0;
        fallMat.opacity = Math.max(0, fallMat.opacity - dt * 0.8);
        stepFall(dt);
    } else {
        finish();
    }
}

function finish() {
    running = false;
    STATE.introPlaying = false;
    STATE.introReveal = 1;
    STATE.introAssemble = 1;
    const star = getStar();
    if (star && restPos) {
        star.position.copy(restPos);
        star.scale.setScalar(1);
    }
    if (ribbon) ribbon.visible = false;
    if (fallMesh) fallMesh.visible = false;
    if (controls) controls.enabled = true;
    document.body.classList.remove('intro-active');
    document.body.classList.add('intro-title');

    const done = onDone;
    const wasFirst = firstPlay;
    if (done) done({ firstPlay: wasFirst });
}

function assignIntroSlots() {
    const ornaments = particleSystem.filter((p) => !p.isDust && p.type !== 'PHOTO');
    ornaments.forEach((p, i) => {
        const t = ornaments.length <= 1 ? 1 : i / (ornaments.length - 1);
        p.introT = t;
        p.posIntro.copy(helixPoint(t));
    });
}

function helixPoint(t) {
    const h = CONFIG.particles.treeHeight;
    const radius = CONFIG.particles.treeRadius;
    const y = THREE.MathUtils.lerp(-h / 2, h / 2 + 0.35, t);
    const r = Math.max(radius * (1 - t), 0.3) * 0.85 + 0.2;
    const a = t * TURNS * Math.PI * 2;
    return _helix.set(Math.cos(a) * r, y, Math.sin(a) * r);
}

const FALL_N = 640;
const FALL_COLORS = [
    [1.0, 0.72, 0.82],
    [1.0, 0.94, 0.86],
    [0.98, 0.78, 0.62],
    [0.9, 0.78, 1.0],
    [1.0, 0.86, 0.55],
];

function ensureRibbon() {
    if (ribbon) return;
    ribbon = makeTrail(180, 0.16, 0xfff3d4);
    ribbonMat = ribbon.material;
    mainGroup.add(ribbon);
    ensureFall();
}

function ensureFall() {
    const positions = new Float32Array(FALL_N * 3);
    const colors = new Float32Array(FALL_N * 3);
    positions.fill(0);
    for (let i = 0; i < FALL_N; i++) positions[i * 3 + 1] = -80;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    fallMat = new THREE.PointsMaterial({
        size: 0.34,
        map: null,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    fallMesh = new THREE.Points(geometry, fallMat);
    fallMesh.frustumCulled = false;
    mainGroup.add(fallMesh);
    fallState = {
        cursor: 0,
        px: new Float32Array(FALL_N),
        py: new Float32Array(FALL_N),
        pz: new Float32Array(FALL_N),
        vx: new Float32Array(FALL_N),
        vy: new Float32Array(FALL_N),
        vz: new Float32Array(FALL_N),
        age: new Float32Array(FALL_N),
        life: new Float32Array(FALL_N),
    };
    resetFall();
}

function resetFall() {
    if (!fallState) return;
    fallState.age.fill(1);
    fallState.life.fill(1);
    const pos = fallMesh.geometry.attributes.position.array;
    for (let i = 0; i < FALL_N; i++) {
        fallState.py[i] = -80;
        pos[i * 3 + 1] = -80;
    }
    fallMesh.geometry.attributes.position.needsUpdate = true;
}

function spawnFall(origin, count) {
    const s = fallState;
    const col = fallMesh.geometry.attributes.color;
    for (let n = 0; n < count; n++) {
        const i = s.cursor++ % FALL_N;
        s.px[i] = origin.x + (Math.random() - 0.5) * 0.7;
        s.py[i] = origin.y + (Math.random() - 0.5) * 0.35;
        s.pz[i] = origin.z + (Math.random() - 0.5) * 0.7;
        s.vx[i] = (Math.random() - 0.5) * 1.3;
        s.vy[i] = -(1.4 + Math.random() * 3.2);
        s.vz[i] = (Math.random() - 0.5) * 1.3;
        s.age[i] = 0;
        s.life[i] = 1.5 + Math.random() * 1.7;
        const c = FALL_COLORS[(s.cursor + n) % FALL_COLORS.length];
        col.setXYZ(i, c[0], c[1], c[2]);
    }
    col.needsUpdate = true;
}

function stepFall(dt) {
    const s = fallState;
    const pos = fallMesh.geometry.attributes.position.array;
    for (let i = 0; i < FALL_N; i++) {
        if (s.age[i] >= s.life[i]) {
            pos[i * 3 + 1] = -80;
            continue;
        }
        s.age[i] += dt;
        s.vy[i] -= 1.1 * dt;
        s.px[i] += s.vx[i] * dt;
        s.py[i] += s.vy[i] * dt;
        s.pz[i] += s.vz[i] * dt;
        const sway = Math.sin(s.age[i] * 3 + i) * 0.15;
        pos[i * 3] = s.px[i] + sway;
        pos[i * 3 + 1] = s.py[i];
        pos[i * 3 + 2] = s.pz[i];
    }
    fallMesh.geometry.attributes.position.needsUpdate = true;
}

function makeTrail(count, size, color) {
    const positions = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    const material = new THREE.PointsMaterial({
        color,
        size,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
}

function writeRibbon(t) {
    writeTrail(ribbon, t, 0);
}

function writeTrail(points, t, spin) {
    const attr = points.geometry.attributes.position;
    const n = attr.count;
    const shown = Math.max(0, Math.floor(t * n));
    for (let i = 0; i < shown; i++) {
        const u = shown <= 1 ? 0 : i / (shown - 1);
        const p = helixPoint(u * t);
        const wobble = spin ? Math.sin(u * 40 + spin) * 0.18 : 0;
        attr.setXYZ(i, p.x + wobble, p.y, p.z + wobble * 0.4);
    }
    attr.needsUpdate = true;
    points.geometry.setDrawRange(0, shown);
}

function ease(x) {
    const t = THREE.MathUtils.clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
}
