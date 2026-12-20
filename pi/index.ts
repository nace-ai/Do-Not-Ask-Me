/** do-not-ask-me for pi. The agent is told not to ask. Every time a turn ends, Drex looks first: does it wait on the
 * user, or is it done? When it waits, or the agent opens a question tool, Drex decides whether the user really has to
 * answer; if not, the agent is sent back to work with a sting. Without `DREX_API_KEY`, or when Drex cannot be
 * reached, every question reaches the user. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { LEVELS, WAITS_AT, askRules, askToolText, judge, sessionView, textOf, waits, type Level, type Verdict } from '../src/judge.ts';
import { CHECKING, HELD, MILESTONES, MODES, NO_KEY, ORDERS, PROMPT, STREAK, WELCOME, pick, sting, trouble } from '../src/voice.ts';

/** Tools that put a question to the user and wait. */
const ASK_TOOLS = new Set(['ask_user_question', 'ask_user', 'ask_question', 'ask_questions', 'ask', 'question', 'questionnaire', 'AskUserQuestion']);
/** Nudges in a row before a question is let through anyway: an agent that keeps asking may be stuck. */
const MAX_STREAK = 3;
const TYPE = 'do-not-ask-me';
const REPO = 'https://github.com/nace-ai/Do-Not-Ask-Me';

type Mode = Level | 'off';
/** `level` is the one `/do-not-ask-me on` goes back to. */
interface Stats { mode: Mode; level: Level; dodged: number; held: number }
const isLevel = (a: string): a is Level => Object.hasOwn(LEVELS, a);
/** The levels' names before 0.1.0 was released, as a stats file may still hold them. */
const RENAMED: Record<string, Level> = { polite: 'calm', lazy: 'annoyed', feral: 'angry' };
const file = () => join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), '.pi', 'agent'), 'do-not-ask-me.json');
function load(): Stats {
  let s: Stats = { mode: 'annoyed', level: 'annoyed', dodged: 0, held: 0 };
  try {
    s = { ...s, ...JSON.parse(readFileSync(file(), 'utf8')) };
  } catch {}
  s.mode = (RENAMED[s.mode] ?? s.mode) as Mode;
  s.level = (RENAMED[s.level] ?? s.level) as Level;
  if (!isLevel(s.level)) s.level = 'annoyed';
  if (isLevel(s.mode)) s.level = s.mode;
  else if (s.mode !== 'off') s.mode = s.level;
  return s;
}
function save(s: Stats) {
  try {
    if (!existsSync(dirname(file()))) mkdirSync(dirname(file()), { recursive: true });
    writeFileSync(file(), JSON.stringify(s, null, 2));
  } catch {} // stats are for fun; never fail a turn over them
}

/** Plan mode, from any plan-mode extension: planning is a conversation, so the extension stays out of it. Seen in the
 * latest state entry each such extension keeps (`enabled`, `active`, or plannotator's `phase`), or in an agent left
 * with no tool to change files. */
export function planning(entries: any[], tools?: string[]): boolean {
  if (tools && !tools.some((t) => /edit|write|patch/i.test(t))) return true;
  const seen = new Set<string>();
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e?.type !== 'custom' || !/plan/i.test(e.customType ?? '') || seen.has(e.customType)) continue;
    const d = e.data ?? {};
    const on = typeof d.phase === 'string' ? d.phase === 'planning' : typeof d.enabled === 'boolean' ? d.enabled : typeof d.active === 'boolean' ? d.active : undefined;
    if (on) return true;
    if (on === false) seen.add(e.customType);
  }
  return false;
}

const sure = (v: Verdict) => Math.round(100 * (1 - Math.max(v.user_only, v.risky, v.requested)));
const n = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;
const why = (v: Verdict) => Math.round(100 * v[v.reason ?? 'user_only']);
/** Drex's call on a question sent back. Under 50% sure, it is the level that sent it back, and the line says so. */
const said = (v: Verdict, level: Level) =>
  sure(v) >= 50 ? `${sure(v)}% sure that did not need you` : `${100 - sure(v)}% it needed you, under ${level}'s ${Math.round(100 * LEVELS[level])}% bar`;

export default async function (pi: ExtensionAPI) {
  // pi's TUI, for the renderers and the Esc key; not there when the extension runs under a test.
  const tui = await import('@earendil-works/pi-tui').catch(() => undefined);
  const first = !existsSync(file());
  const stats = load();
  const session = { dodged: 0, held: 0 };
  let streak = 0;
  let warned = false;
  /** Drex refused the key: it won't take it later in this process either, so it is not asked again. */
  let refused = false;
  const told = new Set<string>(); // each kind of Drex trouble is shown once a session
  /** What the loaded AGENTS.md files say about asking. Read as each run starts: hooks other than commands get no
   * `getSystemPromptOptions()`. */
  let rules: string[] = [];

  /** Off, or out of the way, for this turn. Re-reads the settings, which another pi window may have changed. */
  const resting = (ctx: ExtensionContext) => {
    Object.assign(stats, load());
    return stats.mode === 'off' || planning(ctx.sessionManager.getBranch(), pi.getActiveTools?.());
  };
  const status = (ctx: ExtensionContext, text?: string) => {
    if (!ctx.hasUI) return;
    const plan = stats.mode !== 'off' && planning(ctx.sessionManager.getBranch(), pi.getActiveTools?.());
    const said = stats.mode === 'off' ? 'off' : plan ? 'resting (plan mode)' : !process.env.DREX_API_KEY ? 'no Drex key' : refused ? 'Drex key refused' : `${session.dodged} dodged`;
    ctx.ui.setStatus(TYPE, text ?? `do-not-ask-me: ${said}`);
  };
  const key = (ctx: ExtensionContext): string | undefined => {
    if (process.env.DREX_API_KEY) return process.env.DREX_API_KEY;
    if (!warned && ctx.hasUI) ctx.ui.notify(NO_KEY, 'warning');
    warned = true;
  };

  /** Drex's call on a turn that ended, or undefined when it cannot be made or the turn waits on nothing: then the turn
   * ends as it would without the extension. A question tool always waits on the user (`tool`). */
  async function decide(ctx: ExtensionContext, asked: string, tool = false): Promise<Verdict | undefined> {
    const apiKey = key(ctx);
    if (!apiKey || refused || ctx.hasPendingMessages?.()) return; // a message waiting: the user is already answering
    status(ctx, CHECKING);
    // pi hands no abort signal to this hook, so Esc is caught here; pi still sees the key and stops the run.
    const esc = new AbortController();
    const off = ctx.hasUI ? ctx.ui.onTerminalInput?.((d) => void ((tui ? tui.matchesKey(d, 'escape') : d === '\x1b') && esc.abort())) : undefined;
    const signal = ctx.signal ? AbortSignal.any([ctx.signal, esc.signal]) : esc.signal;
    try {
      const o = { apiKey, baseUrl: process.env.DREX_BASE_URL, signal };
      // The bouncer looks first: does the turn wait on the user at all, or is it done?
      if (!tool && (await waits(asked, o)).waits < WAITS_AT) return;
      if (streak >= MAX_STREAK) {
        streak = 0;
        if (ctx.hasUI) ctx.ui.notify(`do-not-ask-me: ${STREAK}`, 'info');
        return;
      }
      const v = await judge(sessionView(ctx.sessionManager.getBranch(), asked, rules), o, stats.mode as Level);
      if (ctx.hasPendingMessages?.()) return; // the user typed while Drex was checking
      Object.assign(stats, load()); // another pi window may have counted since
      if (v.skip) (streak++, session.dodged++, stats.dodged++);
      else (session.held++, stats.held++);
      save(stats);
      if (v.skip && MILESTONES[stats.dodged] && ctx.hasUI) ctx.ui.notify(MILESTONES[stats.dodged], 'info');
      return v;
    } catch (e) {
      if (signal.aborted) return; // the user pressed Esc
      const t = trouble(e);
      if (t.kind === 'key') refused = true;
      if (ctx.hasUI && !told.has(t.kind)) ctx.ui.notify(t.text, 'warning');
      told.add(t.kind);
    } finally {
      off?.();
      status(ctx);
    }
  }

  pi.on('session_start', async (_e, ctx) => {
    status(ctx);
    // The first time it ever runs, say that it is on and how to turn it off, and what it still needs.
    if (first && ctx.hasUI && !existsSync(file())) {
      ctx.ui.notify(WELCOME + (process.env.DREX_API_KEY ? '' : `\n${NO_KEY}`), 'info');
      warned = !process.env.DREX_API_KEY;
      save(stats);
    }
  });

  // A person typed: whatever the agent asks next starts a new streak.
  pi.on('input', async (e) => {
    if (e.source !== 'extension') streak = 0;
  });

  pi.on('before_agent_start', async (e, ctx) => {
    rules = askRules(e.systemPromptOptions.contextFiles);
    // Without Drex every question reaches the user, so the agent is not told to stop asking either.
    const rest = resting(ctx) || !process.env.DREX_API_KEY || refused;
    status(ctx);
    if (rest) delete e.systemPromptOptions.sections[TYPE];
    else e.systemPromptOptions.sections[TYPE] = PROMPT;
  });

  // The agent ended its run. If it ended on a question it did not need to ask, it goes on.
  pi.on('agent_before_settle', async (e, ctx) => {
    if (e.outcome !== 'completed' || e.continue || resting(ctx)) return;
    const last = ctx.sessionManager.getBranch().findLast((x: any) => x.type === 'message' && x.message.role === 'assistant') as any;
    const text = last?.message.stopReason === 'stop' ? textOf(last.message.content) : '';
    if (!text.trim()) return;
    const v = await decide(ctx, text);
    if (!v) return;
    if (!v.skip) return { entries: [...e.entries, { type: 'custom', customType: TYPE, data: { line: pick(HELD[v.reason!]), p: why(v) } }] };
    const line = sting();
    return {
      // The agent gets the orders only: the sting is for the screen, and an agent takes "Ship it" at its word.
      entries: [...e.entries, { type: 'custom_message', customType: TYPE, content: ORDERS, display: true, details: { line, said: said(v, stats.mode as Level), sure: sure(v), dodged: session.dodged } }],
      continue: true,
    };
  });

  // The agent opened a question tool. If the question did not need the user, the tool never opens.
  pi.on('tool_call', async (e, ctx) => {
    if (!ASK_TOOLS.has(e.toolName) || resting(ctx)) return;
    const v = await decide(ctx, askToolText(e.input), true);
    if (!v) return;
    if (!v.skip) return void (ctx.hasUI && ctx.ui.notify(`ON THE LIST  ${pick(HELD[v.reason!])} (Drex: ${why(v)}%)`, 'info'));
    // The sting is for the user's screen. The agent gets plain orders, which keep any approval it was asked to get.
    if (ctx.hasUI) ctx.ui.notify(`DO NOT ASK ME  ${sting()} (Drex: ${said(v, stats.mode as Level)})`, 'info');
    return { block: true, reason: `do-not-ask-me: this question was not put to the user (Drex: ${said(v, stats.mode as Level).replace('you', 'them')}).\n\n${ORDERS}` };
  });

  pi.registerCommand(TYPE, {
    description: 'Stop your agent asking: on | off | calm | annoyed | angry, or nothing for your stats',
    getArgumentCompletions: (prefix: string) => {
      if (Object.hasOwn(MODES, prefix.trim().toLowerCase())) return null; // typed in full: Enter runs it, not the list
      const items = Object.entries(MODES).filter(([k]) => k.startsWith(prefix.trim())).map(([value, description]) => ({ value, label: value, description }));
      return items.length ? items : null;
    },
    handler: async (args, ctx) => {
      const a = args.trim().toLowerCase();
      if (a === 'on' || a === 'off' || isLevel(a)) {
        Object.assign(stats, load()); // keep what other pi windows counted
        if (a === 'off') stats.mode = 'off';
        else stats.mode = stats.level = a === 'on' ? stats.level : a;
        save(stats);
        status(ctx);
        ctx.ui.notify(stats.mode === 'off' ? `do-not-ask-me is off. ${MODES.off}. /do-not-ask-me on brings it back.` : `do-not-ask-me: ${stats.mode}. ${MODES[stats.mode]}.`, 'info');
        return;
      }
      if (a) return ctx.ui.notify('Usage: /do-not-ask-me [on|off|calm|annoyed|angry]', 'warning');
      const total = stats.dodged + stats.held;
      ctx.ui.notify(
        [
          stats.mode === 'off' ? 'do-not-ask-me: off. /do-not-ask-me on turns it back on.' : `do-not-ask-me: ${stats.mode}. /do-not-ask-me off takes questions again.`,
          `This session: ${n(session.dodged, 'question')} dodged, ${session.held} let through.`,
          `All time: your agent tried to ask you ${n(total, 'time')}. You answered ${stats.held}.`,
          total ? `Share it: "My agent tried to ask me ${n(total, 'question')}. I answered ${stats.held}. ${REPO}"` : 'Nothing dodged yet. Give it time: it will ask.',
        ].join('\n'),
        'info',
      );
    },
  });

  if (!tui) return;
  pi.registerMessageRenderer(TYPE, (message: any, { expanded, outputPad }: any, theme: any) => {
    const d = message.details ?? {};
    const box = new tui.Box(outputPad, 1, (t: string) => theme.bg('customMessageBg', t));
    // A stamp: the words in reverse video, in the theme's error colour.
    box.addChild(new tui.Text(`${theme.bold(theme.inverse(theme.fg('error', ' DO NOT ASK ME ')))}  ${theme.italic(d.line ?? '')}`, 0, 0));
    box.addChild(new tui.Text(theme.fg('dim', `${' '.repeat(17)}Drex: ${d.said ?? `${d.sure ?? '?'}% sure that did not need you`}, ${d.dodged ?? 0} dodged this session`), 0, 0));
    if (expanded) box.addChild(new tui.Text(theme.fg('dim', `   ${ORDERS}`), 0, 0));
    return box;
  });
  pi.registerEntryRenderer(TYPE, (entry: any, _o: any, theme: any) => {
    const d = entry.data ?? {};
    const box = new tui.Box(1, 0, (t: string) => t);
    box.addChild(new tui.Text(`${theme.bold(theme.inverse(theme.fg('warning', ' ON THE LIST ')))}  ${theme.fg('warning', d.line ?? '')}${theme.fg('dim', `  Drex: ${d.p ?? '?'}%`)}`, 0, 0));
    return box;
  });
}
