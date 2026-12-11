(() => {
  'use strict';
  const assetRoot = document.querySelector('meta[name="winter-asset-root"]')?.getAttribute('content') || '';
  const asset = path => new URL(assetRoot + path, document.baseURI).href;
  const WASM_BASE = 'vendor/mediapipe/tasks-vision/wasm';
  const MODEL_PATH = 'vendor/mediapipe/models/hand_landmarker.task';
  const BUNDLE_PATH = 'vendor/mediapipe/tasks-vision/vision_bundle.js';
  const STORAGE_KEY = 'dear-you:gesture-dock';
  const FIST = 1.5;
  const OPEN = 1.7;
  const PINCH = 0.35;
  const MIN_HAND = 0.02;
  const LABELS = { TREE: '握拳 · 聚成树', SCATTER: '张开 · 散开', FOCUS: '捏合 · 看照片' };

  function boot() {
    const dock = document.getElementById('gesture-dock');
    const button = document.getElementById('gesture-toggle');
    const video = document.getElementById('webcam');
    const status = document.getElementById('gesture-status');
    if (!dock || !button || !video || !status || !window.WinterLetter?.setGesture) return;

    let handLandmarker = null;
    let stream = null;
    let lastVideoTime = -1;
    let applied = null;
    let focusCursor = -1;
    let running = false;
    let drag = null;
    let suppressClick = false;

    function say(text) { status.textContent = text; }

    function clamp(left, top) {
      const w = dock.offsetWidth || 120;
      const h = dock.offsetHeight || 48;
      left = Math.max(8, Math.min(left, innerWidth - w - 8));
      top = Math.max(64, Math.min(top, innerHeight - h - 72));
      const letter = document.querySelector('#tree-letter, #greeting');
      if (letter) {
        const box = letter.getBoundingClientRect();
        const visible = box.width > 8 && box.height > 8 && getComputedStyle(letter).visibility !== 'hidden' && letter.getAttribute('aria-hidden') !== 'true';
        const overlaps = visible && !(left + w < box.left || left > box.right || top + h < box.top || top > box.bottom);
        if (overlaps) top = Math.min(Math.max(64, box.bottom + 8), innerHeight - h - 72);
      }
      return { left, top };
    }

    function place(left, top) {
      const next = clamp(left, top);
      dock.style.left = next.left + 'px';
      dock.style.top = next.top + 'px';
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
    }

    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) place(saved.left, saved.top);
    } catch {}

    dock.addEventListener('pointerdown', event => {
      if (event.button != null && event.button !== 0) return;
      const box = dock.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.left, top: box.top, moved: false };
      dock.setPointerCapture(event.pointerId);
    });
    dock.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (dx * dx + dy * dy > 64) drag.moved = true;
      if (!drag.moved) return;
      place(drag.left + dx, drag.top + dy);
    });
    function endDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;
      if (!moved) return;
      suppressClick = true;
      const box = dock.getBoundingClientRect();
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ left: box.left, top: box.top })); } catch {}
    }
    dock.addEventListener('pointerup', endDrag);
    dock.addEventListener('pointercancel', endDrag);
    window.addEventListener('resize', () => {
      if (dock.style.left) {
        const box = dock.getBoundingClientRect();
        place(box.left, box.top);
      }
    });

    function apply(next) {
      let focusIndex = null;
      if (next === 'FOCUS') {
        const ids = WinterLetter.photoIndexes?.() || [];
        if (!ids.length) {
          const empty = WinterLetter.setGesture('FOCUS', null);
          say(empty === 'ok' ? '还没有照片' : empty === 'intro' ? '树还在展开' : '请先打开圣诞树');
          if (empty === 'ok') applied = 'FOCUS';
          return;
        }
        const cursor = applied === 'FOCUS' ? focusCursor : (focusCursor + 1) % ids.length;
        focusIndex = ids[cursor];
        const result = WinterLetter.setGesture('FOCUS', focusIndex);
        if (result === 'ok') { focusCursor = cursor; applied = 'FOCUS'; say(LABELS.FOCUS); }
        else say(result === 'intro' ? '树还在展开' : '请先打开圣诞树');
        return;
      }
      const result = WinterLetter.setGesture(next, null);
      if (result === 'ok') { applied = next; say(LABELS[next] || next); }
      else say(result === 'intro' ? '树还在展开' : '请先打开圣诞树');
    }

    function predict() {
      if (!running) return;
      requestAnimationFrame(predict);
      if (!handLandmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      let result;
      try { result = handLandmarker.detectForVideo(video, performance.now()); }
      catch (error) { console.warn('[gestures] 识别失败', error); return; }
      const landmarks = result?.landmarks;
      if (!landmarks?.length) { say('未检测到手'); return; }
      const lm = landmarks[0];
      const wrist = lm[0];
      const middle = lm[9];
      const handSize = Math.hypot(middle.x - wrist.x, middle.y - wrist.y);
      if (handSize < MIN_HAND) return;
      const tips = [lm[8], lm[12], lm[16], lm[20]];
      const extension = tips.reduce((sum, tip) => sum + Math.hypot(tip.x - wrist.x, tip.y - wrist.y), 0) / tips.length / handSize;
      const pinch = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / handSize;
      if (extension < FIST) apply('TREE');
      else if (pinch < PINCH) apply('FOCUS');
      else if (extension > OPEN) apply('SCATTER');
    }

    async function start() {
      button.disabled = true;
      say('正在加载手势模型');
      try {
        const bundle = asset(BUNDLE_PATH);
        const vision = await import(bundle);
        const files = await vision.FilesetResolver.forVisionTasks(asset(WASM_BASE));
        const model = asset(MODEL_PATH);
        const options = { baseOptions: { modelAssetPath: model, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1 };
        try { handLandmarker = await vision.HandLandmarker.createFromOptions(files, options); }
        catch { handLandmarker = await vision.HandLandmarker.createFromOptions(files, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }); }
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        video.srcObject = stream;
        video.hidden = false;
        await video.play();
        running = true;
        button.textContent = '关闭手势';
        say('摄像头已开启，伸手试试');
        requestAnimationFrame(predict);
      } catch (error) {
        console.warn('[gestures] 未能开启', error);
        say(error && error.name === 'NotAllowedError' ? '未允许使用摄像头' : '手势暂不可用，仍可用手指转动树');
        await stop(false);
      } finally {
        button.disabled = false;
      }
    }

    async function stop(resetLabel = true) {
      running = false;
      if (stream) stream.getTracks().forEach(track => track.stop());
      stream = null;
      video.srcObject = null;
      video.hidden = true;
      if (handLandmarker?.close) { try { handLandmarker.close(); } catch {} }
      handLandmarker = null;
      if (resetLabel) { button.textContent = '开启手势'; say('握拳成树，张开散开，捏合看照片'); }
    }

    button.addEventListener('click', () => {
      if (suppressClick) { suppressClick = false; return; }
      if (running) stop();
      else start();
    });
  }

  let readyTries = 0;
  function whenReady() {
    if (window.WinterLetter?.setGesture) boot();
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', whenReady, { once: true });
    else if (readyTries++ < 40) setTimeout(whenReady, 50);
  }
  whenReady();
})();
