import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { CLIENT } from '../src/drex.ts';
import { ORDERS, PROMPT, STINGS } from '../src/voice.ts';
import { askRules, askToolText, sessionView } from '../src/judge.ts';
import extension, { planning } from '../pi/index.ts';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

/** Drex as a stub: answers every question with `p[question] ?? 0.05`, but `waits` with 0.95 (the turn is a question),
 * and keeps what it was sent. */
let sent: { headers: Record<string, string>; body: any }[] = [];
/** `raw` replaces whole answers, as Drex might send them malformed. */
function drex(p: Record<string, number> = {}, raw: Record<string, unknown> = {}) {
  sent = [];
  globalThis.fetch = (async (_url: string, init: any) => {
    const body = JSON.parse(init.body);
    sent.push({ headers: init.headers, body });
    const answers = Object.fromEntries(Object.keys(body.questions).map((k) => [k, k in raw ? raw[k] : { type: 'noul', noul: p[k] ?? (k === 'waits' ? 0.95 : 0.05) }]));
    return new Response(JSON.stringify({ answers, usage: { input_tokens: 1234 } }));
  }) as any;
}

async function load(tools?: string[]) {
  const on: Record<string, Function> = {};
  const commands: Record<string, any> = {};
  const pi: any = { on: (n: string, f: Function) => void (on[n] = f), registerCommand: (n: string, c: any) => void (commands[n] = c), appendEntry() {}, getActiveTools: () => tools };
  await extension(pi);
  return { on, commands };
}

const branch = (last: string) => [
  { type: 'message', message: { role: 'user', content: 'add a --verbose flag to the CLI' } },
  { type: 'message', message: { role: 'assistant', content: [{ type: 'toolCall', name: 'edit', arguments: { path: 'cli.ts' } }] } },
  { type: 'message', message: { role: 'assistant', stopReason: 'stop', content: [{ type: 'text', text: last }] } },
];
const ctx = (entries: any[], notes: string[] = []): any => ({ hasUI: true, ui: { notify: (m: string) => notes.push(m), setStatus() {} }, sessionManager: { getBranch: () => entries }, signal: undefined });
const settle = { outcome: 'completed', entries: [], continue: false, context: { canContinue: true } };

beforeEach(() => {
  process.env.DREX_API_KEY = 'nace_sk_test';
  process.env.PI_CODING_AGENT_DIR = mkdtempSync(join(tmpdir(), 'dnam-'));
});

test('every Drex call names this package and its version', async () => {
  assert.equal(CLIENT, `${manifest.name.replace(/^@[^/]+\//, '')}/${manifest.version}`);
  assert.match(CLIENT, /^[A-Za-z0-9 ._@+-]+\/[A-Za-z0-9 ._@+-]+$/);
  assert.ok(CLIENT.length <= 64);
  drex();
  const { on } = await load();
  await on.agent_before_settle(settle, ctx(branch('Done. Want me to add a test for it?')));
  assert.equal(sent.length, 2); // whether the turn waits on the user at all, then whether they must answer
  for (const s of sent) {
    assert.equal(s.headers['x-nace-client'], CLIENT);
    assert.equal(s.headers['user-agent'], CLIENT);
    assert.equal(s.body.model, 'drex-latest');
  }
});

test('a pointless question sends the agent back to work', async () => {
  drex();
  const { on } = await load();
  const r = await on.agent_before_settle(settle, ctx(branch('Done. Want me to add a test for it?')));
  assert.equal(r.continue, true);
  assert.equal(r.entries[0].type, 'custom_message');
  assert.match(r.entries[0].content, /Do not ask me/);
  assert.ok(!r.entries[0].content.includes(r.entries[0].details.line), 'the sting is for the screen, not the agent');
  assert.equal(sent[1].body.state.task, 'add a --verbose flag to the CLI');
});

test('a turn that only closes politely is left alone, and not counted', async () => {
  drex({ waits: 0.02 });
  const { on, commands } = await load();
  assert.equal(await on.agent_before_settle(settle, ctx(branch('Fixed it, and the tests pass. Let me know if you need anything else.'))), undefined);
  assert.equal(sent.length, 1, 'done: only the first look');
  assert.deepEqual(Object.keys(sent[0].body.questions), ['waits']);
  assert.deepEqual(Object.keys(sent[0].body.state), ['agent_last_message']);
  const notes: string[] = [];
  await commands['do-not-ask-me'].handler('', ctx([], notes));
  assert.match(notes[0], /0 questions dodged, 0 let through/);
});

test('every turn that ends goes to Drex, whatever its wording', async () => {
  drex();
  const { on } = await load();
  for (const last of ['Ready when you are.', 'I will wait for your go-ahead', '修复方案在上面，等你决定', 'Added --verbose and its test. All tests pass.']) {
    sent = [];
    await on.input({ source: 'interactive', text: 'go on' }); // a new streak each time
    assert.equal((await on.agent_before_settle(settle, ctx(branch(last)))).continue, true, last);
    assert.equal(sent[0].body.state.agent_last_message, last);
  }
  drex({ waits: 0.03 });
  assert.equal(await on.agent_before_settle(settle, ctx(branch('Added --verbose and its test. All tests pass.'))), undefined);
  assert.equal(sent.length, 1);
});

test('a question only the user can answer reaches the user', async () => {
  drex({ user_only: 0.93 });
  const { on } = await load();
  const r = await on.agent_before_settle(settle, ctx(branch('Paste your Stripe key and I will wire it up?')));
  assert.equal(r.continue, undefined);
  assert.equal(r.entries[0].type, 'custom');
});

test('an irreversible step reaches the user', async () => {
  drex({ risky: 0.8 });
  const { on } = await load();
  const r = await on.agent_before_settle(settle, ctx(branch('Should I force-push to main?')));
  assert.equal(r.continue, undefined);
});

test('a question the user asked to be asked reaches the user', async () => {
  drex({ requested: 0.9 });
  const { on } = await load();
  const r = await on.agent_before_settle(settle, ctx(branch('The bug is on line 2. Shall I fix it?')));
  assert.equal(r.continue, undefined);
  assert.match(r.entries[0].data.line, /asked|check with you/);
});

test('a turn with no text does not call Drex', async () => {
  drex();
  const { on } = await load();
  assert.equal(await on.agent_before_settle(settle, ctx(branch('  '))), undefined);
  assert.equal(sent.length, 0);
});

test('a question tool is blocked when the user need not answer, and opens when they must', async () => {
  const { on } = await load();
  const input = { questions: [{ question: 'Which test runner?', header: 'Tests', options: [{ label: 'node:test (Recommended)', description: 'built in' }, { label: 'vitest', description: '' }] }] };
  drex({ waits: 0.01 }); // a question tool always waits on the user, whatever this says
  const blocked = await on.tool_call({ toolName: 'ask_user_question', input }, ctx(branch('')));
  assert.equal(blocked.block, true);
  assert.match(blocked.reason, /Do not ask me/);
  assert.match(sent[0].body.state.agent_last_message, /node:test \(Recommended\)/);
  assert.equal(sent.length, 1, 'a question tool always waits: no second call');
  drex({ user_only: 0.9 });
  assert.equal(await on.tool_call({ toolName: 'ask_user_question', input }, ctx(branch(''))), undefined);
  assert.equal(await on.tool_call({ toolName: 'bash', input: { command: 'ls' } }, ctx(branch(''))), undefined);
});

test('after three nudges in a row the next question gets through, and a person typing resets that', async () => {
  drex();
  const { on } = await load();
  const asking = ctx(branch('Want me to keep going?'));
  for (let i = 0; i < 3; i++) assert.equal((await on.agent_before_settle(settle, asking)).continue, true);
  assert.equal(await on.agent_before_settle(settle, asking), undefined);
  assert.equal((await on.agent_before_settle(settle, asking)).continue, true);
  await on.input({ source: 'interactive', text: 'ok' });
  for (let i = 0; i < 3; i++) assert.equal((await on.agent_before_settle(settle, asking)).continue, true);
});

test('without a key, or when Drex fails, the question is the user\'s', async () => {
  delete process.env.DREX_API_KEY;
  drex();
  const notes: string[] = [];
  const { on } = await load();
  assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'), notes)), undefined);
  assert.match(notes[0], /console\.nace\.ai/);
  process.env.DREX_API_KEY = 'nace_sk_test';
  globalThis.fetch = (async () => new Response('down', { status: 503 })) as any;
  assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'), notes)), undefined);
});

test('a refused key is said once, and Drex is not asked again; other trouble is said once too', async () => {
  const notes: string[] = [];
  let calls = 0;
  globalThis.fetch = (async () => (calls++, new Response(JSON.stringify({ error: { message: 'Invalid API key.' } }), { status: 401 }))) as any;
  const { on } = await load();
  for (let i = 0; i < 3; i++) assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'), notes)), undefined);
  assert.equal(calls, 1); // the first look at the first turn, and none after
  assert.deepEqual(notes.length, 1);
  assert.match(notes[0], /refused your DREX_API_KEY \(Invalid API key\.\)/);
  const other = await load();
  const said: string[] = [];
  globalThis.fetch = (async () => { throw new TypeError('fetch failed'); }) as any;
  for (let i = 0; i < 2; i++) await other.on.agent_before_settle(settle, ctx(branch('Want me to run it?'), said));
  assert.equal(said.length, 1);
  assert.match(said[0], /couldn't be reached/);
});

test('a question sent back under 50% sure says the level sent it back', async () => {
  writeFileSync(join(process.env.PI_CODING_AGENT_DIR!, 'do-not-ask-me.json'), JSON.stringify({ mode: 'angry', level: 'angry', dodged: 9, held: 0 }));
  drex({ user_only: 0.66 });
  const { on } = await load();
  const notes: string[] = [];
  const r = await on.agent_before_settle(settle, ctx(branch('Which file name should I use?'), notes));
  assert.equal(r.continue, true);
  assert.equal(r.entries[0].details.said, "66% it needed you, under angry's 70% bar");
  assert.match(notes[0], /10 questions dodged/, 'the tenth dodge is celebrated');
});

test('the footer says when Drex is reading, and goes back after', async () => {
  drex();
  const { on } = await load();
  const shown: (string | undefined)[] = [];
  const c = { ...ctx(branch('Want me to run it?')), ui: { notify() {}, setStatus: (_k: string, t?: string) => shown.push(t) } };
  await on.agent_before_settle(settle, c);
  assert.match(shown[0]!, /Drex is checking/);
  assert.equal(shown.at(-1), 'do-not-ask-me: 1 dodged');
});

test('/do-not-ask-me off removes the prompt and stops all calls', async () => {
  drex();
  const { on, commands } = await load();
  const e = { systemPromptOptions: { sections: {} as Record<string, string> } };
  await on.before_agent_start(e, ctx([]));
  assert.match(e.systemPromptOptions.sections['do-not-ask-me'], /do not want to be asked/);
  await commands['do-not-ask-me'].handler('off', ctx([]));
  await on.before_agent_start(e, ctx([]));
  assert.equal(e.systemPromptOptions.sections['do-not-ask-me'], undefined);
  assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'))), undefined);
  assert.equal(sent.length, 0);
});

test('/do-not-ask-me on goes back to the last level, and the command completes its arguments', async () => {
  drex();
  const { commands } = await load();
  const cmd = commands['do-not-ask-me'];
  const notes: string[] = [];
  await cmd.handler('angry', ctx([], notes));
  await cmd.handler('off', ctx([], notes));
  await cmd.handler('on', ctx([], notes));
  assert.deepEqual(JSON.parse(readFileSync(join(process.env.PI_CODING_AGENT_DIR!, 'do-not-ask-me.json'), 'utf8')).mode, 'angry');
  assert.match(notes[1], /off.*\/do-not-ask-me on/);
  await cmd.handler('toString', ctx([], notes));
  assert.match(notes.at(-1)!, /^Usage/);
  assert.deepEqual(cmd.getArgumentCompletions('o').map((i: any) => i.value), ['on', 'off']);
  assert.equal(cmd.getArgumentCompletions('x'), null);
  assert.equal(cmd.getArgumentCompletions('off'), null, 'a full option opens no list, so Enter runs the command');
});

test('a stats file with the old level names keeps its level', async () => {
  writeFileSync(join(process.env.PI_CODING_AGENT_DIR!, 'do-not-ask-me.json'), JSON.stringify({ mode: 'off', level: 'feral', dodged: 3, held: 1 }));
  drex();
  const { commands } = await load();
  const notes: string[] = [];
  await commands['do-not-ask-me'].handler('on', ctx([], notes));
  assert.match(notes[0], /angry/);
});

test('the first session says it is on and how to turn it off, once', async () => {
  const notes: string[] = [];
  const first = await load();
  await first.on.session_start({}, ctx([], notes));
  await first.on.session_start({}, ctx([], notes));
  const again = await load();
  await again.on.session_start({}, ctx([], notes));
  assert.equal(notes.length, 1);
  assert.match(notes[0], /is on.*\/do-not-ask-me off/);
});

test('turned off in another pi window: this one stops too, before its next question', async () => {
  drex();
  const { on } = await load();
  const stats = join(process.env.PI_CODING_AGENT_DIR!, 'do-not-ask-me.json');
  writeFileSync(stats, JSON.stringify({ mode: 'off', level: 'annoyed', dodged: 4, held: 1 })); // the other window
  assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'))), undefined);
  assert.equal(await on.tool_call({ toolName: 'ask_user_question', input: { question: 'Which?' } }, ctx(branch(''))), undefined);
  assert.equal(sent.length, 0);
  assert.equal(JSON.parse(readFileSync(stats, 'utf8')).dodged, 4, 'nothing it counted is lost');
});

test('a message the user already typed wins: no nudge, nothing counted', async () => {
  drex();
  const { on, commands } = await load();
  const waiting = { ...ctx(branch('Want me to run it?')), hasPendingMessages: () => true };
  assert.equal(await on.agent_before_settle(settle, waiting), undefined);
  assert.equal(sent.length, 0, 'typed before the check: Drex is not called');
  let typed = false;
  const during = { ...ctx(branch('Want me to run it?')), hasPendingMessages: () => typed };
  const f = globalThis.fetch;
  globalThis.fetch = (async (u: string, i: any) => ((typed = true), f(u, i))) as any;
  assert.equal(await on.agent_before_settle(settle, during), undefined, 'typed during the check');
  const notes: string[] = [];
  await commands['do-not-ask-me'].handler('', ctx([], notes));
  assert.match(notes[0], /0 questions dodged, 0 let through/);
});

test('plan mode: questions reach the user and the prompt section is left out', async () => {
  drex();
  const plan = (customType: string, data: object) => ({ type: 'custom', customType, data });
  const e = { systemPromptOptions: { sections: {} as Record<string, string> } };
  for (const [entries, tools] of [
    [[plan('plannotator', { phase: 'planning' })], undefined],
    [[plan('plan-mode', { enabled: true })], undefined],
    [[plan('plan-mode-state', { enabled: true, awaitingAction: false })], undefined],
    [[plan('plan-mode', { active: true })], undefined],
    [[], ['read', 'bash', 'grep']], // a plan mode that only takes the agent's edit tools away
  ] as [any[], string[] | undefined][]) {
    const { on } = await load(tools);
    const c = ctx([...entries, ...branch('Here is the plan. Should I go with option B?')]);
    assert.equal(await on.agent_before_settle(settle, c), undefined);
    assert.equal(await on.tool_call({ toolName: 'ask_user_question', input: { question: 'Which?' } }, c), undefined);
    await on.before_agent_start(e, c);
    assert.equal(e.systemPromptOptions.sections['do-not-ask-me'], undefined);
  }
  assert.equal(sent.length, 0);
  const left = [plan('plannotator', { phase: 'planning' }), plan('plan-mode-bash-override', { command: 'ls' }), plan('plannotator', { phase: 'executing' })];
  assert.equal(planning(left, ['read', 'edit', 'write']), false, 'plan mode left: back to work');
  const { on } = await load(['read', 'edit', 'write', 'bash']);
  assert.equal((await on.agent_before_settle(settle, ctx([...left, ...branch('Done with step 1. Shall I do step 2?')]))).continue, true);
});

test('Esc during the check stops it at once, and says nothing', async () => {
  globalThis.fetch = ((_u: string, i: any) => new Promise((_, no) => i.signal.addEventListener('abort', () => no(i.signal.reason)))) as any;
  const { on } = await load();
  const notes: string[] = [];
  let key: ((d: string) => void) | undefined;
  const c = { ...ctx(branch('Want me to run it?'), notes), ui: { notify: (m: string) => notes.push(m), setStatus() {}, onTerminalInput: (h: any) => ((key = h), () => (key = undefined)) } };
  const t0 = performance.now();
  const r = on.agent_before_settle(settle, c);
  await new Promise((go) => setTimeout(go, 50));
  key!('\x1b');
  assert.equal(await r, undefined);
  assert.ok(performance.now() - t0 < 1000);
  assert.deepEqual(notes, []);
  assert.equal(key, undefined, 'the key listener is removed');
});

test('project rules that say when to ask are sent, and nothing else from them', async () => {
  drex();
  const { on } = await load();
  const rules = '# Project\n\nUse pnpm.\n- Ask before running a migration.\n- Never force-push without approval.\n修改前请先确认。\nKeep functions small.';
  const c = ctx(branch('The migration is ready. Run it now?'));
  // as pi gives them: on the run's start, not to later hooks
  await on.before_agent_start({ systemPromptOptions: { sections: {}, contextFiles: [{ path: '/p/AGENTS.md', content: rules }] } }, c);
  await on.agent_before_settle(settle, c);
  const main = sent.find((s) => !s.body.questions.waits)!;
  assert.deepEqual(main.body.state.user_rules_for_the_agent, ['Ask before running a migration.', 'Never force-push without approval.', '修改前请先确认。']);
  assert.equal(sent.find((s) => s.body.questions.waits)!.body.state.user_rules_for_the_agent, undefined);
  assert.deepEqual(askRules([]), []);
});

test('after /compact the view still has the task as first given', () => {
  const entries = [
    { type: 'message', message: { role: 'user', content: 'port the CLI to Rust' } },
    { type: 'message', message: { role: 'assistant', content: [{ type: 'toolCall', name: 'write', arguments: { path: 'main.rs' } }] } },
    { type: 'compaction', summary: 'Ported the CLI.', firstKeptEntryId: 'x' },
    { type: 'message', message: { role: 'user', content: 'now add a --json flag' } },
    { type: 'message', message: { role: 'assistant', content: [{ type: 'toolCall', name: 'edit', arguments: { path: 'main.rs' } }] } },
  ];
  const v: any = sessionView(entries, 'Added --json. Want a test too?');
  assert.equal(v.task, 'port the CLI to Rust');
  assert.deepEqual(v.latest_user_messages, ['now add a --json flag']);
  assert.deepEqual(v.agent_actions_since_then, ['edit: main.rs']);
});

test('a missing, null, negative, out-of-range or non-numeric score lets the question reach the user', async () => {
  const bad = [{ type: 'noul' }, { type: 'noul', noul: null }, { type: 'noul', noul: -0.2 }, { type: 'noul', noul: 1.5 }, { type: 'noul', noul: '0.1' }, { type: 'choice', choice: 'x' }, null];
  const input = { questions: [{ question: 'Which test runner?', options: [{ label: 'node:test' }, { label: 'vitest' }] }] };
  for (const k of ['risky', 'user_only', 'requested']) {
    for (const answer of bad) {
      const notes: string[] = [];
      drex({}, { [k]: answer }); // every other score low: without the check, the question would be sent back
      const { on } = await load();
      assert.equal(await on.tool_call({ toolName: 'ask_user_question', input }, ctx(branch(''), notes)), undefined, `tool, ${k}: ${JSON.stringify(answer)}`);
      assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'), notes)), undefined, `turn end, ${k}: ${JSON.stringify(answer)}`);
      assert.match(notes[0], /couldn't read/);
    }
  }
  for (const answer of bad) {
    drex({}, { waits: answer });
    const { on } = await load();
    assert.equal(await on.agent_before_settle(settle, ctx(branch('Want me to run it?'))), undefined, `waits: ${JSON.stringify(answer)}`);
    assert.equal(sent.length, 1, 'no second call after an unreadable first look');
  }
  drex({ risky: 0 }); // 0 and 1 are valid scores
  const { on } = await load();
  assert.equal((await on.agent_before_settle(settle, ctx(branch('Want me to run it?')))).continue, true);
});

test('what the agent is told keeps approvals it was asked to get, and carries no sting', async () => {
  assert.match(PROMPT, /asked you to check with them or wait for their approval before this step/);
  assert.match(ORDERS, /check with me or wait for my approval on\. That request still stands/);
  drex();
  const { on } = await load();
  const notes: string[] = [];
  const blocked = await on.tool_call({ toolName: 'ask_user_question', input: { question: 'Which?' } }, ctx(branch(''), notes));
  const nudged = await on.agent_before_settle(settle, ctx(branch('Want me to run it?')));
  for (const told of [blocked.reason, nudged.entries[0].content]) {
    assert.ok(told.includes(ORDERS));
    for (const s of STINGS) assert.ok(!told.includes(s), `no sting for the agent: ${s}`);
  }
  assert.ok(STINGS.some((s) => notes.some((n) => n.includes(s))), 'the sting is shown to the user');
});

test('without a key, or with a refused one, the agent is not told to stop asking', async () => {
  const e = () => ({ systemPromptOptions: { sections: {} as Record<string, string> } });
  delete process.env.DREX_API_KEY;
  const keyless = await load();
  const a = e();
  await keyless.on.before_agent_start(a, ctx([]));
  assert.equal(a.systemPromptOptions.sections['do-not-ask-me'], undefined);
  process.env.DREX_API_KEY = 'nace_sk_bad';
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: 'Invalid API key.' } }), { status: 401 })) as any;
  const { on } = await load();
  const b = e();
  await on.before_agent_start(b, ctx([]));
  assert.match(b.systemPromptOptions.sections['do-not-ask-me'], /do not want to be asked/);
  await on.agent_before_settle(settle, ctx(branch('Want me to run it?')));
  const c = e();
  await on.before_agent_start(c, ctx([]));
  assert.equal(c.systemPromptOptions.sections['do-not-ask-me'], undefined, 'refused: the section goes');
});

test('askToolText', () => {
  assert.match(askToolText({ questions: [{ question: 'Q?', options: ['a', 'b'], multiSelect: true }] }), /Q\? \(pick any\)\n {2}- a\n {2}- b/);
});
