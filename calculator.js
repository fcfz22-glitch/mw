/* =========================================================
   calculator.js — 计算器界面、键盘输入与本地缓存
   ========================================================= */

(function () {
  "use strict";

  const E = window.CalcEngine;
  const CORE = window.SiteCore;
  if (!E) return;

  const MAX_CACHE = 20;
  const exprEl = document.getElementById("expression");
  const resultEl = document.getElementById("result");
  const keypad = document.getElementById("keypad");
  const listEl = document.getElementById("history-list");
  const countEl = document.getElementById("cache-count");
  const clearBtn = document.getElementById("clear-cache");

  const memoEval = E.createMemoEvaluator(50);
  const cache = E.createHistoryCache(MAX_CACHE, window.localStorage);

  let expr = "";
  let lastCalculated = null;
  let justEvaluated = false;

  function isComplete(s) {
    return /\d$/.test(s) || s.endsWith(")");
  }

  function renderDisplay() {
    exprEl.textContent = expr || (lastCalculated ? lastCalculated.expr + " =" : "");

    if (!expr) {
      resultEl.textContent = "0";
      resultEl.classList.remove("is-error");
      return;
    }

    if (!isComplete(expr)) {
      // 输入进行中，直接显示当前表达式（保留负号与未完成的运算符）
      resultEl.textContent = expr;
      resultEl.classList.remove("is-error");
      return;
    }

    try {
      const value = memoEval(expr);
      resultEl.textContent = E.formatNumber(value);
      resultEl.classList.remove("is-error");
    } catch (e) {
      resultEl.textContent = expr;
      resultEl.classList.remove("is-error");
    }
  }

  // 统一使用 textContent / DOM 节点构造，避免任何字符串拼接进入 HTML
  function renderHistory() {
    const items = cache.list();
    countEl.textContent = `${items.length} / ${MAX_CACHE}`;
    listEl.textContent = "";

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = "还没有计算记录。按下「=」后，结果会自动存入缓存。";
      listEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "history-item";

      const use = document.createElement("button");
      use.type = "button";
      use.className = "history-use";
      use.dataset.reuse = item.id;
      use.title = "将结果填入计算器";

      const exprSpan = document.createElement("span");
      exprSpan.className = "history-expr";
      exprSpan.textContent = item.expr + " =";

      const valSpan = document.createElement("span");
      valSpan.className = "history-val";
      valSpan.textContent = E.formatNumber(item.result);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "history-del";
      del.dataset.delete = item.id;
      del.setAttribute("aria-label", "删除这条缓存");
      del.textContent = "×";

      use.appendChild(exprSpan);
      use.appendChild(valSpan);
      row.appendChild(use);
      row.appendChild(del);
      frag.appendChild(row);
    });
    listEl.appendChild(frag);
  }

  function press(key) {
    if (key === "=") {
      if (!expr) return;
      try {
        const value = memoEval(expr);
        const source = expr;
        cache.add(source, value);
        lastCalculated = { expr: source, result: value };
        expr = String(value);
        justEvaluated = true;
        renderDisplay();
        renderHistory();
      } catch (err) {
        resultEl.textContent = err.message || "表达式错误";
        resultEl.classList.add("is-error");
        CORE.showToast(err.message || "表达式错误");
      }
      return;
    }

    // 计算完成后直接输入数字，开始新一轮计算；输入运算符则延续结果
    if (justEvaluated && /^[0-9.]$/.test(key)) {
      expr = "";
    }
    justEvaluated = false;

    expr = E.applyKey(expr, key);
    renderDisplay();
  }

  keypad.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-key]");
    if (btn) press(btn.dataset.key);
  });

  listEl.addEventListener("click", (e) => {
    const del = e.target.closest("[data-delete]");
    if (del) {
      cache.remove(del.dataset.delete);
      renderHistory();
      CORE.showToast("已删除该条缓存");
      return;
    }
    const reuse = e.target.closest("[data-reuse]");
    if (reuse) {
      const item = cache.list().find((x) => x.id === reuse.dataset.reuse);
      if (!item) return;
      expr = String(item.result);
      justEvaluated = false;
      renderDisplay();
      CORE.showToast("已填入缓存结果");
    }
  });

  clearBtn.addEventListener("click", () => {
    cache.clear();
    renderHistory();
    CORE.showToast("计算缓存已清空");
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    let mapped = null;

    if (/^[0-9]$/.test(k)) mapped = k;
    else if (k === ".") mapped = ".";
    else if (k === "+") mapped = "+";
    else if (k === "-") mapped = "-";
    else if (k === "*") mapped = "×";
    else if (k === "/") { mapped = "÷"; e.preventDefault(); }
    else if (k === "(" || k === ")") mapped = k;
    else if (k === "Enter" || k === "=") { mapped = "="; e.preventDefault(); }
    else if (k === "Backspace") { mapped = "⌫"; e.preventDefault(); }
    else if (k === "Escape" || k === "Delete") mapped = "AC";
    else if (k.toLowerCase() === "n") mapped = "±";

    if (mapped) {
      press(mapped);
    }
  });

  renderDisplay();
  renderHistory();
})();
