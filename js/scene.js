/**
 * Three.js 场景搭建：渲染器、相机、灯光、环境贴图、Bloom 后期、鼠标轨道控制。
 *
 * 这里导出的 scene / camera / mainGroup 等是 ES Module 的 live binding，
 * 其他模块 import 后拿到的始终是 initScene() 赋值之后的实例。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { CONFIG, STATE } from './config.js';
import { createSkyTexture } from './utils.js';

export let scene;
export let camera;
export let renderer;
export let composer;
export let controls;
/** 整棵树（装饰物 + 金尘 + 照片）都挂在这个 group 上，方便整体旋转。 */
export let mainGroup;

export const clock = new THREE.Clock();

export function initScene() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = createSkyTexture();
    scene.fog = new THREE.FogExp2(CONFIG.colors.fog, 0.008);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 0.5, CONFIG.camera.z);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.render.pixelRatio));
    renderer.toneMapping = THREE.ReinhardToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);

    mainGroup = new THREE.Group();
    // 树身略下移，标题「圣诞快乐」才不会压到树顶的星星
    mainGroup.position.y = -5.4;
    scene.add(mainGroup);

    setupEnvironment();
    setupLights();
    setupControls();
    setupPostProcessing();

    window.addEventListener('resize', onResize);
}

function setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
}

function setupLights() {
    scene.add(new THREE.AmbientLight(0xfff1f5, 0.62));

    const innerLight = new THREE.PointLight(0xffe4c8, 0.45, 22);
    innerLight.position.set(0, 4, 1);
    mainGroup.add(innerLight);

    const starLight = new THREE.PointLight(0xfff3cc, 0.45, 14);
    starLight.position.set(0, CONFIG.particles.treeHeight / 2 + 0.35, 0);
    mainGroup.add(starLight);

    const spotWarm = new THREE.SpotLight(0xffd5c4, 180);
    spotWarm.position.set(16, 26, 34);
    spotWarm.angle = 0.7;
    spotWarm.penumbra = 0.85;
    scene.add(spotWarm);

    const spotLilac = new THREE.SpotLight(0xd9c8ff, 120);
    spotLilac.position.set(-22, 14, -16);
    scene.add(spotLilac);

    const fill = new THREE.DirectionalLight(0xfff6ee, 0.45);
    fill.position.set(0, 10, 40);
    scene.add(fill);
}

/**
 * 鼠标 / 触摸控制。
 * 之前的版本 import 了 OrbitControls 却从未实例化，所以没有摄像头时整个项目是不能交互的。
 */
function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = CONFIG.camera.minDistance;
    controls.maxDistance = CONFIG.camera.maxDistance;
    controls.target.set(0, -1.2, 0);

    // 用户拖拽时暂停树的自转，松手后恢复，避免两种旋转叠加导致晕眩。
    controls.addEventListener('start', () => { STATE.userControllingCamera = true; });
    controls.addEventListener('end', () => { STATE.userControllingCamera = false; });

    controls.update();
}

function setupPostProcessing() {
    // 辉光只托住星星和花球，阈值抬高一点，免得整片粉彩天空被吹白。
    const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.45, 0.55, 0.85
    );
    bloomPass.threshold = 0.9;
    bloomPass.strength = 0.28;
    bloomPass.radius = 0.45;

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloomPass);
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
}
