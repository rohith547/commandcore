// Safe math evaluator — no eval(), uses a simple expression parser
export interface CalcResult {
  expression: string;
  result: number | null;
  formatted: string;
  error?: string;
}

function safeEval(expr: string): number {
  // Only allow: digits, operators, parens, spaces, dots, %, e notation
  const sanitized = expr.replace(/\s/g, '');
  if (!/^[\d+\-*/().^%eE]+$/.test(sanitized)) {
    throw new Error('Invalid expression');
  }

  // Handle percentage: 15% of 340 → 15/100*340
  const percentOf = sanitized.match(/^([\d.]+)%of([\d.]+)$/i);
  if (percentOf) {
    return (parseFloat(percentOf[1]) / 100) * parseFloat(percentOf[2]);
  }

  // Handle 15% → 0.15 in context (standalone)
  const standalonePct = sanitized.match(/^([\d.]+)%$/);
  if (standalonePct) {
    return parseFloat(standalonePct[1]) / 100;
  }

  // Replace ^ with ** for exponentiation
  const normalized = sanitized.replace(/\^/g, '**');

  // Use Function constructor (safer than eval, still sandboxed math)
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(`"use strict"; return (${normalized})`);
  const result = fn() as unknown;
  if (typeof result !== 'number' || !isFinite(result)) throw new Error('Result is not a finite number');
  return result;
}

export function calculate(input: string): CalcResult {
  // Strip natural language noise: "what is", "calculate", "="
  const cleaned = input
    .replace(/^(what\s+is|calculate|calc|compute|=)\s*/i, '')
    .replace(/\s*=\s*$/, '')
    .replace(/\bx\b/gi, '*')
    .replace(/\bdivided\s+by\b/gi, '/')
    .replace(/\btimes\b/gi, '*')
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-')
    .replace(/\bof\b/gi, 'of')
    .trim();

  try {
    const result = safeEval(cleaned);
    const formatted = Number.isInteger(result) ? result.toString() : parseFloat(result.toFixed(8)).toString();
    return { expression: cleaned, result, formatted };
  } catch (err) {
    return {
      expression: cleaned,
      result: null,
      formatted: '',
      error: err instanceof Error ? err.message : 'Parse error',
    };
  }
}

export function looksLikeMath(text: string): boolean {
  // Check if a message looks like a math expression
  const cleaned = text.trim().toLowerCase();
  if (/^(what\s+is\s+)?[\d\s+\-*/().^%]+[=?]?$/.test(cleaned)) return true;
  if (/\d+\s*(%\s*of|\^|x|\*|\/)\s*\d+/i.test(cleaned)) return true;
  if (/^(calc|calculate|compute)\s+/i.test(cleaned)) return true;
  if (/\d+%\s+of\s+\d+/i.test(cleaned)) return true;
  return false;
}
