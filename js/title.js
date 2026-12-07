/**
 * 树顶标题。创作者改完立刻显示，并记在这台浏览器里。
 * 观看页只用链接里的标题，不写进创作者的本地记录。
 */
const STORAGE_KEY = 'gesture-tree:custom-title';
export const DEFAULT_TITLE = '圣诞快乐';
const MAX_LEN = 16;

let viewerTitle = null;

export function isViewerPage() {
    return new URLSearchParams(location.search).get('view') === '1';
}

export function getCustomTitle() {
    if (viewerTitle) return viewerTitle;
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && saved.trim()) return clampTitle(saved);
    } catch {
        // 隐私模式读不到就用默认标题
    }
    return DEFAULT_TITLE;
}

export function applyCustomTitle(text, { persist = true, fallback = true } = {}) {
    const trimmed = clampTitle(text);
    const next = trimmed || (fallback ? DEFAULT_TITLE : '');
    if (isViewerPage()) viewerTitle = next || DEFAULT_TITLE;
    const heading = document.querySelector('#tree-title');
    if (heading) heading.textContent = next || DEFAULT_TITLE;
    document.title = `${next || DEFAULT_TITLE} · 手势粒子圣诞树`;
    if (persist && !isViewerPage()) {
        try {
            localStorage.setItem(STORAGE_KEY, trimmed || DEFAULT_TITLE);
        } catch {
            // 存不下也不影响当前这一屏
        }
    }
    return trimmed || DEFAULT_TITLE;
}

export function initTitle() {
    if (isViewerPage()) {
        document.body.classList.add('viewer');
        const fromLink = new URLSearchParams(location.search).get('title');
        applyCustomTitle(fromLink || DEFAULT_TITLE, { persist: false });
        return;
    }
    applyCustomTitle(getCustomTitle(), { persist: false });
}

function clampTitle(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
}
