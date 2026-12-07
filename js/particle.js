/**
 * 单个粒子的行为：在「树形」「散开」「聚焦」三种目标位置之间插值。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { camera, controls, mainGroup, clock } from './scene.js';
import { damp } from './utils.js';

/**
 * 复用的临时对象。
 * 原来的实现每个粒子每帧都 `new THREE.Vector3(s,s,s)`，FOCUS 模式下还要再
 * `new THREE.Matrix4().invert()` —— 3500 个粒子 × 60fps 就是每秒二十多万个
 * 一次性对象，GC 压力全浪费在这上面了。
 */
const _tmpScale = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _invMatrix = new THREE.Matrix4();
const _camDir = new THREE.Vector3();
const _focusWorld = new THREE.Vector3();

export const particleSystem = [];

/** 所有 InstancedMesh，每帧统一置一次 needsUpdate。 */
export const instancedMeshes = [];

export function registerInstancedMesh(mesh) {
    instancedMeshes.push(mesh);
    return mesh;
}

export class Particle {
    /**
     * @param {THREE.Object3D} mesh
     *   照片是真正在场景图里的 Group；装饰物和金尘则是**游离的 Object3D**
     *   —— 它不进场景图，只当一个持久的变换容器（位置 / 旋转 / 缩放），
     *   每帧把合成好的矩阵写进对应 InstancedMesh 的第 index 个实例。
     *   这样 3500 个粒子从 3500 次 draw call 压缩到 6 次。
     * @param {{mesh: THREE.InstancedMesh, index: number} | null} instanced
     */
    constructor(mesh, type, isDust = false, instanced = null) {
        this.mesh = mesh;
        this.type = type;
        this.isDust = isDust;
        this.instanced = instanced;

        this.posTree = new THREE.Vector3();
        this.posScatter = new THREE.Vector3();
        this.posIntro = new THREE.Vector3();
        this.introT = 0;
        this.baseScale = mesh.scale.x;

        const speedMult = type === 'PHOTO' ? 0.3 : 2.0;
        this.spinSpeed = new THREE.Vector3(
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult
        );

        this.calculatePositions();
    }

    calculatePositions() {
        this.randomizeScatterPosition(this.isDust ? 12 : 8, this.isDust ? 20 : 12);

        if (this.type === 'PHOTO') {
            // 照片的树形位置由 photos.js 的 updatePhotoLayout() 统一排布
            this.posTree.set(0, 0, 0);
            return;
        }

        const h = CONFIG.particles.treeHeight;
        // 指数大于 1，把更多装饰留在宽的下半段，避免树尖挤、树根空
        let t = Math.pow(Math.random(), 1.15);
        const y = t * h - h / 2;

        const rMax = Math.max(CONFIG.particles.treeRadius * (1.0 - t), 0.45);
        const angle = t * 50 * Math.PI + Math.random() * Math.PI;
        const r = rMax * (0.25 + 0.75 * Math.sqrt(Math.random()));

        this.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    /** 在一个球壳里均匀取点，作为散开时的位置。 */
    randomizeScatterPosition(minR, spread) {
        const r = minR + Math.random() * spread;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        this.posScatter.set(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.sin(phi) * Math.sin(theta),
            r * Math.cos(phi)
        );
    }

    update(dt, mode, focusTargetMesh) {
        if (STATE.introPlaying && !this.isDust && this.applyIntro(dt)) return;

        const isFocused = mode === 'FOCUS' && this.mesh === focusTargetMesh;

        let target;
        if (isFocused) {
            // 照片必须落在「当前镜头前方」，不能用一个写死的世界坐标。
            // 用户转过视角或拉近拉远之后，旧的 (0, 2, 35) 会跑到画面外面。
            target = this.focusPointInGroup();
        } else if (mode === 'SCATTER' || mode === 'FOCUS') {
            target = this.posScatter;
        } else {
            target = this.posTree;
        }

        this.mesh.position.lerp(target, damp(isFocused ? 5.0 : 2.0, dt));

        if (mode === 'SCATTER') {
            this.mesh.rotation.x += this.spinSpeed.x * dt;
            this.mesh.rotation.y += this.spinSpeed.y * dt;
            this.mesh.rotation.z += this.spinSpeed.z * dt;
        } else if (mode === 'TREE') {
            if (this.type === 'PHOTO') {
                this.mesh.lookAt(0, this.mesh.position.y, 0);
                this.mesh.rotateY(Math.PI);
            } else if (this.type !== 'FLOWER') {
                const k = damp(1.0, dt);
                this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, 0, k);
                this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, 0, k);
                this.mesh.rotation.y += 0.35 * dt;
            } else {
                // 花朵保持随机构图，只慢慢自转，避免转成一条没有花瓣的边
                this.mesh.rotation.y += 0.2 * dt;
            }
        }

        if (isFocused) this.mesh.lookAt(camera.position);

        this.mesh.scale.lerp(_tmpScale.setScalar(this.targetScale(mode, isFocused)), damp(4, dt));

        if (this.instanced) {
            this.mesh.updateMatrix();
            this.instanced.mesh.setMatrixAt(this.instanced.index, this.mesh.matrix);
        }
    }

    targetScale(mode, isFocused) {
        if (this.isDust) {
            // 星点在聚成树时也留着，只是更小、一闪一闪，像暮色里的光尘
            const twinkle = 0.65 + 0.35 * Math.sin(clock.elapsedTime * 3.2 + this.mesh.id);
            const settle = mode === 'TREE' ? 0.72 : 1;
            return this.baseScale * settle * twinkle;
        }
        if (mode === 'SCATTER' && this.type === 'PHOTO') return this.baseScale * 2.5;
        if (mode === 'FOCUS') {
            if (!isFocused) return this.baseScale * 0.8;
            const dist = controls
                ? camera.position.distanceTo(controls.target)
                : 40;
            return THREE.MathUtils.clamp(dist * 0.09, 1.7, 4.4);
        }
        return this.baseScale;
    }

    /**
     * 开场：先藏在螺旋上，星星经过后现身，再飞回树上的位置。
     * @returns {boolean} 已自行写好变换，调用方不用再算
     */
    applyIntro(dt) {
        if (this.type === 'PHOTO') {
            this.mesh.scale.setScalar(0.001);
            return true;
        }

        const reveal = STATE.introReveal;
        const assemble = STATE.introAssemble;
        const seen = reveal >= this.introT - 0.02;
        if (!seen && assemble <= 0) {
            this.mesh.position.copy(this.posIntro);
            this.mesh.scale.setScalar(0.001);
            this.writeInstance();
            return true;
        }

        _tmpTarget.lerpVectors(this.posIntro, this.posTree, assemble);
        this.mesh.position.lerp(_tmpTarget, damp(assemble > 0 ? 2.4 : 6, dt));
        const shown = seen ? 0.22 + 0.78 * assemble : 0;
        this.mesh.scale.lerp(_tmpScale.setScalar(this.baseScale * shown), damp(4, dt));
        this.writeInstance();
        return true;
    }

    /** 镜头前方的一点，换算成 mainGroup 的局部坐标。 */
    focusPointInGroup() {
        camera.updateMatrixWorld();
        camera.getWorldDirection(_camDir);
        const dist = controls
            ? camera.position.distanceTo(controls.target)
            : _camDir.length() || 40;
        const ahead = THREE.MathUtils.clamp(dist * 0.36, 6.5, 14);
        _focusWorld.copy(camera.position).addScaledVector(_camDir, ahead);
        mainGroup.updateMatrixWorld(true);
        _invMatrix.copy(mainGroup.matrixWorld).invert();
        return _tmpTarget.copy(_focusWorld).applyMatrix4(_invMatrix);
    }

    writeInstance() {
        if (!this.instanced) return;
        this.mesh.updateMatrix();
        this.instanced.mesh.setMatrixAt(this.instanced.index, this.mesh.matrix);
    }
}

/** 每帧更新全部粒子，最后统一提交实例矩阵。 */
export function updateParticles(dt, mode, focusTarget) {
    for (const p of particleSystem) p.update(dt, mode, focusTarget);
    for (const m of instancedMeshes) m.instanceMatrix.needsUpdate = true;
}
