/**
 * 树身：粉彩方块、珍珠、花球和花瓣，顶端的浅金星星，以及空中的光尘。
 *
 * 装饰物和金尘全部走 InstancedMesh：同一种「几何体 + 材质」的组合只提交一次
 * draw call。合起来 3500 个粒子从 3500 次 draw call 降到 6 次，
 * 这是中低端设备能跑满帧的关键。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup, camera, clock } from './scene.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';

let star = null;

export function createTree() {
    const geo = {
        sphere: new THREE.SphereGeometry(0.5, 24, 18),
        box: new THREE.BoxGeometry(0.52, 0.52, 0.52),
        flower: createFlowerGeometry(),
    };

    const mat = {
        blush: softMat(CONFIG.colors.blush, 0xe888a4, 0.05),
        mint: softMat(CONFIG.colors.mint, 0x6ec4a6, 0.04),
        lilac: softMat(CONFIG.colors.lilac, 0xb494e0, 0.05),
        pearl: new THREE.MeshPhysicalMaterial({
            color: CONFIG.colors.pearl,
            roughness: 0.32,
            metalness: 0.04,
            clearcoat: 0.45,
            clearcoatRoughness: 0.35,
            emissive: 0xffe4ee,
            emissiveIntensity: 0.04,
            envMapIntensity: 0.35,
        }),
        gold: softMat(CONFIG.colors.paleGold, 0xe8c278, 0.1, 0.38, 0.28),
        blossom: softMat(CONFIG.colors.blossom, 0xff7eaa, 0.2, 0.42, 0.03),
        flower: softMat(0xffd0e0, 0xff9bb8, 0.14, 0.45, 0.04),
    };

    // 每种装饰物的出现权重，加起来是 1。方块、珍珠、发光花球和花瓣混在一起。
    const kinds = [
        { type: 'BOX', geo: geo.box, mat: mat.blush, weight: 0.16 },
        { type: 'BOX', geo: geo.box, mat: mat.mint, weight: 0.14 },
        { type: 'BOX', geo: geo.box, mat: mat.lilac, weight: 0.14 },
        { type: 'PEARL', geo: geo.sphere, mat: mat.pearl, weight: 0.18 },
        { type: 'GOLD_SPHERE', geo: geo.sphere, mat: mat.gold, weight: 0.10 },
        { type: 'BLOSSOM', geo: geo.sphere, mat: mat.blossom, weight: 0.14 },
        { type: 'FLOWER', geo: geo.flower, mat: mat.flower, weight: 0.14 },
    ];

    // InstancedMesh 的容量必须提前确定，所以先掷骰子决定每种各有几个
    const assignments = rollKinds(kinds, CONFIG.particles.count);

    kinds.forEach((kind, k) => {
        const total = assignments[k];
        if (!total) return;

        const instanced = makeInstancedMesh(kind.geo, kind.mat, total);

        for (let i = 0; i < total; i++) {
            const holder = new THREE.Object3D();
            holder.scale.setScalar(0.62 + Math.random() * 0.7);
            holder.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            particleSystem.push(new Particle(holder, kind.type, false, { mesh: instanced, index: i }));
        }
    });

    star = createStar();
    mainGroup.add(star);
}

/** 按权重把 total 个名额分配给各种装饰物。 */
function rollKinds(kinds, total) {
    const counts = new Array(kinds.length).fill(0);

    for (let i = 0; i < total; i++) {
        let r = Math.random();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }

    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 粒子散开后会远超初始包围球，交给 GPU 画就好，不值得每帧重算
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

/**
 * 让星星始终正对镜头。
 *
 * 星星是一个沿 Z 轴挤出的扁平五角星，而整棵树是持续自转的 —— 每转过 90°
 * 就会看到它的侧面，变成一块没有形状的金片。做成 billboard 之后，
 * 无论树怎么转、用户怎么拖动视角，星星都保持完整的五角形。
 */
export function getStar() {
    return star;
}

export function updateStar() {
    if (!star) return;

    star.lookAt(camera.position);

    // 轻微的明暗呼吸，让树顶不至于死板
    star.material.emissiveIntensity = 0.55 + 0.22 * Math.sin(clock.elapsedTime * 1.4);
}

function createStar() {
    const shape = new THREE.Shape();
    const points = 5;
    const outerRadius = 1.5;
    const innerRadius = 0.7;

    for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points + Math.PI / 2;
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.4,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 2,
    });
    geometry.center();

    const material = new THREE.MeshStandardMaterial({
        color: 0xfff6d8,
        emissive: 0xffe3a0, emissiveIntensity: 0.55,
        metalness: 0.28, roughness: 0.2,
        envMapIntensity: 0.7,
    });

    const star = new THREE.Mesh(geometry, material);
    star.position.set(0, CONFIG.particles.treeHeight / 2 + 0.35, 0);
    return star;
}

/** 悬浮的金色尘埃，只在「散开」状态下可见。 */
export function createDust() {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const geometry = new THREE.TetrahedronGeometry(0.07, 0);
    const material = new THREE.MeshBasicMaterial({
        color: 0xfff6e8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const instanced = makeInstancedMesh(geometry, material, count);

    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.45 + Math.random() * 0.9);
        const spark = new Particle(holder, 'DUST', true, { mesh: instanced, index: i });
        // 大部分光尘散在树周围的空中，少部分贴着树身，像树上的小灯
        if (Math.random() < 0.72) {
            spark.posTree.set(
                THREE.MathUtils.randFloatSpread(46),
                THREE.MathUtils.randFloat(-6, 26),
                THREE.MathUtils.randFloatSpread(32)
            );
        }
        particleSystem.push(spark);
    }
}

/** 磨砂粉彩，略微自发光，避免变成原来那套高金属香槟金。 */
function softMat(color, emissive, emissiveIntensity, roughness = 0.48, metalness = 0.05) {
    return new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity,
        roughness,
        metalness,
        envMapIntensity: 0.55,
    });
}

/** 扁平的六瓣小花，挤出一点厚度，侧面也不会完全消失。 */
function createFlowerGeometry() {
    const shape = new THREE.Shape();
    const petals = 6;
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const r = 0.16 + 0.4 * Math.pow(Math.abs(Math.cos((petals * a) / 2)), 0.8);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 1,
    });
    geometry.center();
    return geometry;
}
