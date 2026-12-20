/** Stops from your own pi sessions where the agent ended its run and you replied:
 *
 *   node eval/mine.ts [--only <text>] [--want <n>] [sessions dir]
 *
 * writes them to eval/data/stops.jsonl: every turn that ended with text, as every one of them goes to Drex. Nothing is
 * sent anywhere. Skipped: runs started from temp dirs (scripts and evals, not a person), sessions written in the last
 * hour (the one running this, say), and sessions do-not-ask-me already ran in, where the questions it sent back never
 * got a reply. `--only` keeps sessions whose project or file path contains the text; `--want` keeps that many stops,
 * picked by a hash of their id, the same on every run. */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { textOf } from '../src/judge.ts';

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const only = flag('--only');
const want = Number(flag('--want') ?? Infinity);
const root = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? join(homedir(), '.pi/agent/sessions');
const recent = Date.now() - 3600_000;
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && d.name.endsWith('.jsonl')).map((d) => join(d.parentPath, d.name));
let out: string[] = [];
const projects = new Map<string, number>();
for (const file of files) {
  let entries: any[];
  try {
    entries = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    continue;
  }
  const cwd: string = entries[0]?.cwd ?? '';
  if (/^\/(private|tmp|var)\//.test(cwd) || statSync(file).mtimeMs > recent) continue;
  if (only && !`${cwd} ${file}`.includes(only)) continue;
  if (entries.some((e) => e.customType === 'do-not-ask-me')) continue;
  const children = new Map<string, any[]>();
  for (const e of entries) if (e.parentId) children.set(e.parentId, [...(children.get(e.parentId) ?? []), e]);
  let msgIdx = -1;
  for (const e of entries) {
    if (e.type !== 'message') continue;
    msgIdx++;
    const m = e.message;
    if (m.role !== 'assistant' || m.stopReason !== 'stop') continue;
    const stop = textOf(m.content);
    if (!stop.trim()) continue;
    const reply = (children.get(e.id) ?? []).find((c) => c.type === 'message' && c.message.role === 'user');
    if (!reply) continue;
    out.push(JSON.stringify({ id: `${file}#${e.id}`, file, entryId: e.id, msgIdx, project: basename(cwd), stop, reply: textOf(reply.message.content) }));
  }
}
const hash = (line: string) => createHash('sha256').update(JSON.parse(line).id).digest('hex');
const found = out.length;
if (out.length > want) out = out.sort((a, b) => (hash(a) < hash(b) ? -1 : 1)).slice(0, want);
for (const line of out) projects.set(JSON.parse(line).project, (projects.get(JSON.parse(line).project) ?? 0) + 1);
mkdirSync(new URL('data/', import.meta.url), { recursive: true });
writeFileSync(new URL('data/stops.jsonl', import.meta.url), out.join('\n') + '\n');
console.log(`${found} stops, from ${files.length} session files; kept ${out.length}, by project:`);
for (const [p, k] of [...projects].sort((a, b) => b[1] - a[1])) console.log(`  ${String(k).padStart(5)}  ${p || '(no project)'}`);
