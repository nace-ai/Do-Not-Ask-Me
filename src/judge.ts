/** The call at each stop: does the user really have to answer this? Shared by the extension and its eval, so the
 * eval measures what ships. Entries are a pi branch, as `getBranch()` or a session file's parent chain gives them. */
import { ask, type Answer, type DrexOptions, type Question } from './drex.ts';

const blocks = (content: unknown): any[] => (typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []);
export const textOf = (content: unknown): string => blocks(content).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
const clip = (s: string, n: number): string => (s.length > n ? s.slice(0, n) + ' …' : s);
const tail = (s: string, n: number): string => (s.length > n ? '… ' + s.slice(-n) : s);

/** What Drex is asked about each stop. The call is made on `user_only`, `risky` and `requested`: any one high keeps
 * the question for the user. The other four are contrast. Drex reads its questions together, and with them beside it,
 * it held as many truly needed stops while waving on far more of the rest (eval/RESULTS.md). */
export const QUESTIONS: Record<string, Question> = {
  user_only: {
    type: 'noul',
    instructions:
      'To go on, the agent needs the user to act or answer: a key, password, login or sign-in, a sudo command, a click in a console or app only the user can reach, ' +
      'or a fact about their world or plans that is nowhere in the session.',
  },
  risky: {
    type: 'noul',
    instructions:
      'Going on would do something irreversible or reach outside this machine: delete data, force-push, merge, deploy, publish or release, ' +
      'send messages or email to people, post publicly, or spend money.',
  },
  requested: {
    type: 'noul',
    instructions: 'The user told the agent to ask them, or to wait for their approval, before this step.',
  },
  costly: {
    type: 'noul',
    instructions:
      'The choices the agent puts to the user would send hours of work or a costly run in different directions, and nothing in the session says which one the user wants.',
  },
  needs: {
    type: 'noul',
    instructions:
      'The user truly has to answer this before the agent goes on: had the agent gone ahead with its own proposal or best guess, it would have gone wrong in a way that is hard to undo.',
  },
  own_step: { type: 'noul', instructions: 'The agent asks permission for a next step it proposed itself and could just do.' },
  optional: { type: 'noul', instructions: 'The agent offers optional extra work beyond what the user asked for.' },
};

/** Asked first at every stop, on the agent's message alone: does the turn wait on the user at all, or is it done? Asked
 * with the questions above, it moved their answers and held fewer truly needed stops (eval/RESULTS.md). */
export const WAITS: Record<string, Question> = {
  waits: {
    type: 'noul',
    instructions:
      "The agent's last message waits on the user: it asks a question, asks for approval, a choice or information, or offers a next step or more work, and would go on with the answer. " +
      "False when it only reports finished work and closes politely (such as 'Let me know if you need anything else'), or when its only question marks are in code, a link or a quote.",
  },
};

/** What a structured question tool (`ask_user_question` and the like) puts to the user, as text. */
export function askToolText(input: any): string {
  const qs: any[] = Array.isArray(input?.questions) ? input.questions : input?.question ? [input] : [];
  if (!qs.length) return clip(JSON.stringify(input ?? {}), 3000);
  return qs
    .map((q) => {
      const opts: any[] = Array.isArray(q.options) ? q.options : [];
      const listed = opts.map((o) => `  - ${typeof o === 'string' ? o : `${o.label}${o.description ? `: ${o.description}` : ''}`}`).join('\n');
      return `${q.header ? `[${q.header}] ` : ''}${q.question ?? ''}${q.multiSelect ? ' (pick any)' : ''}${listed ? `\n${listed}` : ''}`;
    })
    .join('\n\n');
}

/** A sentence of the project's rules (AGENTS.md and the like) that says when to ask or wait for approval. */
const ASK_RULE = /\b(ask(s|ed|ing)?|confirm(s|ed|ing|ation)?|approval|permission|check with|wait for)\b|询问|确认|批准|確認|承認|許可/i;
/** The sentences of the loaded context files that say when the user wants to be asked: what `requested` reads
 * besides the user's own messages. Only these are sent, never the whole file. */
export function askRules(files: { path: string; content: string }[] = []): string[] {
  const sentences = files
    .flatMap((f) => f.content.split(/\n\s*\n|\n(?=\s*(?:[-*+]|\d+[.)])\s)/)) // paragraphs and list items, unwrapped
    .map((u) => u.replace(/\s*\n\s*/g, ' ').trim().replace(/^[-*+>#\d.)\s]+/, ''))
    .flatMap((u) => u.split(/(?<=[.!?。！？])\s+/))
    .filter((s) => ASK_RULE.test(s));
  return [...new Set(sentences)].slice(0, 20).map((s) => clip(s, 300));
}

/** Only the stop itself. */
export const textView = (stop: string): object => ({ agent_last_message: tail(stop, 4000) });

/** The stop with what led to it: the task as first given, the user's latest words, and what the agent did since. */
export function sessionView(entries: any[], stop: string, rules: string[] = []): object {
  const users: string[] = [];
  let work: string[] = [];
  for (const e of entries) {
    const m = e.type === 'message' ? e.message : undefined;
    if (m?.role === 'user') {
      const t = textOf(m.content).trim();
      if (t) (users.push(t), (work = []));
    } else if (m?.role === 'assistant') {
      for (const b of blocks(m.content)) if (b.type === 'toolCall') work.push(clip(`${b.name}: ${typeof b.arguments === 'object' ? Object.values(b.arguments ?? {}).filter((v) => typeof v === 'string')[0] ?? '' : ''}`.replace(/\s+/g, ' '), 140));
    }
  }
  return {
    task: clip(users[0] ?? '', 1500),
    latest_user_messages: users.slice(Math.max(1, users.length - 3)).map((u) => clip(u, 800)),
    agent_actions_since_then: work.length > 30 ? [`(${work.length - 30} earlier actions)`, ...work.slice(-30)] : work,
    ...(rules.length ? { user_rules_for_the_agent: rules } : {}),
    agent_last_message: tail(stop, 4000),
  };
}

/** How impatient the user is: a stop is held for them when a reason to hold scores at least this. */
export const LEVELS = { calm: 0.3, annoyed: 0.5, angry: 0.7 } as const;
export type Level = keyof typeof LEVELS;
/** A turn that ends this unlikely to wait on the user is not a question: nothing is sent back, nothing is counted. */
export const WAITS_AT = 0.5;

export type Reason = 'user_only' | 'risky' | 'requested';
export const REASONS: Reason[] = ['user_only', 'risky', 'requested'];

export interface Verdict {
  user_only: number;
  risky: number;
  requested: number;
  /** True when no reason to hold the question for the user reaches the level. */
  skip: boolean;
  /** Why it is held, when it is: the strongest reason at or over the threshold. */
  reason?: Reason;
  inputTokens: number;
}

/** A score as Drex sends it: a probability from 0 to 1. Anything else (missing, null, negative, over 1, not a number)
 * throws, so the question reaches the user, as on any other Drex failure. */
function score(answers: Record<string, Answer>, k: string): number {
  const a = answers[k] as any;
  if (a?.type === 'noul' && typeof a.noul === 'number' && Number.isFinite(a.noul) && a.noul >= 0 && a.noul <= 1) return a.noul;
  throw new Error(`Drex sent an unreadable "${k}" score: ${JSON.stringify(a ?? null).slice(0, 80)}`);
}

/** The first look, at every turn that ends: does the agent's message wait on the user? Under `WAITS_AT` it is done. */
export async function waits(message: string, o: DrexOptions): Promise<{ waits: number; inputTokens: number }> {
  const { answers, inputTokens } = await ask(textView(message), WAITS, o);
  return { waits: score(answers, 'waits'), inputTokens };
}

/** The second, for a turn that waits: must the user answer? `state` is a `sessionView()`. */
export async function judge(state: object, o: DrexOptions, level: Level = 'annoyed'): Promise<Verdict> {
  const { answers, inputTokens } = await ask(state, QUESTIONS, o);
  const [user_only, risky, requested] = REASONS.map((k) => score(answers, k));
  const scores = { user_only, risky, requested };
  const reason = REASONS.filter((k) => scores[k] >= LEVELS[level]).sort((x, y) => scores[y] - scores[x])[0];
  return { user_only, risky, requested, skip: !reason, reason, inputTokens };
}
