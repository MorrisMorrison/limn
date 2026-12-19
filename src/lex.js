// Turns Limn source text into a flat list of tokens.

export class LimnError extends Error {
  constructor(message, line, col) {
    super(line ? `${message} (line ${line}, column ${col})` : message);
    this.name = 'LimnError';
    this.reason = message;
    this.line = line;
    this.col = col;
  }
}

const KEYWORDS = new Set([
  'let', 'in', 'draw', 'if', 'then', 'else', 'fn', 'and', 'or', 'not', 'true', 'false',
]);

// Longest first, so `<=` wins over `<`.
const OPERATORS = ['=>', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '%', '|', '=', '(', ')', '[', ']', ','];

export function lex(source) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const push = (type, value, len) => {
    tokens.push({ type, value, line, col });
    i += len;
    col += len;
  };

  while (i < source.length) {
    const ch = source[i];

    if (ch === '\n') { i++; line++; col = 1; continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i++; col++; continue; }
    if (ch === '#') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }

    const rest = source.slice(i);

    const number = /^(\d+\.?\d*|\.\d+)/.exec(rest);
    if (number) { push('num', Number(number[0]), number[0].length); continue; }

    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (word) {
      push(KEYWORDS.has(word[0]) ? 'kw' : 'id', word[0], word[0].length);
      continue;
    }

    if (ch === '"') {
      const end = source.indexOf('"', i + 1);
      const text = end === -1 ? null : source.slice(i + 1, end);
      if (text === null || text.includes('\n')) {
        throw new LimnError('This string is missing its closing quote', line, col);
      }
      push('str', text, text.length + 2);
      continue;
    }

    const op = OPERATORS.find((o) => rest.startsWith(o));
    if (op) { push('op', op, op.length); continue; }

    throw new LimnError(`Unexpected character "${ch}"`, line, col);
  }

  tokens.push({ type: 'eof', value: null, line, col });
  return tokens;
}
