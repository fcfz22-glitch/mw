/* =========================================================
   background.js — 首页动态光场：桌面跟随鼠标，移动端自动游走/触摸牵引
   ========================================================= */

(function () {
  "use strict";

  const aurora = document.getElementById("aurora");
  const field = document.getElementById("orb-field");
  if (!aurora) return;

  const raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
  const clamp = function (v, min, max) { return Math.min(max, Math.max(min, v)); };
  const supportsVars = !!(window.CSS && CSS.supports && CSS.supports("--mx", "50%"));

  const reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const device = (window.SiteCore && window.SiteCore.device) || {};
  const coarseQuery = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const touchMode = device.input === "touch" || !!coarseQuery;

  let tx = 50;
  let ty = 50;
  let cx = 50;
  let cy = 50;
  let t = 0;
  let overrideUntil = 0;
  let tiltX = 0;
  let tiltY = 0;
  let calmGoal = 0;
  let calm = 0;
  let lastX = -1;
  let lastY = -1;
  let lastSpot = -1;
  let lastVig = -1;
  let lastDx = 0;
  let lastDy = 0;

  function apply(x, y, speed, calmAmount) {
    if (!supportsVars) return;
    const c = calmAmount || 0;
    const spot = (0.72 + Math.min(0.18, speed * 0.05)) * (1 - c * 0.7);
    const vig = (0.82 + Math.min(0.1, speed * 0.025)) * (1 - c * 0.22);

    if (Math.abs(x - lastX) > 0.06 || Math.abs(y - lastY) > 0.06) {
      aurora.style.setProperty("--mx", x.toFixed(2) + "%");
      aurora.style.setProperty("--my", y.toFixed(2) + "%");
      lastX = x;
      lastY = y;
    }
    if (Math.abs(spot - lastSpot) > 0.005) {
      aurora.style.setProperty("--spot-opacity", spot.toFixed(3));
      lastSpot = spot;
    }
    if (Math.abs(vig - lastVig) > 0.005) {
      aurora.style.setProperty("--vignette-opacity", vig.toFixed(3));
      lastVig = vig;
    }

    if (field) {
      const dx = (x - 50) * -0.28;
      const dy = (y - 50) * -0.22;
      if (Math.abs(dx - lastDx) > 0.1 || Math.abs(dy - lastDy) > 0.1) {
        field.style.transform = "translate3d(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px,0)";
        lastDx = dx;
        lastDy = dy;
      }
    }
  }

  function setTarget(clientX, clientY) {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    tx = clamp((clientX / w) * 100, 0, 100);
    ty = clamp((clientY / h) * 100, 0, 100);
  }

  // 指针进入三个功能按钮区域时，光场自动退让，保证按钮文字与点击区域清晰稳定
  const actions = document.querySelector(".home-actions");
  if (actions) {
    const enter = function () { calmGoal = 1; };
    const leave = function () { calmGoal = 0; };
    actions.addEventListener("pointerenter", enter, { passive: true });
    actions.addEventListener("pointerleave", leave, { passive: true });
    actions.addEventListener("mouseenter", enter, { passive: true });
    actions.addEventListener("mouseleave", leave, { passive: true });
    actions.addEventListener("focusin", enter);
    actions.addEventListener("focusout", leave);
  }

  // 降低动态效果偏好：固定居中的明→暗渐变，不启动跟随与游走
  if (reduced) {
    apply(50, 50, 0, 0);
    return;
  }

  function loop() {
    if (!document.hidden) {
      calm += (calmGoal - calm) * 0.14;
      let goalX = tx;
      let goalY = ty;

      // 触屏设备：无输入时沿轨迹缓慢自动游走，形成与桌面不同的明暗变化
      if (touchMode && Date.now() > overrideUntil) {
        t += 0.006;
        goalX = clamp(50 + 24 * Math.sin(t) + tiltX, 5, 95);
        goalY = clamp(50 + 20 * Math.sin(t * 0.73 + 1.2) + tiltY, 5, 95);
      }

      const ease = touchMode ? 0.045 : 0.11;
      const dx = goalX - cx;
      const dy = goalY - cy;
      cx += dx * ease;
      cy += dy * ease;
      apply(cx, cy, Math.sqrt(dx * dx + dy * dy), calm);
    }
    raf(loop);
  }

  // 桌面鼠标 / 指针：光斑跟随指针，边缘由明到暗
  function onPointerMove(e) {
    if (e.pointerType === "touch") return;
    setTarget(e.clientX, e.clientY);
  }

  if (window.PointerEvent) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
  } else {
    window.addEventListener("mousemove", function (e) { setTarget(e.clientX, e.clientY); }, { passive: true });
  }

  document.addEventListener("mouseout", function (e) {
    if (!e.relatedTarget) {
      tx = 50;
      ty = 50;
    }
  });

  // 触屏：手指拖动时短暂牵引光场，松开后回到自动游走
  if (touchMode || "ontouchstart" in window) {
    window.addEventListener("touchmove", function (e) {
      if (e.touches && e.touches[0]) {
        setTarget(e.touches[0].clientX, e.touches[0].clientY);
        overrideUntil = Date.now() + 2200;
      }
    }, { passive: true });
    window.addEventListener("touchend", function () { overrideUntil = 0; }, { passive: true });

    // 设备方向传感器可用时轻微偏移光场；不主动申请权限，未授权则保持自动游走
    window.addEventListener("deviceorientation", function (e) {
      if (typeof e.gamma === "number" && typeof e.beta === "number") {
        tiltX = clamp(e.gamma * 0.35, -14, 14);
        tiltY = clamp((e.beta - 45) * 0.25, -14, 14);
      }
    });
  }

  window.addEventListener("resize", function () {
    tx = clamp(tx, 0, 100);
    ty = clamp(ty, 0, 100);
  });

  apply(50, 50, 0, 0);
  raf(loop);
})();
