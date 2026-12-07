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
let dust = null;
let ribbonMat = null;
let dustMat = null;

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
    dust.visible = true;
    ribbonMat.opacity = 0.9;
    dustMat.opacity = 0.85;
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
    } else if (elapsed < revealEnd) {
        const k = ease((elapsed - APPEAR) / SPIRAL);
        STATE.introReveal = k;
        STATE.introAssemble = 0;
        star.position.copy(helixPoint(k));
        star.scale.setScalar(1);
        writeRibbon(k);
    } else if (elapsed < assembleEnd) {
        const k = ease((elapsed - revealEnd) / ASSEMBLE);
        STATE.introReveal = 1;
        STATE.introAssemble = k;
        star.position.copy(restPos);
        star.scale.setScalar(1);
        const fade = 1 - k;
        ribbonMat.opacity = 0.9 * fade;
        dustMat.opacity = 0.85 * fade;
        writeRibbon(1);
    } else if (elapsed < titleEnd) {
        STATE.introReveal = 1;
        STATE.introAssemble = 1;
        star.position.copy(restPos);
        document.body.classList.add('intro-title');
        ribbonMat.opacity = 0;
        dustMat.opacity = 0;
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
    if (dust) dust.visible = false;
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

function ensureRibbon() {
    if (ribbon) return;
    const count = 220;
    ribbon = makeTrail(count, 0.22, 0xfff1c9);
    dust = makeTrail(count, 0.09, 0xfff6ea);
    ribbonMat = ribbon.material;
    dustMat = dust.material;
    mainGroup.add(ribbon);
    mainGroup.add(dust);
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
    writeTrail(dust, t, 0.35);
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
