/* =========================================================
   core.js — 设备/浏览器识别、系统字体匹配与共享提示
   ========================================================= */

(function () {
  "use strict";

  let timer = null;

  function showToast(message) {
    let el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove("is-visible"), 2000);
  }

  /** 仅输出白名单内的标识，不把原始 UA 写入 DOM */
  function detectDevice() {
    const ua = String(navigator.userAgent || "").toLowerCase();
    const platform = String(
      (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ""
    ).toLowerCase();
    const source = platform + " " + ua;

    let device = "other";
    if (/iphone|ipad|ipod/.test(source)) device = "ios";
    else if (/android/.test(source)) device = "android";
    else if (/win/.test(source)) device = "win";
    else if (/mac/.test(source)) device = "mac";
    else if (/linux|x11/.test(source)) device = "linux";

    let engine = "other";
    if (/edg\//.test(ua)) engine = "blink";
    else if (/firefox\//.test(ua)) engine = "gecko";
    else if (/chrome\/|chromium\//.test(ua)) engine = "blink";
    else if (/safari\//.test(ua)) engine = "webkit";

    let input = "pointer";
    try {
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) input = "touch";
      else if ("ontouchstart" in window && navigator.maxTouchPoints > 0) input = "touch";
    } catch (e) {
      /* 忽略旧浏览器 matchMedia 缺失 */
    }

    const root = document.documentElement;
    root.setAttribute("data-device", device);
    root.setAttribute("data-engine", engine);
    root.setAttribute("data-input", input);

    return { device, engine, input };
  }

  document.addEventListener("DOMContentLoaded", () => {
    const info = detectDevice();
    const page = document.body.dataset.page || "";
    document.querySelectorAll(".sub-nav a").forEach((link) => {
      if (link.dataset.nav === page) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    });
    window.SiteCore.device = info;
  });

  window.SiteCore = { showToast, detectDevice, device: detectDevice() };
})();
