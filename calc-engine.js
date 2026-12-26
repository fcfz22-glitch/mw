/* =========================================================
   calc-engine.js — 纯函数计算器引擎与缓存（支持负数与一元负号）
   ========================================================= */

(function (global) {
  "use strict";

  const OPERATORS = new Set(["+", "-", "×", "÷"]);
  const MAX_EXPR_LEN = 200;

  function tokenize(input) {
    const source = String(input).replace(/\s+/g, "");
    if (!source) throw new Error("表达式为空");
    if (source.length > MAX_EXPR_LEN) throw new Error("表达式过长");

    const tokens = [];
    let i = 0;
    while (i < source.length) {
      const ch = source[i];
      if ((ch >= "0" && ch <= "9") || ch === ".") {
        let num = "";
        let dots = 0;
        while (i < source.length && ((source[i] >= "0" && source[i] <= "9") || source[i] === ".")) {
          if (source[i] === ".") {
            dots++;
            if (dots > 1) throw new Error("数字格式错误");
          }
          num += source[i];
          i++;
        }
        if (num === ".") throw new Error("数字格式错误");
        tokens.push({ type: "number", value: Number(num) });
      } else if (OPERATORS.has(ch) || ch === "(" || ch === ")") {
        tokens.push({ type: ch });
        i++;
      } else {
        throw new Error("包含不支持的字符");
      }
    }
    return tokens;
  }

  function evaluateExpression(raw) {
    const tokens = tokenize(raw);
    let pos = 0;
    const peek = () => tokens[pos];
    const take = () => tokens[pos++];

    function parseExpression() {
      let value = parseTerm();
      while (peek() && (peek().type === "+" || peek().type === "-")) {
        const op = take().type;
        const right = parseTerm();
        value = op === "+" ? value + right : value - right;
      }
      return value;
    }

    function parseTerm() {
      let value = parseUnary();
      while (peek() && (peek().type === "×" || peek().type === "÷")) {
        const op = take().type;
        const right = parseUnary();
        if (op === "÷" && right === 0) throw new Error("不能除以 0");
        value = op === "×" ? value * right : value / right;
      }
      return value;
    }

    function parseUnary() {
      const t = peek();
      if (t && (t.type === "+" || t.type === "-")) {
        take();
        const value = parseUnary();
        return t.type === "-" ? -value : value;
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error("表达式不完整");
      if (t.type === "number") {
        take();
        return t.value;
      }
      if (t.type === "(") {
        take();
        const value = parseExpression();
        if (!peek() || peek().type !== ")") throw new Error("括号未闭合");
        take();
        return value;
      }
      throw new Error("表达式不完整");
    }

    const result = parseExpression();
    if (pos !== tokens.length) throw new Error("表达式格式错误");
    if (!Number.isFinite(result)) throw new Error("结果超出范围");
    // 消除浮点尾差，例如 0.1 + 0.2 → 0.3，-0 → 0
    const cleaned = Number(result.toPrecision(12));
    return Object.is(cleaned, -0) ? 0 : cleaned;
  }

  function formatNumber(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return "错误";
    const text = String(value);
    const negative = text.startsWith("-");
    const body = negative ? text.slice(1) : text;
    const [intPart, decPart] = body.split(".");
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (negative ? "-" : "") + grouped + (decPart ? "." + decPart : "");
  }

  function currentNumberSegment(expr) {
    const m = String(expr).match(/(?:-?\d+(?:\.\d*)?|\.\d+)$/);
    return m ? m[0] : "";
  }

  function endsWithOperator(expr) {
    return OPERATORS.has(expr.slice(-1));
  }

  function countUnclosedParens(expr) {
    let depth = 0;
    for (const ch of expr) {
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
    }
    return depth;
  }

  /** 根据按键更新表达式字符串（纯函数，便于覆盖负数与负号场景） */
  function applyKey(expr, key) {
    let s = String(expr);

    if (key === "AC") return "";
    if (key === "⌫") return s.slice(0, -1);

    if (key === "±") {
      const seg = currentNumberSegment(s);
      if (seg) {
        const start = s.length - seg.length;
        if (seg.startsWith("-")) {
          return s.slice(0, start) + seg.slice(1);
        }
        return s.slice(0, start) + "-" + seg;
      }
      // 没有当前数字时，直接输入负号，开启一个负数
      return s + "-";
    }

    if (key === ".") {
      const seg = currentNumberSegment(s);
      if (seg.includes(".")) return s;
      if (!seg) return s + "0.";
      return s + ".";
    }

    if (key >= "0" && key <= "9") {
      if (s === "0") return key;
      if (s.endsWith(")")) return s + "×" + key;
      return s + key;
    }

    if (key === "(") {
      if (s.endsWith(")") || /\d$/.test(s)) return s + "×(";
      return s + "(";
    }

    if (key === ")") {
      if (countUnclosedParens(s) > 0 && !endsWithOperator(s) && !s.endsWith("(")) {
        return s + ")";
      }
      return s;
    }

    if (OPERATORS.has(key)) {
      if (!s) return key === "-" ? "-" : s;
      if (s.endsWith("(")) return key === "-" ? s + "-" : s;

      // 运算符后紧跟负号：允许 5×-3、5+-3、(-5) 这类写法
      if (endsWithOperator(s)) {
        if (key === "-" && s.slice(-2) !== "+-" && s.slice(-2) !== "--") {
          // 若末尾已是 "×-" 或 "÷-"，再按 - 视为替换末尾负号无效
          if (s.slice(-2) === "×-" || s.slice(-2) === "÷-") return s;
          return s + "-";
        }
        // 用新运算符替换末尾的运算符（含 "+-" 这类一元负号组合）
        const trailing = /[+\-×÷]-$/.test(s) ? s.slice(0, -2) : s.slice(0, -1);
        return trailing + key;
      }
      return s + key;
    }

    return s;
  }

  /** 计算结果记忆缓存（按表达式去重，有限容量 LRU） */
  function createMemoEvaluator(limit) {
    const max = limit || 50;
    const map = new Map();
    return function evaluate(expr) {
      const key = String(expr).replace(/\s+/g, "");
      if (map.has(key)) {
        const cached = map.get(key);
        map.delete(key);
        map.set(key, cached);
        return cached;
      }
      const value = evaluateExpression(key);
      map.set(key, value);
      if (map.size > max) map.delete(map.keys().next().value);
      return value;
    };
  }

  // 仅允许计算器自身产生的字符与结构，防止本地存储中的恶意内容进入 DOM
  const SAFE_EXPR = /^[0-9.+\-×÷()]{1,200}$/;
  const SAFE_ID = /^c-[0-9a-z-]{1,60}$/;

  function isValidEntry(entry) {
    return !!(
      entry &&
      typeof entry.expr === "string" &&
      SAFE_EXPR.test(entry.expr) &&
      typeof entry.result === "number" &&
      Number.isFinite(entry.result) &&
      typeof entry.id === "string" &&
      SAFE_ID.test(entry.id)
    );
  }

  /** 计算历史缓存：持久化最近 N 条记录 */
  function createHistoryCache(maxEntries, storage) {
    const max = maxEntries || 20;
    const store = storage || null;
    const key = "hello-world-calc-cache";

    function load() {
      if (!store) return [];
      try {
        const raw = store.getItem(key);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list)
          ? list.filter(isValidEntry).slice(0, max)
          : [];
      } catch (e) {
        return [];
      }
    }

    function save(list) {
      if (!store) return;
      try {
        store.setItem(key, JSON.stringify(list));
      } catch (e) {
        /* 存储不可用时仅保留内存中的当前状态 */
      }
    }

    let items = load();

    return {
      max,
      list: () => items.slice(),
      add(expr, result) {
        if (!SAFE_EXPR.test(String(expr)) || !Number.isFinite(result)) return items.slice();
        const id = "c-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
        items = [{ id, expr: String(expr), result, time: Date.now() }, ...items].slice(0, max);
        save(items);
        return items.slice();
      },
      remove(id) {
        items = items.filter((item) => item.id !== id);
        save(items);
        return items.slice();
      },
      clear() {
        items = [];
        save(items);
        return [];
      }
    };
  }

  global.CalcEngine = {
    OPERATORS,
    evaluateExpression,
    formatNumber,
    currentNumberSegment,
    applyKey,
    createMemoEvaluator,
    createHistoryCache
  };
})(typeof window !== "undefined" ? window : globalThis);
