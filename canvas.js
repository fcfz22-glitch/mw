/* =========================================================
   canvas.js — Canvas 2D 彩色粒子流、指针光晕与点击迸发
   ========================================================= */

(function () {
  "use strict";

  const canvas = document.getElementById("fx-canvas");
  const stage = document.getElementById("stage");
  const density = document.getElementById("density");
  const velocity = document.getElementById("velocity");
  const toggleBtn = document.getElementById("toggle-run");
  const clearBtn = document.getElementById("clear-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
  let width = 0;
  let height = 0;
  let particles = [];
  let sparks = [];
  let rings = [];
  let running = true;
  let hueCursor = 0;
  const pointer = { x: -999, y: -999, active: false };

  function resize() {
    const rect = stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    width = Math.max(rect.width, 300);
    height = Math.max(rect.height, 240);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "rgba(8, 5, 26, 1)";
    ctx.fillRect(0, 0, width, height);
  }

  function makeParticle(x, y, burstHue) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.4 + Math.random() * 1.1;
    return {
      x: x !== undefined ? x : Math.random() * width,
      y: y !== undefined ? y : Math.random() * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 1.8 + Math.random() * 2.8,
      hue: burstHue !== undefined ? burstHue : Math.random() * 360
    };
  }

  function syncCount() {
    const target = Number(density.value);
    while (particles.length < target) particles.push(makeParticle());
    if (particles.length > target) particles.length = target;
  }

  function draw() {
    const speed = Number(velocity.value);

    // 半透明覆盖形成拖尾
    ctx.fillStyle = "rgba(8, 5, 26, 0.16)";
    ctx.fillRect(0, 0, width, height);

    // 指针光晕：鼠标一动即可看到明暗与色彩反馈
    if (pointer.active) {
      const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 110);
      grad.addColorStop(0, "hsla(" + hueCursor + ", 100%, 72%, 0.34)");
      grad.addColorStop(0.45, "hsla(" + ((hueCursor + 60) % 360) + ", 100%, 62%, 0.10)");
      grad.addColorStop(1, "rgba(8, 5, 26, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 110, 0, Math.PI * 2);
      ctx.fill();
    }

    // 点击扩散光圈
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.r += 5 + speed * 0.6;
      ring.alpha *= 0.94;
      if (ring.alpha < 0.02) {
        rings.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.strokeStyle = "hsla(" + ring.hue + ", 100%, 70%, " + ring.alpha.toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 指针划过的光点拖尾
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life *= 0.9;
      if (s.life < 0.03) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.fillStyle = "hsla(" + s.hue + ", 100%, 75%, " + s.life.toFixed(3) + ")";
      ctx.arc(s.x, s.y, s.r * s.life + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of particles) {
      p.x += p.vx * speed;
      p.y += p.vy * speed;
      p.hue = (p.hue + 0.35) % 360;

      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      if (p.y > height + 10) p.y = -10;

      if (pointer.active) {
        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 170 && dist > 1) {
          const force = (170 - dist) / 170;
          // 推开并带一点旋涡，让移动轨迹更明显
          p.x -= (dx / dist) * force * 5.2 + (dy / dist) * force * 1.1;
          p.y -= (dy / dist) * force * 5.2 - (dx / dist) * force * 1.1;
        }
      }

      ctx.beginPath();
      ctx.fillStyle = "hsla(" + p.hue + ", 95%, 65%, 0.2)";
      ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = "hsla(" + p.hue + ", 95%, 68%, 0.95)";
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 邻近粒子连线
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < 110 * 110) {
          ctx.beginPath();
          ctx.strokeStyle = "hsla(" + ((a.hue + b.hue) / 2) + ", 90%, 66%, " + (0.22 * (1 - Math.sqrt(dist2) / 110)).toFixed(3) + ")";
          ctx.lineWidth = 0.8;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    if (running) raf(draw);
  }

  function setPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = clientX - rect.left;
    pointer.y = clientY - rect.top;
    pointer.active = true;
    hueCursor = (hueCursor + 7) % 360;
    sparks.push({ x: pointer.x, y: pointer.y, r: 2.2 + Math.random() * 2, hue: hueCursor, life: 1 });
    if (sparks.length > 120) sparks.splice(0, sparks.length - 120);
  }

  // 优先使用 Pointer Events，旧浏览器降级到鼠标与触摸事件
  if (window.PointerEvent) {
    canvas.addEventListener("pointermove", (e) => setPointer(e.clientX, e.clientY), { passive: true });
    canvas.addEventListener("pointerleave", () => { pointer.active = false; });
  } else {
    canvas.addEventListener("mousemove", (e) => setPointer(e.clientX, e.clientY), { passive: true });
    canvas.addEventListener("mouseleave", () => { pointer.active = false; });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches && e.touches[0]) setPointer(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    canvas.addEventListener("touchend", () => { pointer.active = false; });
  }

  function burst(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const baseHue = Math.random() * 360;
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2 + Math.random() * 0.2;
      const power = 2.5 + Math.random() * 3.5;
      const p = makeParticle(x, y, (baseHue + i * 12) % 360);
      p.vx = Math.cos(angle) * power;
      p.vy = Math.sin(angle) * power;
      particles.push(p);
    }
    rings.push({ x, y, r: 6, alpha: 0.95, hue: baseHue });
    density.value = String(Math.min(160, particles.length));
    if (!running) {
      running = true;
      toggleBtn.textContent = "暂停";
      raf(draw);
    }
  }

  if (window.PointerEvent) {
    canvas.addEventListener("pointerdown", (e) => burst(e.clientX, e.clientY), { passive: true });
  } else {
    canvas.addEventListener("click", (e) => burst(e.clientX, e.clientY));
    canvas.addEventListener("touchend", (e) => {
      if (e.changedTouches && e.changedTouches[0]) {
        burst(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        pointer.active = false;
      }
    }, { passive: true });
  }

  window.addEventListener("blur", () => { pointer.active = false; });

  density.addEventListener("input", syncCount);
  toggleBtn.addEventListener("click", () => {
    running = !running;
    toggleBtn.textContent = running ? "暂停" : "继续";
    if (running) raf(draw);
  });

  clearBtn.addEventListener("click", () => {
    ctx.fillStyle = "rgba(8, 5, 26, 1)";
    ctx.fillRect(0, 0, width, height);
    particles = [];
    sparks = [];
    rings = [];
    syncCount();
  });

  window.addEventListener("resize", () => {
    resize();
    syncCount();
  });

  resize();
  syncCount();
  raf(draw);
})();
