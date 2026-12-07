/**
 * 界面：加载遮罩、上传按钮、首次引导、保存图片、快捷键、状态条。
 */
import { STATE } from './config.js';
import { handleImageUpload } from './photos.js';
import { saveImage } from './capture.js';
import { isDemoMode } from './demo.js';
import { applyCustomTitle, getCustomTitle, isViewerPage } from './title.js';

const SEEN_KEY = 'grand-luxury-tree:onboarded';

let statusEl = null;
let debugEl = null;
let onboardingEl = null;

let controlsEl = null;
let hideTimer = 0;
let camDrag = null;

export function initUI({ onReplay } = {}) {
    statusEl = document.getElementById('status-info');
    debugEl = document.getElementById('debug-info');
    onboardingEl = document.getElementById('onboarding');
    controlsEl = document.querySelector('.controls-wrapper');

    document.getElementById('file-input').addEventListener('change', handleImageUpload);
    document.getElementById('folder-input').addEventListener('change', handleImageUpload);
    document.getElementById('save-btn').addEventListener('click', onSave);
    document.getElementById('help-btn').addEventListener('click', () => toggleOnboarding(true));
    document.getElementById('onboarding-close').addEventListener('click', () => toggleOnboarding(false));
    document.getElementById('replay-btn').addEventListener('click', () => {
        if (STATE.introPlaying) return;
        suspendGuide();
        if (onReplay) onReplay();
    });

    const titleInput = document.getElementById('title-input');
    if (titleInput && !isViewerPage()) {
        titleInput.value = getCustomTitle();
        titleInput.addEventListener('input', () => {
            applyCustomTitle(titleInput.value, { persist: Boolean(titleInput.value.trim()), fallback: false });
        });
        titleInput.addEventListener('blur', () => {
            titleInput.value = applyCustomTitle(titleInput.value, { persist: true, fallback: true });
        });
    }

    window.addEventListener('keydown', onKeyDown);
    setupControlAutoHide();
    setupCameraDrag();
}

/** 开场结束：亮出按钮，第一次进入再弹出引导。 */
export function onIntroFinished(firstPlay) {
    revealControls();
    if (firstPlay && !isDemoMode() && !hasSeenOnboarding()) toggleOnboarding(true);
}

/* ---------- 首次引导 ---------- */

function hasSeenOnboarding() {
    // 隐私模式下 localStorage 会直接抛异常，读不到就当没看过，无伤大雅
    try {
        return localStorage.getItem(SEEN_KEY) === '1';
    } catch {
        return false;
    }
}

function suspendGuide() {
    if (onboardingEl) onboardingEl.hidden = true;
}

function toggleOnboarding(show) {
    if (!onboardingEl) return;
    onboardingEl.hidden = !show;

    if (show) return;
    try {
        localStorage.setItem(SEEN_KEY, '1');
    } catch {
        // 存不下就算了，下次再弹一遍也不是什么大问题
    }
}

/* ---------- 保存图片 ---------- */

async function onSave(e) {
    const btn = e.currentTarget;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '正在保存…';

    try {
        const ok = await saveImage();
        btn.textContent = ok ? '已保存' : '未能保存';
    } catch (err) {
        console.error('[tree] 保存图片失败', err);
        btn.textContent = '未能保存';
    }

    setTimeout(() => {
        btn.textContent = label;
        btn.disabled = false;
    }, 1600);
}

/* ---------- 快捷键 ---------- */

function onKeyDown(e) {
    // 在输入框里打字时不触发快捷键
    if (e.target instanceof HTMLInputElement) return;
    // 放过一切组合键：Cmd/Ctrl+S 是「保存网页」，不该把树炸开；
    // Cmd+H 是 macOS 的隐藏窗口，Ctrl+D 是加书签，都不该被我们截胡。
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // 演示模式接管了形态切换，按键掺和进来只会打架
    if (isDemoMode()) return;

    if (e.key === 'Escape') {
        toggleOnboarding(false);
        return;
    }

    switch (e.key.toLowerCase()) {
        case 'h':
            // 隐藏全部 UI，方便截图 / 录屏当壁纸
            document.body.classList.toggle('ui-hidden-all');
            break;
        case 'd':
            // 手势调试数值默认藏起来，需要调阈值时按 D 打开
            document.body.classList.toggle('debug-visible');
            break;
        case 't':
            STATE.mode = 'TREE';
            STATE.focusTarget = null;
            break;
        case 's':
            STATE.mode = 'SCATTER';
            STATE.focusTarget = null;
            break;
    }
}

/* ---------- 状态显示 ---------- */

/** 面向用户的一行提示。 */
export function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
}

/** 手势原始数值，只有按过 D 才可见。 */
export function setDebug(text) {
    if (debugEl) debugEl.textContent = text;
}

const HIDE_MS = 3000;
const CAM_KEY = 'gesture-tree:webcam-pos';

function revealControls() {
    if (!controlsEl || isDemoMode()) return;
    controlsEl.classList.remove('controls-hidden');
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
        controlsEl.classList.add('controls-hidden');
    }, HIDE_MS);
}

function setupControlAutoHide() {
    const canvas = document.getElementById('canvas-container');
    let down = null;

    canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    canvas.addEventListener('pointerup', (e) => {
        if (!down || down.id !== e.pointerId) return;
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        down = null;
        if (STATE.introPlaying || isDemoMode()) return;
        if (dx * dx + dy * dy > 64) return;
        revealControls();
    });
    canvas.addEventListener('pointercancel', () => { down = null; });
}

function setupCameraDrag() {
    const wrapper = document.getElementById('webcam-wrapper');
    if (!wrapper) return;
    restoreCameraPosition(wrapper);

    wrapper.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        const rect = wrapper.getBoundingClientRect();
        camDrag = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            left: rect.left,
            top: rect.top,
        };
        wrapper.classList.add('is-dragging');
        wrapper.setPointerCapture(e.pointerId);
        e.preventDefault();
        e.stopPropagation();
    });

    wrapper.addEventListener('pointermove', (e) => {
        if (!camDrag || camDrag.id !== e.pointerId) return;
        const left = camDrag.left + (e.clientX - camDrag.x);
        const top = camDrag.top + (e.clientY - camDrag.y);
        placeCamera(wrapper, left, top);
        e.preventDefault();
        e.stopPropagation();
    });

    const end = (e) => {
        if (!camDrag || (e && camDrag.id !== e.pointerId)) return;
        camDrag = null;
        wrapper.classList.remove('is-dragging');
        try {
            const rect = wrapper.getBoundingClientRect();
            sessionStorage.setItem(CAM_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
        } catch {
            // 隐私模式写不进 sessionStorage 也没关系，这一次拖动仍然有效
        }
    };
    wrapper.addEventListener('pointerup', end);
    wrapper.addEventListener('pointercancel', end);
}

function restoreCameraPosition(wrapper) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(CAM_KEY) || 'null');
        if (!saved || !Number.isFinite(saved.left) || !Number.isFinite(saved.top)) return;
        placeCamera(wrapper, saved.left, saved.top);
    } catch {
        // 没有存过位置就用样式表里的默认位置
    }
}

function placeCamera(wrapper, left, top) {
    const rect = wrapper.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    const x = Math.min(maxLeft, Math.max(8, left));
    const y = Math.min(maxTop, Math.max(8, top));
    wrapper.style.right = 'auto';
    wrapper.style.bottom = 'auto';
    wrapper.style.left = `${x}px`;
    wrapper.style.top = `${y}px`;
}

export function hideLoader() {
    const loader = document.getElementById('loader');
    if (!loader) return;
    loader.style.opacity = '0';
    setTimeout(() => loader.remove(), 800);
}
