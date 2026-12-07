/**
 * 把当前画面导出成一张可以直接发出去的图片。
 *
 * WebGL 的绘图缓冲会在交出控制权后被清掉，所以取像素必须和 composer.render()
 * 留在同一次点击里，中间不能 await。iPhone Safari 又不认 <a download>，
 * 弹窗也常被拦，所以在页面里展开图片，让用户长按保存。
 */
import { composer, renderer } from './scene.js';
import { getCustomTitle } from './title.js';

const WATERMARK = 'linbei719.github.io/gesture-christmas-tree';

/**
 * @returns {Promise<boolean>} 是否成功把图片交给用户
 */
export async function saveImage() {
    const url = captureDataUrl();
    if (!url) return false;

    if (isIOS()) {
        showSaveSheet(url);
        return true;
    }

    clickDownload(url, filename());
    return true;
}

function captureDataUrl() {
    const gl = renderer.domElement;
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.drawImage(gl, 0, 0);

    if (isCanvasBlank(ctx, canvas.width, canvas.height)) {
        composer.render();
        ctx.drawImage(gl, 0, 0);
    }
    if (isCanvasBlank(ctx, canvas.width, canvas.height)) return '';

    drawTitle(ctx, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
}

function isCanvasBlank(ctx, width, height) {
    const pts = [
        [width * 0.5, height * 0.45],
        [width * 0.5, height * 0.7],
        [width * 0.3, height * 0.3],
    ];
    for (const [x, y] of pts) {
        const p = ctx.getImageData(x | 0, y | 0, 1, 1).data;
        if (p[3] > 8 && (p[0] + p[1] + p[2]) > 12) return false;
    }
    return true;
}

function filename() {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return `christmas-tree-${stamp}.png`;
}

function clickDownload(url, name) {
    const link = document.createElement('a');
    link.download = name;
    link.href = url;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
}

function showSaveSheet(url) {
    let sheet = document.getElementById('save-sheet');
    if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = 'save-sheet';
        sheet.innerHTML = [
            '<div class="save-sheet-card">',
            '<p>长按图片保存</p>',
            '<img alt="圣诞快乐">',
            '<button type="button" class="upload-btn" id="save-sheet-close">关闭</button>',
            '</div>',
        ].join('');
        document.body.appendChild(sheet);
        sheet.querySelector('#save-sheet-close').addEventListener('click', () => {
            sheet.hidden = true;
        });
        sheet.addEventListener('click', (event) => {
            if (event.target === sheet) sheet.hidden = true;
        });
    }
    sheet.querySelector('img').src = url;
    sheet.hidden = false;
}

function isIOS() {
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function drawTitle(ctx, width, height) {
    const scale = width / 1600;

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 236, 214, 0.85)';
    ctx.shadowBlur = 28 * scale;

    const size = Math.round(56 * scale);
    ctx.font = `500 ${size}px "Noto Serif SC", "Songti SC", "STSong", serif`;
    ctx.letterSpacing = `${Math.round(14 * scale)}px`;

    const gradient = ctx.createLinearGradient(0, 48 * scale, 0, 48 * scale + size);
    gradient.addColorStop(0, '#fffaf3');
    gradient.addColorStop(1, '#f3d7a4');
    ctx.fillStyle = gradient;
    ctx.fillText(getCustomTitle(), width / 2, (48 + 56) * scale);

    ctx.shadowBlur = 0;
    ctx.letterSpacing = '0px';
    ctx.font = `400 ${Math.round(14 * scale)}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = 'rgba(168, 104, 124, 0.45)';
    ctx.textAlign = 'right';
    ctx.fillText(WATERMARK, width - 28 * scale, height - 24 * scale);
}
