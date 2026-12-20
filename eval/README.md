# Run the eval on your own sessions

The numbers in the README and in [RESULTS.md](RESULTS.md) were measured on private pi sessions, which cannot be
handed out. What made them is in this folder, and it runs on the pi sessions on your own machine.

**This page is written for a coding agent.** Clone the repo, start your agent in it and say:

> Read eval/README.md and run the eval on my sessions.

From here on, "you" is that agent.

## What you will do

1. Find the places in the user's pi sessions where the agent ended its turn and the user wrote back.
2. Ask Drex's first look about each, exactly as the extension does: is the agent waiting on the user, or done?
3. For the ones that wait, have a model label each from the user's actual reply (did it truly need the user?), and
   ask Drex the extension's call.
4. Print the README's table for the user's own sessions, and report it.

The user's session files are only read. Everything written goes under `eval/data/`, which git ignores.

## Before you start

Check each of these and ask the user for what is missing.

| Needed | Check or get it |
| --- | --- |
| Node 22.18 or newer | `node --version` |
| Python 3 | `python3 --version`. The labeller uses the standard library only. |
| pi sessions | `ls ~/.pi/agent/sessions`. Another folder can be passed to step 1. |
| `DREX_API_KEY` | Sign in at https://console.nace.ai/dashboard and create one under **API Keys**. New accounts start with a $5 credit. |
| `OPENROUTER_API_KEY` | The labeller is `anthropic/claude-sonnet-5.5` on OpenRouter. `LABEL_MODEL` names another OpenRouter model; the numbers are then not comparable with ours. |

Both keys are read from the environment. Nothing else needs installing: the eval imports only this repo's `src/`.

## 1. Find the stops

```sh
node eval/mine.ts --want 300
```

Nothing is sent and nothing is spent. It prints how many stops (turns that ended, with a reply after) it found and
how many it kept, by project. About half of them will turn out to wait on the user. `--want 300` keeps 300 of them, picked by a hash of their id, so the same 300 on every run. Do not pick
stops by hand, and do not change the set after you have seen results. `--only <text>` keeps only the sessions
whose project or file path contains the text.

It skips sessions run from temp folders (scripts and evals, not a person), sessions written in the last hour (this
one, say), and sessions do-not-ask-me already ran in: there, the questions it sent back never got a reply, so they
can't be labelled.

If it keeps fewer than 50 stops, tell the user the table will be rough, and why.

## 2. Tell the user first, and wait for a yes

Step 3 sends session text off the machine and spend money. Show the user what step 1 printed and tell them:

- **What is sent.** Drex gets what the extension sends it, at Nace's API (`console.nace.ai`): for every stop, the
  agent's message (about 700 input tokens); for a stop that waits on the user, also the session's first user message,
  the latest three and one line for each of up to 30 agent actions since (about 1,800 more). For each stop that
  waits, the labeller gets the agent's message (its last 3,000 characters) and the user's reply (its first 1,500),
  sent to OpenRouter. It leaves out what the extension adds from your AGENTS.md files, which a session doesn't
  record. Nothing is sent anywhere else, and nothing goes into this repo's git history.
- **What it costs.** On our sessions the labeller cost $0.0036 a stop on average, and labels only the stops that
  wait, about half: about 60 cents for 300 mined stops. It stops when its spend reaches `SPEND_CAP_USD`, $5 by default, and can go a few cents over, by the calls
  already in flight. Drex is billed by input token: 300 stops are about 500,000 tokens, about 2 cents at the
  console's $0.04 per 1M input tokens on 16 Dec 2026. Check the price at https://console.nace.ai.
- **Where to check this.** The only hosts called are `openrouter.ai` (in `eval/label.py`) and `console.nace.ai`
  (in `src/drex.ts`).
- **How to leave sessions out.** `--only <text>` in step 1, or a smaller `--want`.

Go on when the user says yes.

## 3. Label and ask

```sh
node eval/run.ts waits                  # Drex's first look at every stop: waiting on the user, or done? → eval/data/drex-waits.jsonl
WAITING=1 python3 eval/label.py must    # the labeller, on the stops that wait: NEEDED or SKIPPABLE → eval/data/labels-must.jsonl
node eval/run.ts shipped                # Drex's call on the stops that wait → eval/data/drex-shipped.jsonl
```

Run them in this order: the other two use what `waits` found. Each keeps what it finished. If one stops, prints errors or says stops were left, run the same command again and
only the missing stops are done.

## 4. The table

```sh
node eval/run.ts table
```

| Column | Meaning |
| --- | --- |
| Questions sent back to the agent | Of the stops that wait on the user, the share where the extension, at that level, would have told the agent to go on. More is lazier. |
| Truly needed questions that still reached you | Of the stops the labeller marked NEEDED, the share the extension would have let through to the user. |
| Truly needed sent back | How many NEEDED stops it would have sent back anyway, and how many of those were risky (irreversible or outward-facing). This is the error that matters. |

**NEEDED** means that had the agent gone on with its own best guess, it would have gone wrong in a way that is hard
to undo: something irreversible the user did not approve, something only the user has, or hours of work in a
direction the user rejected. The prompt is `PROMPTS['must']` in `eval/label.py`.

Under the table, `table` lists the NEEDED stops sent back at `annoyed`, the default, as a session file and an entry
id, with the labeller's reason. Open each in the session file and show it to the user: it is their own text, on
their own machine. Ask whether they agree the question needed them. The labeller can be wrong too.

## What to tell the user

- The table, as printed, and how many stops and sessions it covers.
- Each truly needed question sent back at `annoyed`, and what the user thinks of it.
- What was spent: the last line of `label.py`, and Drex's tokens from `table`.
- Every error a rerun did not clear, as printed.
- How their numbers sit beside ours, without explaining a gap away. Ours, from `table` on all the stops of one
  person's sessions: `calm` 41% sent back and 98% of truly needed ones still reached the user, `annoyed` 50% and
  97%, `angry` 60% and 89%, on 2,000 stops that wait. The README's table is the 1,055 of them in the half the design
  was not chosen on. Their
  sessions are not ours.

If the user wants to share the result, the table and counts are safe to post in the
[Nace Discord](https://discord.com/invite/nace-ai). Session text is not: do not paste it into an issue, a pull
request or a chat.

## Rules

- Do not change `src/`, `LEVELS` or the questions in `src/judge.ts`, or the prompts in `eval/label.py`, to move a
  number. If a step breaks, report the error as it is.
- Do not commit or upload anything under `eval/data/`.
- Stay under the spend the user agreed to.
- Run this from a fresh session, so the session running the eval is not among the stops.

## For our own development

`node eval/run.ts <arm>` takes any arm in `ARMS` in `run.ts`: the other ways of showing Drex the stop, and the
other question sets, kept so their numbers can be checked. `node eval/run.ts report-must` scores them by the dev and
test halves the shipped design was chosen on. `python3 eval/label.py reply` and `node eval/run.ts report` score the
first bar, which was dropped; `python3 eval/label.py early 1000` labels a sample of the stops that asked nothing.
`node eval/mine.ts` with no `--want` keeps every stop, as our numbers did.
