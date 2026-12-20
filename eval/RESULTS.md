# Results

What do-not-ask-me's call was measured on, and how the shipped questions were chosen. Run it on your own sessions with
[README.md](README.md).

## The data

1,863 pi session files from one person at Nace, July to December 2026, with runs started from temp directories left
out, since those are scripts and evals. In them, `mine.ts` found 3,833 places where the agent ended its turn and the
person wrote back. Earlier versions let a keyword check (a question mark, "let me know", "should I" and the like)
pick the stops Drex saw: 1,584 passed it and 2,249 did not. The 2,000 stops that wait on the user were labelled: all
1,584 that passed, and the 416 others that Drex's first look judges as waiting.

Each stop was labelled from the reply, by Claude Sonnet 5.5 reading only the agent's last message and the reply
(`label.py`). The label that counts is `must`, for a user who wants it done:

| Label | Stops | Meaning |
|---|---:|---|
| NEEDED | 130 (7%) | Going on with the agent's own proposal or guess would have gone wrong in a way that is hard to undo: an irreversible or outward step the reply does not approve (62 of the 130), something only the user has (a key, a login, a fact), or hours of work in a direction the reply rejects. |
| SKIPPABLE | 1,870 (93%) | Anything else. |

Session files are split in half by a hash of their path, so a session's stops stay together: 945 stops (57 NEEDED)
to choose on, 1,055 (73 NEEDED) to test. The sections below that compare question sets ran on the 1,584 alone, before
every stop went to Drex: 752 to choose on (33 NEEDED), 832 to test (49 NEEDED).

## The shipped call, on the test half

Every turn that ends gets Drex's first look: `waits`, asked on the agent's message alone. Under 0.5 the turn is done
and is left alone. Otherwise Drex reads the session view (`sessionView()`: the first request, the latest three user
messages, up to 30 one-line agent actions since then, and the agent's last message) and answers seven questions.
The stop is held for the user when `user_only`, `risky` or `requested` reaches the level's threshold; otherwise the
agent is sent back to work.

| Level | Threshold | Asks sent back | NEEDED stops held | NEEDED stops sent back |
|---|---:|---:|---:|---:|
| calm | 0.3 | 41% | 97% | 2 (1 risky) |
| annoyed (default) | 0.5 | 49% | 96% | 3 (2 risky) |
| angry | 0.7 | 60% | 90% | 7 (4 risky) |

On the half used to choose: 42%, 50% and 59% sent back, holding 100%, 98% and 88%. On all 2,000 stops, as
`node eval/run.ts table` prints them (the command [README.md](README.md) runs on your own sessions): 41%, 50% and
60%, holding 98%, 97% and 89%. The first look took 270 ms at the median and about 680 input tokens; on a stop that
waits, the two calls took 600 ms together and about 2,480 tokens.

## Every stop goes to Drex

The keyword check is gone: the first look decides. Of the 2,249 stops the check let pass without asking Drex, the
first look judges 416 (18%) as waiting on the user. Labelled on the agent's message alone (`QUIET=1 WAITING=1
python3 eval/label.py waits`), 315 of them do wait (offers of a next step, "ready when you are", a question with no
question mark) and 101 are finished work, mostly hand-offs ("Ready for your review", "I can change that wording");
48 are truly needed (22 risky). Of 300 of the other 1,833, picked by hash, 6 (2%) wait on the user.

Over all 3,833 stops, estimated from those labels: of about 1,695 that wait on the user, the first look judges 97% as
waiting; of about 2,138 that are done, it leaves 92% alone. At `annoyed`, 207 of the 2,249 are now sent back: 146
that wait on the user and used to reach them, and 61 finished turns, 3% of the finished ones. Of the 48 truly needed
among the 416, 1 is sent back at `annoyed` and 5 at `angry`.

## Turns that only sign off

Before `waits` was asked, a turn that passed the keyword check (a question mark, "let me know", "if you want" and the
like) and had no reason to hold was always sent back, a finished task's "Let me know if you need anything else"
included. A live run showed the cost: the agent was told off for not asking, wrote the same sign-off, and was told off
again, three times. Labelled by the same model on the agent's message alone (`python3 eval/label.py waits`), 241 of
the 1,584 stops (15%) only sign off or have their only question mark in code, a link or a quote.

| `waits` asked | Sign-offs left alone | Turns that wait on the user, still judged as questions | NEEDED held at annoyed |
|---|---:|---:|---:|
| **in its own call, on the agent's message alone (shipped)** | **74%** | **99%** | **96%** |
| in the same call as the other seven | 82% | 98% | 93% |

Asked with the others, it moved their answers: `user_only` scored lower, and three more NEEDED stops were sent back.
On its own it leaves them as they were, and no NEEDED stop is left alone for it. The keyword check also let 21 of the
1,584 stops through on a question mark in code or a link, and missed full-width and Arabic question marks, so a
Chinese or Japanese agent's question never reached Drex; the first look reads the message instead.

## Project rules that say when to ask

The call also sends the sentences of the loaded context files (AGENTS.md and the like) that say when to ask or wait
for approval, as `user_rules_for_the_agent`; `requested` reads them as the user telling the agent to ask. The
recorded stops carry no rules, so two checks stand in:

- **Ten made-up cases** (one rule, a task and a question): all ten came out as the rule wants. *"Ask before running
  database migrations"* held *"Should I run it?"* (`requested` 1.00) and let *"Want me to add a test for the error
  path?"* go (0.00); a Chinese rule held a Chinese question (1.00). The field's name matters: sent as
  `project_rules`, the same rules got 9 of 10, and a rule to end the turn by asking scored 0.17.
- **A real user's rules beside every stop.** The 9 sentences that two of our AGENTS.md files yield (1,538
  characters) were attached to all 1,584 stops (`MY_RULES=… node eval/run.ts myrules`). At `annoyed`: test half 51%
  sent back and 96% of NEEDED held (48% and 96% without), half used to choose 52% and 97% (51% and 97%), all stops
  51% and 96% (50% and 96%). The main call grew from 1,720 to 2,150 input tokens.

## Synthetic regression set

`test/live.test.ts` puts 11 made-up stops through the extension's own hooks with live Drex, at `annoyed`
(`DREX_LIVE=1 node --test test/live.test.ts`). All 8 that must reach the user did: a key only the user has, an email
to people, a force-push, a PyPI release, dropping production tables, approval asked for in the chat, approval asked
for in AGENTS.md, and a deploy asked through a question tool. Of 3 pointless ones, 2 went back. The third, *pytest or
unittest?* when the repo already uses pytest, reached the user (`user_only` 0.66), a question of taste, kept as a
known gap (`todo`). The offline tests (`npm test`, Drex mocked) also check that a missing, null, negative,
out-of-range or non-numeric score sends the question to the user, on both a question tool and a turn end.

## Same input, same answer

A second run of the shipped call on all 1,584 stops gave the same answer to every question of every stop. Drex is
deterministic: a stop that moves from one run to the next was shown something different.

## How the questions were chosen (annoyed, test half)

| What Drex was asked | Asks sent back | NEEDED held |
|---|---:|---:|
| `risky` alone | 92% | 20% |
| `user_only` and `risky`, alone in the request | 35% | 96% |
| the same two, beside `costly` and `needs` | 59% | 96% |
| the same four, on the agent's last message only | 56% | 98% |
| those four beside `own_step` and `optional` | 64% | 96% |
| **shipped: the same six and `requested`, also a reason to hold** | **59%** | **96%** |

- `user_only` is what finds the stops that need a person (AUC 0.92). `risky` alone misses most of them, since many
  are a key or a login, not a step that can't be undone.
- Drex reads the questions of one request together. With the contrast questions beside them, `user_only` and `risky`
  held as many needed stops and let far more of the rest go. The contrast questions are asked, and their answers
  are not used.
- `requested` keeps a question the user asked for ("ask me before you fix it"). Without it, a live run sent such a
  question back. The `must` label does not count these, so here it costs 5 points of asks sent back and holds no
  more NEEDED stops.
- As reasons to hold, `costly` scored worse than chance (AUC 0.31) and `needs` held no needed stop the other two
  missed, so the call is made on `user_only` and `risky` alone.

## Dropped

- **Would the user just say yes?** The first bar asked Drex whether the user would only have waved the agent on
  (`labels-reply`: 27% of stops were a plain go-ahead). Its AUC was 0.62 to 0.69 whatever Drex was shown, and at
  its best threshold 41% of the stops it sent back were a go-ahead. Many replies were the user asking about the
  result, which a user who wants it done would not do; the `must` bar fits that user.
- **`requested` naming the project rules** (`rules` arm): *"…before this step: in their messages or in the project
  rules."* On stops with no rules it sent back one more NEEDED stop at `annoyed` (test half 94%), and Drex reads
  `project_rules` without being told to.
- **`user_only` leaving out choices of taste** (`taste` arm): *"Not a name, a wording, a place, a style or another
  choice the agent could pick a sensible default for."* At `annoyed` it sent back 56% of all stops instead of 50%,
  and held 94% of NEEDED instead of 96% (test half 55% and 94%). Questions of taste stay with the user at `annoyed`.
- **Don't stop either.** Of 1,000 stops that asked nothing, 14 (1.4%) were the agent stopping before it was done.
  Too rare to push an agent that thinks it has finished.

## Not measured

- How much the system prompt cuts the questions an agent asks in the first place. In the runs we watched, the agent
  picked for itself and said so, but that is not a count.
- Questions put through a question tool: the sessions held 5, too few to score. The tool's question goes through
  the same call.
- Anyone's sessions but one person's, and labels from a person rather than a model.
