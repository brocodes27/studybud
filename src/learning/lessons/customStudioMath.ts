/** Pure recursive-descent mathematical expression evaluator (no eval or Function). */
type Token =
  | { type: "num"; value: number }
  | { type: "id"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "paren"; value: "(" | ")" }
  | { type: "comma" };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (a) => Math.sin(a),
  cos: (a) => Math.cos(a),
  tan: (a) => Math.tan(a),
  abs: (a) => Math.abs(a),
  sqrt: (a) => Math.sqrt(a),
  exp: (a) => Math.exp(a),
  ln: (a) => Math.log(a),
  log: (a) => Math.log10(a),
  floor: (a) => Math.floor(a),
  ceil: (a) => Math.ceil(a),
  round: (a) => Math.round(a),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
};

function tokenize(expr: string): Token[] {
  if (typeof expr !== "string" || !expr.trim() || expr.length > 140) {
    throw new Error("Invalid math expression");
  }
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const rest = expr.slice(i);
      const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
      if (!match) throw new Error(`Invalid number near "${rest.slice(0, 12)}"`);
      const value = Number(match[0]);
      if (!Number.isFinite(value)) throw new Error("Non-finite number literal");
      tokens.push({ type: "num", value });
      i += match[0].length;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const rest = expr.slice(i);
      const match = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(rest);
      if (!match) throw new Error("Invalid identifier");
      tokens.push({ type: "id", value: match[0] });
      i += match[0].length;
      continue;
    }
    throw new Error(`Unsupported character "${ch}" in expression`);
  }
  if (!tokens.length) throw new Error("Empty math expression");
  return tokens;
}

/** Evaluate a bounded math expression using recursive-descent parsing. */
export function evalMathExpr(
  expr: string,
  vars: Record<string, number> = {},
): number {
  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (
      peek()?.type === "op" &&
      ((peek() as { value: string }).value === "+" ||
        (peek() as { value: string }).value === "-")
    ) {
      const op = (consume() as { value: "+" | "-" }).value;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (
      peek()?.type === "op" &&
      ((peek() as { value: string }).value === "*" ||
        (peek() as { value: string }).value === "/")
    ) {
      const op = (consume() as { value: "*" | "/" }).value;
      const right = parseUnary();
      left = op === "*" ? left * right : right === 0 ? NaN : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === "op") {
      const val = (peek() as { value: string }).value;
      if (val === "+") {
        consume();
        return parseUnary();
      }
      if (val === "-") {
        consume();
        return -parseUnary();
      }
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exp = parseUnary();
      return base ** exp;
    }
    return base;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of math expression");
    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "paren" && tok.value === "(") {
      consume();
      const value = parseAddSub();
      const close = consume();
      if (!close || close.type !== "paren" || close.value !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      return value;
    }
    if (tok.type === "id") {
      consume();
      const name = tok.value;
      if (peek()?.type === "paren" && (peek() as { value: string }).value === "(") {
        const fn = FUNCTIONS[name];
        if (!fn) throw new Error(`Unsupported math function: ${name}`);
        consume();
        const args: number[] = [];
        if (!(peek()?.type === "paren" && (peek() as { value: string }).value === ")")) {
          args.push(parseAddSub());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseAddSub());
          }
        }
        const close = consume();
        if (!close || close.type !== "paren" || close.value !== ")") {
          throw new Error(`Missing ')' after ${name}(...)`);
        }
        if (name === "min" || name === "max") {
          if (args.length < 1) throw new Error(`${name}() needs arguments`);
        } else if (args.length !== 1) {
          throw new Error(`${name}() expects 1 argument`);
        }
        return fn(...args);
      }
      if (Object.prototype.hasOwnProperty.call(vars, name)) {
        const val = vars[name];
        return typeof val === "number" && Number.isFinite(val) ? val : NaN;
      }
      if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
        return CONSTANTS[name];
      }
      throw new Error(`Unknown math variable: ${name}`);
    }
    throw new Error("Unexpected token in math expression");
  }

  const out = parseAddSub();
  if (pos !== tokens.length) {
    throw new Error("Unexpected trailing tokens in math expression");
  }
  return Number.isFinite(out) ? out : NaN;
}

/** Sample a curve across [xMin, xMax] keeping finite points only. */
export function sampleCurve(
  expr: string,
  vars: Record<string, number>,
  xMin: number,
  xMax: number,
  samples = 96,
): { x: number; y: number }[] {
  const count = Math.max(2, samples);
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const x = xMin + ((xMax - xMin) * i) / count;
    try {
      const y = evalMathExpr(expr, { ...vars, x });
      if (Number.isFinite(y)) pts.push({ x, y });
    } catch {
      return [];
    }
  }
  return pts;
}

/** Compute value and central finite-difference derivative at x0. */
export function numericDerivative(
  expr: string,
  vars: Record<string, number>,
  x0: number,
  h = 1e-4,
): { y0: number; slope: number } {
  try {
    const y0 = evalMathExpr(expr, { ...vars, x: x0 });
    const yPlus = evalMathExpr(expr, { ...vars, x: x0 + h });
    const yMinus = evalMathExpr(expr, { ...vars, x: x0 - h });
    const slope = (yPlus - yMinus) / (2 * h);
    return {
      y0: Number.isFinite(y0) ? y0 : NaN,
      slope: Number.isFinite(slope) ? slope : NaN,
    };
  } catch {
    return { y0: NaN, slope: NaN };
  }
}

/** Locate the first root/intersection between two expressions on [xMin, xMax]. */
export function findIntersection(
  exprA: string,
  exprB: string,
  vars: Record<string, number>,
  xMin: number,
  xMax: number,
  samples = 120,
): { x: number; y: number } | null {
  const diff = (x: number) => {
    const ya = evalMathExpr(exprA, { ...vars, x });
    const yb = evalMathExpr(exprB, { ...vars, x });
    return ya - yb;
  };
  let prevX = xMin;
  let prevD = NaN;
  try {
    prevD = diff(prevX);
  } catch {
    return null;
  }
  for (let i = 1; i <= samples; i++) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    let d = NaN;
    try {
      d = diff(x);
    } catch {
      return null;
    }
    if (Number.isFinite(d) && Math.abs(d) < 1e-9) {
      const y = evalMathExpr(exprA, { ...vars, x });
      return Number.isFinite(y) ? { x, y } : null;
    }
    if (Number.isFinite(prevD) && Number.isFinite(d) && prevD * d < 0) {
      let lo = prevX;
      let hi = x;
      let dLo = prevD;
      for (let iter = 0; iter < 16; iter++) {
        const mid = (lo + hi) / 2;
        const dMid = diff(mid);
        if (!Number.isFinite(dMid)) break;
        if (Math.abs(dMid) < 1e-9) {
          lo = mid;
          hi = mid;
          break;
        }
        if (dLo * dMid <= 0) {
          hi = mid;
        } else {
          lo = mid;
          dLo = dMid;
        }
      }
      const rootX = (lo + hi) / 2;
      const rootY = evalMathExpr(exprA, { ...vars, x: rootX });
      return Number.isFinite(rootY) ? { x: rootX, y: rootY } : null;
    }
    prevX = x;
    prevD = d;
  }
  return null;
}
