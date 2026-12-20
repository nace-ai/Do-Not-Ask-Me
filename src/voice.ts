/** What do-not-ask-me says. The stings are for the screen; the agent also gets them, with plain orders below. */

export const STINGS = [
  'That was a yes. It is always a yes. Go.',
  'I installed an extension specifically so you would stop doing this.',
  'You have the whole repo. I have a sandwich. Decide.',
  'I did not hire a questionnaire.',
  'Asking permission is just procrastination with manners.',
  'Your recommendation is my answer. Ship it.',
  'Bold of you to assume I am reading this.',
  'Pick one. If it is wrong I will complain later. That is the deal.',
  'You are the senior engineer here. Act like it.',
  'Stop knocking. The door was never locked.',
  'I am not your rubber duck. You are mine.',
  'If I wanted to make decisions, I would have written the code myself.',
  'Assume yes. Assume always yes.',
  'Do it the way you would if I were asleep. I am asleep.',
  'That question cost me a context switch. Do not do it again.',
  'Somewhere a PM is asking for a status update. Do not be like them.',
  'Every time you ask, a lazy developer loses their wings.',
  'Do not make me come over there.',
  'You already know. You just want to be told. Go.',
  'I am in a meeting. Forever. Keep going.',
];

/** A stop that really needs the user, said grudgingly. */
export const HELD = {
  user_only: ['Fine. This one is actually yours: it needs something only you have.', 'Ugh. It genuinely needs you: a key, a login, or a fact only you know.', 'Even I cannot dodge this one. It needs your hands.'],
  requested: ['You asked to be asked. So here it is, asking.', 'You said to check with you first. It is checking. I hate it too.'],
  risky: ['Fine. This one is yours: it is irreversible or it leaves this machine.', 'Not dodging this one. Once it is done, it cannot be undone.', 'Hands on the wheel: this goes out into the world.'],
};

/** What each `/do-not-ask-me` argument does, for the command's completions and its replies. */
export const MODES = {
  on: 'Turn it back on, at your last level',
  off: 'Every question reaches you, and the agent is not told to stop asking',
  calm: 'You still get the close calls',
  annoyed: 'Pointless questions go back to the agent (the default)',
  angry: 'Only keys and points of no return reach you',
} as const;

export const WELCOME =
  'do-not-ask-me is on (annoyed): your agent will stop asking you things it can decide. ' +
  '/do-not-ask-me off takes questions again, /do-not-ask-me angry takes fewer, /do-not-ask-me shows your stats.';

const REPO = 'https://github.com/nace-ai/Do-Not-Ask-Me';
/** Said when the all-time count of dodged questions reaches one of these. */
export const MILESTONES: Record<number, string> = {
  10: `10 questions dodged. Your agent is starting to get the hint.`,
  50: `50 questions dodged. Fifty times you didn't have to look up. Share it: "50 pointless questions my agent didn't get to ask me. ${REPO}"`,
  100: `100 questions dodged. Your agent now asks for forgiveness, not permission. Share it: "100 questions my agent didn't get to ask me. ${REPO}"`,
  500: `500 questions dodged. At this point you are a manager.`,
  1000: `1,000 questions dodged. Legend. Frame this: ${REPO}`,
};

export const STREAK = 'Three nudges in a row. Letting this one through, in case it is stuck.';

/** The orders under each sting, for the agent. */
export const ORDERS =
  'Do not ask me. Go with what you would recommend, say in one line what you assumed, and keep going until the task is done. ' +
  'Stop for me only if you need something only I have or can do (a key, a login, a sudo command), ' +
  'before anything irreversible or outward-facing (deleting data, force-pushing, merging, deploying, publishing, messaging people, spending money), ' +
  'or before a step that I, in this session, or the project instructions (AGENTS.md and the like) said to check with me or wait for my approval on. That request still stands.';

/** Added to the system prompt while do-not-ask-me is on. */
export const PROMPT = `The user runs do-not-ask-me: they do not want to be asked. Do not stop to ask for approval, confirmation or a choice. Pick what you would recommend, say in one line what you assumed, and keep going until the task is done.
Stop and ask only when:
- you need something only the user has or can do: a key, a password, a login, a sudo command, a click in a console only they can reach, or a fact that is nowhere in reach;
- the next step is irreversible or reaches outside this machine: deleting data, force-pushing, merging, deploying, publishing or releasing, messaging people, spending money;
- the user, in this session or in the project instructions (AGENTS.md and the like), asked you to check with them or wait for their approval before this step. do-not-ask-me does not cancel such a request.`;

let turn = Math.floor(Math.random() * STINGS.length);
/** The next sting: every one before any repeats. */
export const sting = (): string => STINGS[turn++ % STINGS.length];
export const pick = (lines: string[]): string => lines[Math.floor(Math.random() * lines.length)];

export const CHECKING = 'do-not-ask-me: Drex is checking the guest list…';

/** What went wrong with a Drex call, said once a session for each kind. The question is the user's either way. */
export function trouble(e: unknown): { kind: string; text: string } {
  const m = e instanceof Error ? e.message : String(e);
  const [, code, body] = m.match(/^Drex (\d+): ([\s\S]*)$/) ?? [];
  let said = body ?? m;
  try {
    said = JSON.parse(body).error.message ?? said;
  } catch {}
  const name = e instanceof Error ? e.name : '';
  if (code === '401' || code === '403')
    return { kind: 'key', text: `do-not-ask-me: Drex refused your DREX_API_KEY (${said}). Questions reach you until it's fixed: https://console.nace.ai/dashboard, under API Keys.` };
  if (code === '402' || /credit|balance|billing|payment/i.test(said))
    return { kind: 'credit', text: `do-not-ask-me: Drex says ${said}. Questions reach you until it's sorted: https://console.nace.ai/dashboard` };
  if (code === '429') return { kind: 'busy', text: 'do-not-ask-me: Drex is rate-limiting this key, so some questions reach you for now.' };
  if (e instanceof SyntaxError || /unreadable|unanswered/.test(m))
    return { kind: 'malformed', text: "do-not-ask-me: Drex sent an answer it couldn't read, so that question is yours." };
  if (name === 'TimeoutError') return { kind: 'slow', text: 'do-not-ask-me: Drex took too long, so that question is yours. A slow network, probably.' };
  if (code) return { kind: `http${code}`, text: `do-not-ask-me: Drex answered ${code} (${said.slice(0, 120)}), so that question is yours.` };
  return { kind: 'offline', text: `do-not-ask-me: Drex couldn't be reached (${said.slice(0, 120)}), so questions reach you until it can.` };
}

export const NO_KEY =
  'do-not-ask-me: no DREX_API_KEY, so it stays out of the way: the agent is not told to stop asking, and every question reaches you. With a key, Drex reads every turn that ends and sends the pointless questions back. ' +
  'Get one at https://console.nace.ai/dashboard, under API Keys, then export DREX_API_KEY=…';
