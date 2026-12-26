/* =========================================================
   palette.js — 动态渐变配色生成、预设与 CSS 导出
   ========================================================= */

(function () {
  "use strict";

  const CORE = window.SiteCore;
  const preview = document.getElementById("preview");
  const swatches = document.getElementById("swatches");
  const codeBox = document.getElementById("css-code");
  const presetsBox = document.getElementById("presets");

  const sliders = {
    h1: document.getElementById("h1"),
    h2: document.getElementById("h2"),
    h3: document.getElementById("h3"),
    speed: document.getElementById("speed")
  };
  const labels = {
    h1: document.getElementById("h1-val"),
    h2: document.getElementById("h2-val"),
    h3: document.getElementById("h3-val"),
    speed: document.getElementById("speed-val")
  };

  const PRESETS = [
    { name: "霓虹糖果", h1: 330, h2: 265, h3: 195, speed: 8 },
    { name: "极光", h1: 155, h2: 190, h3: 275, speed: 12 },
    { name: "日落", h1: 12, h2: 42, h3: 340, speed: 9 },
    { name: "海洋", h1: 195, h2: 225, h3: 165, speed: 14 }
  ];

  function clamp(value, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function hsl(h) {
    return `hsl(${clamp(h, 0, 360)}, 92%, 62%)`;
  }

  function currentCss() {
    const h1 = clamp(sliders.h1.value, 0, 360);
    const h2 = clamp(sliders.h2.value, 0, 360);
    const h3 = clamp(sliders.h3.value, 0, 360);
    const speed = clamp(sliders.speed.value, 2, 20);
    return {
      h1,
      h2,
      h3,
      speed,
      colors: [hsl(h1), hsl(h2), hsl(h3)],
      css: `background: linear-gradient(125deg, ${hsl(h1)}, ${hsl(h2)}, ${hsl(h3)}, ${hsl(h1)});\nbackground-size: 300% 300%;\nanimation: flow ${speed}s ease infinite;`
    };
  }

  function render() {
    const c = currentCss();
    labels.h1.textContent = `${c.h1}°`;
    labels.h2.textContent = `${c.h2}°`;
    labels.h3.textContent = `${c.h3}°`;
    labels.speed.textContent = `${c.speed}s`;

    preview.style.setProperty("--c1", c.colors[0]);
    preview.style.setProperty("--c2", c.colors[1]);
    preview.style.setProperty("--c3", c.colors[2]);
    preview.style.setProperty("--speed", `${c.speed}s`);

    swatches.textContent = "";
    c.colors.forEach((color) => {
      const chip = document.createElement("span");
      chip.className = "swatch";
      chip.textContent = color;
      swatches.appendChild(chip);
    });
    codeBox.textContent = c.css;
  }

  ["h1", "h2", "h3", "speed"].forEach((k) => sliders[k].addEventListener("input", render));

  PRESETS.forEach((p, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-chip";
    btn.dataset.preset = String(i);
    btn.textContent = p.name;
    presetsBox.appendChild(btn);
  });

  presetsBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    const p = PRESETS[Number(btn.dataset.preset)];
    sliders.h1.value = p.h1;
    sliders.h2.value = p.h2;
    sliders.h3.value = p.h3;
    sliders.speed.value = p.speed;
    render();
    CORE.showToast(`已应用「${p.name}」配色`);
  });

  document.getElementById("randomize").addEventListener("click", () => {
    ["h1", "h2", "h3"].forEach((k) => {
      sliders[k].value = Math.floor(Math.random() * 361);
    });
    sliders.speed.value = 4 + Math.floor(Math.random() * 12);
    render();
    CORE.showToast("已生成随机配色");
  });

  document.getElementById("copy-css").addEventListener("click", async () => {
    const css = currentCss().css;
    try {
      await navigator.clipboard.writeText(css);
      CORE.showToast("CSS 已复制到剪贴板");
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = css;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      CORE.showToast("CSS 已复制到剪贴板");
    }
  });

  document.getElementById("apply-bg").addEventListener("click", () => {
    const c = currentCss();
    const aurora = document.querySelector(".aurora");
    aurora.style.background = `linear-gradient(120deg, ${c.colors[0]}, ${c.colors[1]}, ${c.colors[2]}, ${c.colors[0]})`;
    aurora.style.animationDuration = `${c.speed * 1.5}s`;
    CORE.showToast("已把当前配色应用到整个页面背景");
  });

  render();
})();
