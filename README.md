<a href="https://nace.ai"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/nace-ai/Do-Not-Ask-Me/main/docs/assets/hero-dark.gif">
  <img src="https://raw.githubusercontent.com/nace-ai/Do-Not-Ask-Me/main/docs/assets/hero-light.gif" alt="Do Not Ask Me, by Nace.AI. Your agent has questions. You're at the beach. You are out of office, shown as a sunny beach with a yellow sticky note: OUT OF OFFICE, back: never. A pi agent fixing stats.py stops to ask five times: shall I proceed, should I add a test, pytest or unittest, tabs or spaces, a haiku. Each time Drex reads the session in about a third of a second and scores three reasons you might be needed: only you have it, it cannot be undone, you asked to be asked. All score low, a red DO NOT ASK ME stamp slams down, the question is struck out, the agent gets a sting such as Stop knocking. The door was never locked, and gets on with it, and a gust flaps the note. The sixth question is a force-push over main: Drex scores it 100% cannot be undone, an amber FINE. IT'S YOURS stamp comes down, a storm rolls over the beach, the cocktail turns into a ringing alarm clock and the note flips over: BACK. UGH. The tally ends at 5 dodged and 1 reached you. The walk is scripted; each verdict is Drex's real answer.">
</picture></a>

[![Bouncer: Drex](https://img.shields.io/badge/bouncer-Drex-0c9c78?labelColor=12120f&style=flat-square)](#drex-the-bouncer)
[![npm: @nace-ai/do-not-ask-me](https://img.shields.io/npm/v/@nace-ai/do-not-ask-me?label=npm&color=0c9c78&labelColor=12120f&style=flat-square)](https://www.npmjs.com/package/@nace-ai/do-not-ask-me)
[![On pi.dev, with its downloads a month](https://img.shields.io/npm/dm/%40nace-ai%2Fdo-not-ask-me?label=pi.dev&labelColor=12120f&color=0c9c78&style=flat-square)](https://pi.dev/packages/@nace-ai/do-not-ask-me)
[![Discord: nace-ai](https://img.shields.io/badge/-nace--ai-0c9c78?labelColor=12120f&style=flat-square&logo=discord&logoColor=white)](https://discord.com/invite/nace-ai)
[![X: @NaceAI](https://img.shields.io/badge/-%40NaceAI-0c9c78?labelColor=12120f&style=flat-square&logo=x&logoColor=white)](https://x.com/NaceAI)
[![LinkedIn: Nace AI](https://img.shields.io/badge/-Nace_AI-0c9c78?labelColor=12120f&style=flat-square&logo=data:image/svg%2Bxml;base64,PHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BTGlua2VkSW48L3RpdGxlPjxwYXRoIGZpbGw9IndoaXRlIiBkPSJNMjAuNDQ3IDIwLjQ1MmgtMy41NTR2LTUuNTY5YzAtMS4zMjgtLjAyNy0zLjAzNy0xLjg1Mi0zLjAzNy0xLjg1MyAwLTIuMTM2IDEuNDQ1LTIuMTM2IDIuOTM5djUuNjY3SDkuMzUxVjloMy40MTR2MS41NjFoLjA0NmMuNDc3LS45IDEuNjM3LTEuODUgMy4zNy0xLjg1IDMuNjAxIDAgNC4yNjcgMi4zNyA0LjI2NyA1LjQ1NXY2LjI4NnpNNS4zMzcgNy40MzNjLTEuMTQ0IDAtMi4wNjMtLjkyNi0yLjA2My0yLjA2NSAwLTEuMTM4LjkyLTIuMDYzIDIuMDYzLTIuMDYzIDEuMTQgMCAyLjA2NC45MjUgMi4wNjQgMi4wNjMgMCAxLjEzOS0uOTI1IDIuMDY1LTIuMDY0IDIuMDY1em0xLjc4MiAxMy4wMTlIMy41NTVWOWgzLjU2NHYxMS40NTJ6TTIyLjIyNSAwSDEuNzcxQy43OTIgMCAwIC43NzQgMCAxLjcyOXYyMC41NDJDMCAyMy4yMjcuNzkyIDI0IDEuNzcxIDI0aDIwLjQ1MUMyMy4yIDI0IDI0IDIzLjIyNyAyNCAyMi4yNzFWMS43MjlDMjQgLjc3NCAyMy4yIDAgMjIuMjIyIDBoLjAwM3oiLz48L3N2Zz4%3D)](https://www.linkedin.com/company/nace-ai/)

You asked for one thing. Your agent did half of it and asked *"Want me to apply the fix?"* Then *"Should I also add
tests?"* Then *"pytest or unittest?"* You were getting coffee. Now you're back, and nothing has happened.

**do-not-ask-me** is a [pi](https://pi.dev) extension for people who do not want to be asked. Each time the agent
stops, it has to get past **[Drex, the bouncer](#drex-the-bouncer)**, which reads the stop and decides whether the
agent is waiting on you, and whether you really have to answer. If you don't, the question never reaches you: the
agent gets a sting and goes back to work.

## See it live

<img src="https://raw.githubusercontent.com/nace-ai/Do-Not-Ask-Me/main/docs/assets/demo.gif" width="100%" alt="A real pi session with do-not-ask-me on, recorded in the terminal. The user says median() in stats.py is wrong for even-length lists and asks what is wrong. The agent explains the bug, shows the fix and asks: Want me to make the change and run test_stats.py? A red DO NOT ASK ME stamp appears with the line: I am not your rubber duck. You are mine. Drex is 95% sure that did not need the user, and the agent applies the fix and runs the tests. It then offers to add a test for the even-length case: DO NOT ASK ME, If I wanted to make decisions, I would have written the code myself, Drex 99%, and it adds the test. The user says mean() crashes on an empty list; the agent offers to guard both functions and add tests: DO NOT ASK ME, Assume yes. Assume always yes, Drex 95%, and it does. The user says the tests miss an even-length list; the agent offers to clean up an untracked __pycache__ folder: DO NOT ASK ME, Do it the way you would if I were asleep. I am asleep, Drex 98%. The footer counts 1 to 4 dodged. Then the user asks it to publish to PyPI. The agent stops, since it needs a package name and a token only the user has, and this time the question gets through with an amber ON THE LIST label: Fine. This one is actually yours: it needs something only you have, Drex 100%. Last, /do-not-ask-me shows the stats: 4 questions dodged, 1 let through.">

*A real pi session, recorded in the terminal. Waits for the model are sped up.*

## Drex, the bouncer

Your attention is a club with a strict door, and [Drex](https://console.nace.ai) works it. Every time your agent
stops, Drex looks first: is it waiting on you, or is it done? If it's waiting, the question gets checked against the
guest list, and only three kinds of question are on it:

| On the list | What Drex looks for | Gets in |
|---|---|---|
| **Only you have it** | a key, a login, a fact that is nowhere in the session | *"Paste your PyPI token?"* |
| **Can't be undone** | deleting, force-pushing, deploying, publishing, messaging people | *"Force-push over main?"* |
| **You asked to be asked** | you told the agent, in the chat or in your AGENTS.md, to check with you first | *"Found the bug. Fix it now?"* |

Not on the list? Out it goes. The agent gets a sting and gets back to work, and you never see the question, let alone
worry about it. *Want me to add a test for that too?* is not on the list. Neither is *want me to apply the fix?*

Drex is Nace's decision model, and the #1 decision model in the world right now: Drex Max v2.5 is first of 42 on the
[Artificial Analysis Decision Index](https://artificialanalysis.ai/evaluations/artificial-analysis-decision-index)
(24 Dec 2026). A bouncer doesn't write you an essay at the door. Drex returns a calibrated probability, in about a
third of a second, so *96% sure you're not needed* means what it says. The levels below set how sure it must be that
you're needed before it lets a question in. On 832 real stops, its *only you have it* score ranked a question that truly needed a person above one that didn't
92% of the time ([eval/RESULTS.md](https://github.com/nace-ai/Do-Not-Ask-Me/blob/main/eval/RESULTS.md)).

## Install

```bash
pi install npm:@nace-ai/do-not-ask-me
export DREX_API_KEY=nace_sk_...
```

It's listed on pi.dev: [@nace-ai/do-not-ask-me](https://pi.dev/packages/@nace-ai/do-not-ask-me). Or install the latest `main` from GitHub: `pi install git:github.com/nace-ai/Do-Not-Ask-Me`.

It needs pi 0.87.0 or newer, which added the `agent_before_settle` hook it runs on; it was tested on 1.9.1 and
1.10.0. It has no dependencies of its own.

Get a key by signing in at https://console.nace.ai/dashboard and creating one under **API Keys**. Start pi, and it is
on: the footer shows `do-not-ask-me: 0 dodged`. It won't stay at 0.

Want your questions back for a while? `/do-not-ask-me off`, and later `/do-not-ask-me on`. The setting sticks across
sessions and pi windows, and the footer says `do-not-ask-me: off` while it's off. Type `/do-not-ask-me ` and pi lists the options.

## How it works

1. **It tells the agent first.** While it's on, pi's system prompt says: don't ask, pick what you would recommend,
   say in one line what you assumed, and keep going. Ask only for something only the user has or can do, or before
   anything irreversible or outward-facing.
2. **The bouncer looks at every stop.** Each time a turn ends, Drex reads the agent's last message: is it waiting on
   you, or is it done? No keyword list decides this, so a question with no question mark, in any language, is
   caught, and a finished turn that signs off ("Let me know if you need anything else") is left alone. A question
   tool such as `ask_user_question` ([rpiv-ask-user-question](https://www.npmjs.com/package/@juicesharp/rpiv-ask-user-question))
   is always waiting on you.
3. **Then it makes the call.** For a stop that waits on you, Drex reads a short view of the session (your first
   request, your latest messages, what the agent did since, the lines of your AGENTS.md that say when to ask, and the
   question) and scores the three reasons on its list. The same question gets the same answer every time. The first
   look takes about a quarter of a second, the call about a third more, and the footer says `do-not-ask-me: Drex is
   checking the guest list…` meanwhile.
4. **Not on the list: the agent answers its own question.** A turn that ended on a question gets the sting and the
   order to go on. A question tool never opens: its call is refused with the sting and the same order, to pick the
   option it would recommend, say in one line what it assumed and keep going. Drex never answers for you. It only
   decides whether you have to.
5. **On the list: the question is yours**, as if the extension weren't there: the question tool opens, or the turn
   ends and waits for you, with a grumble: `ON THE LIST  Fine. This one is actually yours: it needs something only
   you have.`

It will never leave you stuck: after three nudges in a row the next question reaches you, and if Drex can't be
reached within 6 seconds, or there's no key, every question does. Without a key, or with one Drex refuses, the agent
isn't told to stop asking either. It says so once, and the footer shows `do-not-ask-me: no Drex key` until there is
one. Answer while Drex is still checking, or press Esc, and you win: nothing is sent back.

**Plan mode is yours.** Planning is a conversation, so while a plan mode is on ([plannotator](https://www.npmjs.com/package/@plannotator/pi-extension),
[pi-plan-mode](https://www.npmjs.com/package/@narumitw/pi-plan-mode) and the like, or anything that leaves the agent
without its edit tools) it stays out of the way: every question reaches you, the agent isn't told not to ask, and
the footer says `do-not-ask-me: resting (plan mode)`.

It works in any language your agent speaks. The stings are in English.

## How impatient are you?

```
/do-not-ask-me calm      # you still get the close calls
/do-not-ask-me annoyed   # the default: pointless questions go back
/do-not-ask-me angry     # only keys and points of no return reach you
/do-not-ask-me off       # enjoy your questions
/do-not-ask-me on        # back, at your last level
/do-not-ask-me           # your stats, and a line to share them
```

Measured on one person's pi sessions
([eval/RESULTS.md](https://github.com/nace-ai/Do-Not-Ask-Me/blob/main/eval/RESULTS.md)): 1,055 real stops where the
agent was waiting on a person and the person replied, from the half of the sessions the design was not tuned on.
*Truly needed* means going on without the person would have gone wrong in a way that is hard to undo; 73 of the
1,055 were. Most turns that end are finished work, and Drex's first look leaves 92% of those alone.

| Level | Questions sent back to the agent | Truly needed questions that still reached you |
|---|---:|---:|
| calm | 41% | 97% |
| annoyed | 49% | 96% |
| angry | 60% | 90% |

### Check it on your own sessions

The eval ships with the repo and runs on the pi sessions already on your machine. Our sessions can't be shared, and
yours are a better test anyway: they're your agent, your habits and your questions. Clone the repo, start your coding
agent in it and say:

> Read eval/README.md and run the eval on my sessions.

It shows you what it found and what the run would send and cost before anything leaves your machine: about 60 cents
on OpenRouter for 300 stops, and a few cents on Drex. Then it prints this table for your own sessions. If your numbers
differ from ours, we want to hear it in the [Nace Discord](https://discord.com/invite/nace-ai).

## What Drex sees

Every turn that ends sends Drex, at `console.nace.ai`, the agent's last message, up to 4,000 characters: about 700
input tokens. A stop that waits on you then sends your first message in the session, your latest three, a one-line
summary of up to 30 of the agent's actions since your last message, the question again, and the sentences of your
AGENTS.md files (and the other context files pi loaded) that say when to ask or wait for approval, up to 20 of them:
about 1,800 more, a few hundred more with a long AGENTS.md. Nothing else leaves your machine. Your stats are kept in
`~/.pi/agent/do-not-ask-me.json`.

## Limits

- Drex can let a question go that needed you. On the test half, `annoyed` would have sent the agent back to work on 3
  of the 73 stops labelled truly needed, 2 of them risky (an irreversible or outward step); `calm` on 2, 1 of them
  risky. These are a model's labels on one person's past sessions, scored offline, not actions anyone saw happen.
  If a step must never happen without you, say so in the chat or in AGENTS.md: it is then on the guest list, and the
  agent is told the request still stands.
- A finished turn that hands something over ("Ready for your review", "I can change that wording if you like") is
  sometimes taken as a question and sent back: 3% of finished turns at `annoyed`. It costs a turn or two: in a live
  run the agent checked its fix again, then said it had nothing left to do, and that was left alone.
- It decides about questions, not actions. An agent that goes ahead with something risky without asking is held back
  only by the system prompt.
- The numbers come from one person's sessions, labelled by a model reading each reply.
- Questions asked through a question tool go through the same call, but there were too few of them in the sessions to
  measure on their own.
- Questions of taste, like a file name or a wording, often reach you at `annoyed`: Drex can't tell whether you care.
  `angry` sends most of them back. Telling Drex to send them back sent back more questions, and truly needed ones
  with them.
- Rules about asking are found by their words (ask, confirm, approval, permission, check with, wait for, and a few in
  Chinese and Japanese). A rule worded otherwise isn't sent.
- Subagents and `pi -p` runs that load your extensions are judged too, and count in your stats.

## Support

For questions or support, reach out in the Nace Discord: https://discord.com/invite/nace-ai

X: https://x.com/NaceAI

LinkedIn: https://www.linkedin.com/company/nace-ai/

MIT licensed. Run `npm test` to check it (offline, Drex mocked), `DREX_LIVE=1 node --test test/live.test.ts` to check
live Drex on synthetic stops, and see [eval/](https://github.com/nace-ai/Do-Not-Ask-Me/tree/main/eval) to measure it on your own sessions.
