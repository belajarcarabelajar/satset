#!/usr/bin/env bun
/**
 * Lists every client database call in apps/web/src for the policy contract test (plan T5).
 *
 *   bun scripts/extract-client-calls.ts            write server/test/fixtures/client-calls.json
 *   bun scripts/extract-client-calls.ts --check    exit 1 when the file on disk is stale
 *   --root <dir>   scan another repository tree (used to test the extractor on a scratch fixture)
 *   --verbose      also print skipped sites and mutation chains that end in .select()
 *
 * Bracket scanning over comment-masked source, not an AST (plan T5 deferral).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

type Action = 'select' | 'count' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc';
interface TableCall { file: string; line: number; table: string; action: Action; columns: string[] }
interface RpcCall { file: string; line: number; rpc: string; action: 'rpc'; columns: string[] }
interface DynamicCall { file: string; line: number; kind: 'from' | 'rpc'; expr: string; action: Action; columns: string[] }
interface Note { file: string; line: number; message: string }
// Line numbers stay out of the JSON: any edit above a call would make --check fail without a real call change.
type Unlined<T> = Omit<T, 'line'>;
interface Output { calls: Unlined<TableCall>[]; rpc: Unlined<RpcCall>[]; dynamic: Unlined<DynamicCall>[]; counts: Record<string, unknown> }

function unlined<T extends { line: number }>({ line: _line, ...rest }: T): Unlined<T> {
  return rest;
}

const DYN = '<dynamic>';
const HOLE = '\u0000';
const SRC_DIR = 'apps/web/src';
const SHIM = 'apps/web/src/integrations/supabase/client.ts';
const OUT = 'server/test/fixtures/client-calls.json';

const FILTERS = new Set(['eq', 'neq', 'is', 'lt', 'lte', 'gt', 'gte', 'like', 'ilike', 'in', 'not', 'order']);
const MUTATIONS = new Set(['insert', 'update', 'upsert', 'delete']);
const NO_COLUMNS = new Set(['range', 'limit', 'single', 'maybeSingle']);
const PROMISE = new Set(['then', 'catch', 'finally']);
const NOT_DB_RECEIVER = /^(Array|Buffer|\w+Array|Iterator)$/;
// `<`, `>` and `}` are left out so JSX closing tags such as `</div>` never open a regex literal.
const REGEX_PREV = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', '+', '-', '*', '%', '~', '^']);
const REGEX_WORDS = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await', 'instanceof']);

interface Source { text: string; code: Uint8Array; comment: Uint8Array; lineStarts: number[] }
type Range = [number, number];
interface Method { name: string; args: Range[]; at: number }

function endOfQuoted(src: string, i: number): number {
  const q = src[i];
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') { j += 2; continue; }
    if (c === q) return j + 1;
    // An apostrophe in JSX text is not a string; stop at the line end.
    if (c === '\n') return j;
    j++;
  }
  return j;
}

function endOfRegex(src: string, i: number): number {
  let j = i + 1;
  let inClass = false;
  while (j < src.length) {
    const c = src[j];
    if (c === '\n') return -1;
    if (c === '\\') { j += 2; continue; }
    if (inClass) { if (c === ']') inClass = false; }
    else if (c === '[') inClass = true;
    else if (c === '/') {
      j++;
      while (j < src.length && /[a-z]/i.test(src[j])) j++;
      return j;
    }
    j++;
  }
  return -1;
}

function scan(src: string): Source {
  const n = src.length;
  const text = src.split('');
  const code = new Uint8Array(n);
  const comment = new Uint8Array(n);
  const modes: ('code' | 'tpl')[] = ['code'];
  const exprDepth: number[] = [];
  let depth = 0;
  let prev = '';
  let word = '';
  let i = 0;
  while (i < n) {
    const c = src[i];
    if (modes[modes.length - 1] === 'tpl') {
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { modes.pop(); i++; prev = '`'; continue; }
      if (c === '$' && src[i + 1] === '{') { modes.push('code'); exprDepth.push(depth); depth++; i += 2; prev = '{'; continue; }
      i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') { text[i] = ' '; comment[i] = 1; i++; }
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const stop = close < 0 ? n : close + 2;
      for (; i < stop; i++) { comment[i] = 1; if (src[i] !== '\n') text[i] = ' '; }
      continue;
    }
    if (c === "'" || c === '"') { i = endOfQuoted(src, i); prev = c; continue; }
    if (c === '`') { modes.push('tpl'); i++; continue; }
    if (c === '/' && (prev === 'w' ? REGEX_WORDS.has(word) : REGEX_PREV.has(prev))) {
      const end = endOfRegex(src, i);
      if (end > 0) { i = end; prev = 'r'; continue; }
    }
    if (/[\w$]/.test(c)) {
      let j = i;
      while (j < n && /[\w$]/.test(src[j])) { code[j] = 1; j++; }
      word = src.slice(i, j);
      prev = 'w';
      i = j;
      continue;
    }
    code[i] = 1;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (exprDepth.length && exprDepth[exprDepth.length - 1] === depth) {
        exprDepth.pop();
        modes.pop();
        code[i] = 0;
      }
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  const lineStarts = [0];
  for (let k = 0; k < n; k++) if (src[k] === '\n') lineStarts.push(k + 1);
  return { text: text.join(''), code, comment, lineStarts };
}

function lineOf(s: Source, index: number): number {
  let lo = 0;
  let hi = s.lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s.lineStarts[mid] <= index) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

function closeOf(s: Source, open: number): number {
  let depth = 0;
  for (let i = open; i < s.text.length; i++) {
    if (!s.code[i]) continue;
    const c = s.text[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function splitTop(s: Source, start: number, end: number): Range[] {
  const parts: Range[] = [];
  let depth = 0;
  let from = start;
  for (let i = start; i < end; i++) {
    if (!s.code[i]) continue;
    const c = s.text[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === ',' && depth === 0) { parts.push([from, i]); from = i + 1; }
  }
  parts.push([from, end]);
  return parts.filter(([a, b]) => s.text.slice(a, b).trim() !== '');
}

function stripCast(raw: string): string {
  return raw.trim().replace(/\s+(?:as|satisfies)\s+[\w$.<>[\]|, ]+$/, '').trim();
}

function literal(raw: string): string | null {
  const t = stripCast(raw);
  const m = /^(['"])((?:\\.|(?!\1)[^\\\n])*)\1$/.exec(t) ?? /^(`)((?:\\.|[^`\\$]|\$(?!\{))*)`$/.exec(t);
  return m ? m[2].replace(/\\(.)/g, '$1') : null;
}

function patternText(raw: string): string | null {
  const lit = literal(raw);
  if (lit !== null) return lit;
  const t = stripCast(raw);
  if (t.length < 2 || !t.startsWith('`') || !t.endsWith('`')) return null;
  let out = '';
  let i = 1;
  while (i < t.length - 1) {
    if (t[i] === '\\') { out += t[i + 1] ?? ''; i += 2; continue; }
    if (t[i] === '$' && t[i + 1] === '{') {
      let d = 0;
      let j = i + 1;
      for (; j < t.length; j++) {
        if (t[j] === '{') d++;
        else if (t[j] === '}' && --d === 0) break;
      }
      out += HOLE;
      i = j + 1;
      continue;
    }
    out += t[i];
    i++;
  }
  return out;
}

function splitPlain(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const c of str) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (c === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
  }
  parts.push(cur);
  return parts.map((p) => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
}

function selectFields(str: string): string[] {
  return splitPlain(str).map((f) => (f.includes(HOLE) ? DYN : f));
}

function orColumns(str: string): string[] {
  const cols: string[] = [];
  for (const part of splitPlain(str)) {
    const group = /^(?:not\.)?(?:and|or)\((.*)\)$/s.exec(part);
    if (group) { cols.push(...orColumns(group[1])); continue; }
    const col = part.split('.')[0].trim();
    cols.push(!col || col.includes(HOLE) ? DYN : col);
  }
  return cols;
}

function trimRange(s: Source, [a, b]: Range): Range {
  while (a < b && /\s/.test(s.text[a])) a++;
  while (b > a && /\s/.test(s.text[b - 1])) b--;
  const cast = /\s+(?:as|satisfies)\s+[\w$.<>[\]|, ]+$/.exec(s.text.slice(a, b));
  if (cast) {
    b = a + cast.index;
    while (b > a && /\s/.test(s.text[b - 1])) b--;
  }
  return [a, b];
}

function objectKeys(s: Source, range: Range): string[] {
  const [i, j] = trimRange(s, range);
  const first = s.text[i];
  const last = s.text[j - 1];
  if (first === '[' && last === ']' && closeOf(s, i) === j - 1) {
    return splitTop(s, i + 1, j - 1).flatMap((r) => objectKeys(s, r));
  }
  if (first === '{' && last === '}' && closeOf(s, i) === j - 1) {
    return splitTop(s, i + 1, j - 1).map(([a, b]) => {
      const entry = s.text.slice(a, b).trim();
      const m = /^(?:(['"])(.*?)\1|([A-Za-z_$][\w$]*|\d+))\s*(?::|\(|$)/s.exec(entry);
      return entry.startsWith('...') || !m ? DYN : (m[2] ?? m[3]);
    });
  }
  return [DYN];
}

function argText(s: Source, m: Method, k: number): string | undefined {
  const r = m.args[k];
  return r ? s.text.slice(r[0], r[1]) : undefined;
}

function readChain(s: Source, pos: number): { methods: Method[]; end: number } {
  const methods: Method[] = [];
  const t = s.text;
  for (;;) {
    let j = pos;
    while (j < t.length && /\s/.test(t[j])) j++;
    // `(supabase.from('x') as any).select(...)`: skip the cast and the closing paren of the wrapper.
    const cast = /^(?:as|satisfies)\s+[A-Za-z_$][\w$.]*(?:<[^()]*?>)?(?:\[\])?\s*\)/.exec(t.slice(j, j + 120));
    if (cast && s.code[j]) { pos = j + cast[0].length; continue; }
    if ((t[j] === '!' || t[j] === '?') && t[j + 1] === '.') j++;
    if (t[j] !== '.' || !s.code[j]) break;
    const m = /^\.\s*([A-Za-z_$][\w$]*)\s*(?:<[^()]*?>\s*)?\(/.exec(t.slice(j, j + 200));
    if (!m || PROMISE.has(m[1])) break;
    const open = j + m[0].length - 1;
    const close = closeOf(s, open);
    if (close < 0) break;
    methods.push({ name: m[1], args: splitTop(s, open + 1, close), at: j });
    pos = close + 1;
  }
  return { methods, end: pos };
}

function builderVariable(s: Source, receiverStart: number): string | null {
  const before = s.text.slice(Math.max(0, receiverStart - 160), receiverStart);
  const m = /(?:^|[^\w$.])(?:(?:let|const|var)\s+)?([A-Za-z_$][\w$]*)\s*(?::\s*[\w$.<>[\]| ]+)?(?<![=!<>])=\s*\(?\s*$/.exec(before);
  return m ? m[1] : null;
}

function continuations(s: Source, name: string, start: number): Method[] {
  const t = s.text;
  let depth = 0;
  let end = t.length;
  for (let i = start; i < t.length; i++) {
    if (!s.code[i]) continue;
    if (t[i] === '{') depth++;
    else if (t[i] === '}') { if (depth === 0) { end = i; break; } depth--; }
  }
  const escaped = name.replace(/\$/g, '\\$');
  const re = new RegExp(`(?<![\\w$.])${escaped}(?=\\s*[!?]?\\.\\s*[A-Za-z_$])`, 'g');
  re.lastIndex = start;
  const methods: Method[] = [];
  for (let m = re.exec(t); m && m.index < end; m = re.exec(t)) {
    if (s.code[m.index]) methods.push(...readChain(s, m.index + name.length).methods);
  }
  return methods;
}

function norm(cols: string[]): string[] {
  return [...new Set(cols)].sort();
}

function describe(s: Source, methods: Method[], note: (at: number, message: string) => void) {
  const cols: string[] = [];
  let mutation: Action | null = null;
  let lastSelect: Method | null = null;
  for (const m of methods) {
    const a0 = argText(s, m, 0);
    if (MUTATIONS.has(m.name)) {
      mutation ??= m.name as Action;
      if (m.name !== 'delete') cols.push(...(m.args[0] ? objectKeys(s, m.args[0]) : [DYN]));
      const options = argText(s, m, 1);
      if (m.name === 'upsert' && options && /\bonConflict\s*:/.test(options)) {
        const oc = /\bonConflict\s*:\s*(['"`])([^'"`$\\]*)\1/.exec(options);
        cols.push(...(oc ? splitPlain(oc[2]) : [DYN]));
      }
    } else if (m.name === 'select') {
      lastSelect = m;
      const p = a0 === undefined ? '*' : patternText(a0);
      cols.push(...(p === null ? [DYN] : selectFields(p)));
    } else if (FILTERS.has(m.name)) {
      const c = a0 === undefined ? null : literal(a0);
      cols.push(c === null ? DYN : c);
    } else if (m.name === 'or') {
      const p = a0 === undefined ? null : patternText(a0);
      cols.push(...(p === null ? [DYN] : orColumns(p)));
    } else if (!NO_COLUMNS.has(m.name)) {
      note(m.at, `unknown chain method .${m.name}() (columns not read)`);
    }
  }
  const head = lastSelect ? /\bhead\s*:\s*true\b/.test(argText(s, lastSelect, 1) ?? '') : false;
  const action: Action = mutation ?? (head ? 'count' : 'select');
  // The shim sends fields '*' when the chain never calls select().
  if (!mutation && !lastSelect) cols.push('*');
  return { action, columns: norm(cols), returning: mutation !== null && lastSelect !== null };
}

function receiverOf(s: Source, dot: number): { name: string; start: number } {
  let i = dot - 1;
  while (i >= 0 && /\s/.test(s.text[i])) i--;
  let start = i + 1;
  while (start > 0 && /[\w$]/.test(s.text[start - 1])) start--;
  return { name: start <= i ? s.text.slice(start, i + 1) : s.text[i] ?? '', start };
}

interface Collected { calls: TableCall[]; rpc: RpcCall[]; dynamic: DynamicCall[]; notes: Note[]; skipped: Note[] }

function extractFile(file: string, src: string, out: Collected): void {
  const s = scan(src);
  const t = s.text;
  for (const m of src.matchAll(/\.\s*(from|rpc)\s*\(/g)) {
    const dot = m.index!;
    const kind = m[1] as 'from' | 'rpc';
    const line = lineOf(s, dot);
    if (!s.code[dot]) {
      out.skipped.push({ file, line, message: `.${kind}( inside a ${s.comment[dot] ? 'comment' : 'string'}` });
      continue;
    }
    const receiver = receiverOf(s, dot);
    if (receiver.name === 'storage' || NOT_DB_RECEIVER.test(receiver.name)) {
      out.skipped.push({ file, line, message: `${receiver.name}.${kind}( is not a DB call` });
      continue;
    }
    const open = dot + m[0].length - 1;
    const close = closeOf(s, open);
    if (close < 0) { out.notes.push({ file, line, message: `unbalanced .${kind}( call` }); continue; }
    const args = splitTop(s, open + 1, close);
    const nameArg = args[0] ? t.slice(args[0][0], args[0][1]).trim() : '';
    const name = literal(nameArg);
    if (receiver.name !== 'supabase') {
      if (name === null) {
        out.skipped.push({ file, line, message: `${receiver.name}.${kind}(${nameArg}) has an unknown receiver` });
        continue;
      }
      out.notes.push({ file, line, message: `receiver "${receiver.name}" is not supabase; recorded anyway` });
    }
    if (kind === 'rpc') {
      const columns = norm(args[1] ? objectKeys(s, args[1]) : []);
      if (name === null) out.dynamic.push({ file, line, kind, expr: nameArg, action: 'rpc', columns });
      else out.rpc.push({ file, line, rpc: name, action: 'rpc', columns });
      continue;
    }
    const chain = readChain(s, close + 1);
    const methods = [...chain.methods];
    const variable = builderVariable(s, receiver.start);
    if (variable) methods.push(...continuations(s, variable, chain.end));
    const { action, columns, returning } = describe(s, methods, (at, message) =>
      out.notes.push({ file, line: lineOf(s, at), message }));
    if (returning) out.skipped.push({ file, line, message: `${action} chain ends in .select(); the shim sends action 'select'` });
    if (name === null) out.dynamic.push({ file, line, kind, expr: nameArg, action, columns });
    else out.calls.push({ file, line, table: name, action, columns });
  }
}

function walk(dir: string, acc: string[]): void {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    if (e.isDirectory()) {
      if (e.name !== '__tests__' && e.name !== 'node_modules') walk(join(dir, e.name), acc);
    } else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\./.test(e.name)) {
      acc.push(join(dir, e.name));
    }
  }
}

function cmp(a: string | number, b: string | number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedObject<T>(o: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
}

function extract(root: string): { output: Output; collected: Collected } {
  const files: string[] = [];
  walk(join(root, SRC_DIR), files);
  const collected: Collected = { calls: [], rpc: [], dynamic: [], notes: [], skipped: [] };
  for (const abs of files) {
    const file = relative(root, abs).split(sep).join('/');
    if (file === SHIM) continue;
    extractFile(file, readFileSync(abs, 'utf8'), collected);
  }
  const calls = collected.calls.map(unlined);
  const rpc = collected.rpc.map(unlined);
  const dynamic = collected.dynamic.map(unlined);
  calls.sort((a, b) => cmp(a.file, b.file) || cmp(a.table, b.table) || cmp(a.action, b.action) || cmp(a.columns.join(), b.columns.join()));
  rpc.sort((a, b) => cmp(a.file, b.file) || cmp(a.rpc, b.rpc) || cmp(a.columns.join(), b.columns.join()));
  dynamic.sort((a, b) => cmp(a.file, b.file) || cmp(a.kind, b.kind) || cmp(a.expr, b.expr) || cmp(a.action, b.action) || cmp(a.columns.join(), b.columns.join()));
  const byTable: Record<string, Record<string, number>> = {};
  const byAction: Record<string, number> = {};
  const rpcByName: Record<string, number> = {};
  for (const c of calls) {
    byTable[c.table] ??= {};
    byTable[c.table][c.action] = (byTable[c.table][c.action] ?? 0) + 1;
    byAction[c.action] = (byAction[c.action] ?? 0) + 1;
  }
  for (const r of rpc) rpcByName[r.rpc] = (rpcByName[r.rpc] ?? 0) + 1;
  const counts = {
    calls: calls.length,
    rpc: rpc.length,
    dynamic: dynamic.length,
    tables: Object.keys(byTable).length,
    callsWithDynamicColumns: calls.filter((c) => c.columns.includes(DYN)).length,
    byAction: sortedObject(byAction),
    byTable: sortedObject(Object.fromEntries(Object.entries(byTable).map(([k, v]) => [k, sortedObject(v)]))),
    rpcByName: sortedObject(rpcByName),
  };
  return { output: { calls, rpc, dynamic, counts }, collected };
}

function siteKeys(doc: Partial<Output>): Set<string> {
  const keys = new Set<string>();
  for (const c of doc.calls ?? []) keys.add(`${c.file} ${c.table}.${c.action} [${c.columns.join(', ')}]`);
  for (const r of doc.rpc ?? []) keys.add(`${r.file} rpc ${r.rpc} [${r.columns.join(', ')}]`);
  for (const d of doc.dynamic ?? []) keys.add(`${d.file} dynamic ${d.kind}(${d.expr}) ${d.action}`);
  return keys;
}

function printNotes(title: string, notes: Note[]): void {
  if (notes.length === 0) return;
  console.error(`${title} (${notes.length}):`);
  for (const n of notes) console.error(`  ${n.file}:${n.line} ${n.message}`);
}

function main(): number {
  const argv = process.argv.slice(2);
  const check = argv.includes('--check');
  const verbose = argv.includes('--verbose');
  const rootAt = argv.indexOf('--root');
  const root = rootAt >= 0 && argv[rootAt + 1] ? argv[rootAt + 1] : join(import.meta.dir, '..');
  const outPath = join(root, OUT);
  const { output, collected } = extract(root);
  const fresh = `${JSON.stringify(output, null, 2)}\n`;
  const summary = `${output.calls.length} calls, ${output.rpc.length} rpc, ${output.dynamic.length} dynamic`;
  printNotes('warnings', collected.notes);
  if (verbose) printNotes('skipped or noted sites', collected.skipped);

  if (!check) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, fresh);
    console.log(`wrote ${OUT}: ${summary}`);
    return 0;
  }
  if (!existsSync(outPath)) {
    console.error(`${OUT} is missing; run bun scripts/extract-client-calls.ts`);
    return 1;
  }
  const onDisk = readFileSync(outPath, 'utf8');
  if (onDisk === fresh) {
    console.log(`${OUT} is up to date: ${summary}`);
    return 0;
  }
  let stored: Partial<Output> = {};
  try { stored = JSON.parse(onDisk); } catch { console.error(`${OUT} is not valid JSON`); }
  const was = siteKeys(stored);
  const now = siteKeys(output);
  const added = [...now].filter((k) => !was.has(k));
  const removed = [...was].filter((k) => !now.has(k));
  console.error(`${OUT} is stale: ${added.length} added, ${removed.length} removed (now ${summary})`);
  for (const k of added.slice(0, 15)) console.error(`  + ${k}`);
  for (const k of removed.slice(0, 15)) console.error(`  - ${k}`);
  if (added.length === 0 && removed.length === 0) console.error('  call sites match; counts or formatting differ');
  console.error('Regenerate with: bun scripts/extract-client-calls.ts');
  return 1;
}

process.exit(main());
