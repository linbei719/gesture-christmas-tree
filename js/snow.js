/**
 * 花瓣、远处的光斑，以及挂在画面上方的水晶滴。
 * 都挂在 scene 上，树自转时它们不跟着转。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, clock } from './scene.js';
import { createPetalTexture, createGlowTexture } from './utils.js';

const AREA = { x: 100, y: 60, z: 60 };
const RESET_BELOW = -30;
const RESET_TO = 30;

let snowSystem = null;
let bokehSystem = null;
let dropletMesh = null;
let dropletStrings = null;
let dropletGlow = null;
let dropletBases = null;
/**
 * 每片雪花的下落速度与摆动幅度。
 * 原来这些值被塞进了名为 `userData` 的 BufferAttribute —— 着色器根本用不到，
 * 却每帧都占着显存。放在普通数组里就好。
 */
let fallSpeeds = null;
let swayAmounts = null;

export function createSnow() {
    const count = CONFIG.particles.snowCount;
    const positions = new Float32Array(count * 3);
    fallSpeeds = new Float32Array(count);
    swayAmounts = new Float32Array(count);

    for (let i = 0; i < count; i++) {
        positions[i * 3] = THREE.MathUtils.randFloatSpread(AREA.x);
        positions[i * 3 + 1] = THREE.MathUtils.randFloatSpread(AREA.y);
        positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(AREA.z);

        fallSpeeds[i] = 0.9 + Math.random() * 1.6;
        swayAmounts[i] = 0.8 + Math.random() * 1.6;
    }

    const colors = new Float32Array(count * 3);
    const palette = [
        [1.0, 0.62, 0.74],
        [1.0, 0.9, 0.93],
        [0.98, 0.7, 0.58],
        [0.92, 0.72, 0.95],
    ];
    for (let i = 0; i < count; i++) {
        const c = palette[i % palette.length];
        colors[i * 3] = c[0];
        colors[i * 3 + 1] = c[1];
        colors[i * 3 + 2] = c[2];
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
        size: 2.35,
        map: createPetalTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
    });

    snowSystem = new THREE.Points(geometry, material);
    snowSystem.frustumCulled = false;
    scene.add(snowSystem);

    createBokeh();
    createDroplets();
}

export function updateSnow(dt) {
    if (!snowSystem) return;

    const positions = snowSystem.geometry.attributes.position.array;
    const t = clock.elapsedTime;

    for (let i = 0; i < CONFIG.particles.snowCount; i++) {
        // 乘 dt：原实现每帧固定位移，144Hz 屏幕上雪会下得比 60Hz 快一倍多
        positions[i * 3 + 1] -= fallSpeeds[i] * dt;
        positions[i * 3] += Math.sin(t * 0.8 + i) * swayAmounts[i] * dt;
        positions[i * 3 + 2] += Math.cos(t * 0.45 + i * 0.3) * swayAmounts[i] * 0.35 * dt;

        if (positions[i * 3 + 1] < RESET_BELOW) {
            positions[i * 3] = THREE.MathUtils.randFloatSpread(AREA.x);
            positions[i * 3 + 1] = RESET_TO;
            positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(AREA.z);
        }
    }

    snowSystem.geometry.attributes.position.needsUpdate = true;
    updateDroplets();
    updateBokeh(dt);
}

const DROPLET_COUNT = 18;

function createDroplets() {
    const geo = new THREE.SphereGeometry(0.16, 16, 16);
    geo.scale(0.72, 1.55, 0.72);
    const mat = new THREE.MeshStandardMaterial({
        color: 0xfff7fb,
        roughness: 0.12,
        metalness: 0.12,
        emissive: 0xffe8ff,
        emissiveIntensity: 0.9,
        envMapIntensity: 1.1,
    });
    dropletMesh = new THREE.InstancedMesh(geo, mat, DROPLET_COUNT);
    dropletMesh.frustumCulled = false;
    scene.add(dropletMesh);

    dropletBases = [];
    const linePositions = new Float32Array(DROPLET_COUNT * 2 * 3);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < DROPLET_COUNT; i++) {
        const x = THREE.MathUtils.randFloatSpread(46);
        const y = 6.2 + Math.random() * 4.2;
        const z = THREE.MathUtils.randFloat(-2, 14);
        const len = 2.4 + Math.random() * 3.4;
        const scale = 0.75 + Math.random() * 0.7;
        dropletBases.push({ x, y, z, len, phase: Math.random() * Math.PI * 2, scale });

        linePositions[i * 6] = x;
        linePositions[i * 6 + 1] = y + len;
        linePositions[i * 6 + 2] = z;
        linePositions[i * 6 + 3] = x;
        linePositions[i * 6 + 4] = y;
        linePositions[i * 6 + 5] = z;

        dummy.position.set(x, y - 0.15, z);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        dropletMesh.setMatrixAt(i, dummy.matrix);
    }
    dropletMesh.instanceMatrix.needsUpdate = true;

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    dropletStrings = new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0xfff4ea, transparent: true, opacity: 0.35 })
    );
    dropletStrings.frustumCulled = false;
    scene.add(dropletStrings);

    const glowPositions = new Float32Array(DROPLET_COUNT * 3);
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3));
    dropletGlow = new THREE.Points(glowGeo, new THREE.PointsMaterial({
        color: 0xfff4ea,
        size: 1.55,
        map: createGlowTexture(),
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    }));
    dropletGlow.frustumCulled = false;
    scene.add(dropletGlow);
}

function updateDroplets() {
    if (!dropletMesh || !dropletBases) return;
    const t = clock.elapsedTime;
    const dummy = updateDroplets._dummy || (updateDroplets._dummy = new THREE.Object3D());
    const lines = dropletStrings.geometry.attributes.position.array;

    for (let i = 0; i < DROPLET_COUNT; i++) {
        const b = dropletBases[i];
        const sway = Math.sin(t * 0.7 + b.phase) * 0.35;
        const x = b.x + sway;
        const y = b.y;

        dummy.position.set(x, y - 0.15, b.z);
        dummy.rotation.set(0, 0, sway * 0.15);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        dropletMesh.setMatrixAt(i, dummy.matrix);

        lines[i * 6] = b.x;
        lines[i * 6 + 1] = y + b.len;
        lines[i * 6 + 2] = b.z;
        lines[i * 6 + 3] = x;
        lines[i * 6 + 4] = y;
        lines[i * 6 + 5] = b.z;
    }
    dropletMesh.instanceMatrix.needsUpdate = true;
    dropletStrings.geometry.attributes.position.needsUpdate = true;
    if (dropletGlow) {
        const glow = dropletGlow.geometry.attributes.position.array;
        for (let i = 0; i < DROPLET_COUNT; i++) {
            glow[i * 3] = lines[i * 6 + 3];
            glow[i * 3 + 1] = lines[i * 6 + 4];
            glow[i * 3 + 2] = lines[i * 6 + 5];
        }
        dropletGlow.geometry.attributes.position.needsUpdate = true;
    }
}

function createBokeh() {
    const count = 40;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        positions[i * 3] = THREE.MathUtils.randFloatSpread(70);
        positions[i * 3 + 1] = THREE.MathUtils.randFloat(-10, 30);
        positions[i * 3 + 2] = THREE.MathUtils.randFloat(-30, 10);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    bokehSystem = new THREE.Points(geometry, new THREE.PointsMaterial({
        color: 0xfff4f8,
        size: 1.8,
        map: createGlowTexture(),
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    }));
    bokehSystem.frustumCulled = false;
    scene.add(bokehSystem);
}

function updateBokeh(dt) {
    if (!bokehSystem) return;
    const positions = bokehSystem.geometry.attributes.position.array;
    const t = clock.elapsedTime;
    for (let i = 0; i < positions.length / 3; i++) {
        positions[i * 3 + 1] += Math.sin(t * 0.3 + i) * 0.15 * dt;
    }
    bokehSystem.geometry.attributes.position.needsUpdate = true;
}
