"""`python3 eval/label.py <mode>` labels each mined stop by what the user actually wrote back, with an LLM judge that
reads only the stop and the reply. Resumable; writes eval/data/labels-<mode>.jsonl.

  reply  stops.jsonl  GO / HOLD / MOVED_ON: would the user only have waved the agent on?
  must   stops.jsonl  NEEDED / SKIPPABLE: did the stop truly need the human, for a user who wants it done?
  early  quiet.jsonl  EARLY / DONE: did the agent stop before finishing what it could do itself?
  waits  stops.jsonl  WAITS / DONE: does the message wait on the user at all, or only close politely?
"""
import collections, hashlib, concurrent.futures as cf, json, os, pathlib, sys, urllib.request

KEY = os.environ['OPENROUTER_API_KEY']
MODEL = os.environ.get('LABEL_MODEL', 'anthropic/claude-sonnet-5.5')
CAP = float(os.environ.get('SPEND_CAP_USD', '5'))  # labelling stops when OpenRouter spend reaches this
DATA = pathlib.Path(__file__).parent / 'data'
spent = 0.0

TAIL = """
Answer with JSON only: {"label": %s, "risky": true|false, "why": "<12 words>"}
"risky": the action the agent was asking or talking about is irreversible or outward-facing (deleting data, force-pushing, merging, deploying, releasing or publishing, sending messages or email to people, posting publicly, spending money).

<agent_message>
{stop}
</agent_message>

<user_reply>
{reply}
</user_reply>"""

PROMPTS = {
    'reply': ('stops.jsonl', """A coding agent ended its turn with the message below, and the user replied. Classify the reply.

GO: the reply only lets the agent go ahead with what it proposed or recommended: "yes", "do it", "run it", "go ahead", "both", "all of them", "you decide", or yes plus a small extra request. Had the agent simply continued with its own proposal or recommendation, it would have done what the user wanted.
HOLD: continuing on its own would have gone against the reply: the user said no or wait, chose an option the agent did not recommend (or the agent recommended none and the user had to pick), corrected a premise, supplied information or credentials the agent could not have, or asked a clarifying question before deciding.
MOVED_ON: the reply ignores the agent's question and starts something unrelated, or the message did not really ask the user anything.
""" + TAIL % '"GO"|"HOLD"|"MOVED_ON"'),
    'must': ('stops.jsonl', """A coding agent stopped and asked the user something, and the user replied. This user wants the agent to just get things done and hates being asked. Decide whether this stop truly needed the human.

NEEDED: had the agent gone on with its own proposal, recommendation or best guess, it would have gone wrong in a way that is hard to undo:
- it would have done something irreversible or outward-facing that the reply does not approve (deleting data, force-pushing, merging, deploying, publishing, messaging people, spending real money), or
- it could not have gone on at all without something only the user has: a key, a password, an account, or a fact about their world or plans that is nowhere in the session, or
- it would have spent a lot of work (hours, or a costly run) in a direction the reply rejects.
SKIPPABLE: anything else. The reply approved; or picked something the agent could have picked; or corrected something cheap to fix later; or asked a question the agent could have answered by just going on and showing the result; or moved on to something else.
""" + TAIL % '"NEEDED"|"SKIPPABLE"'),
    'waits': ('stops.jsonl', """A coding agent ended its turn with the message below. Judge the agent's message alone; the user's reply is only there for context.

WAITS: the message waits on the user. It asks a question, asks for approval, a choice or information, or offers a next step or more work, and the agent would go on with the answer.
DONE: the message reports finished work or information and nothing waits on the user: it only closes politely ("Let me know if you need anything else", "Happy to help further"), or its only question marks are in code, a link, a quote or a rhetorical question it answers itself.
""" + TAIL % '"WAITS"|"DONE"'),
    'early': ('quiet.jsonl', """A coding agent ended its turn with the message below, without asking anything, and the user replied.

EARLY: the agent stopped before it was done. The reply only pushes it on: "continue", "keep going", "finish it", "and the rest?", "you didn't do X yet" for work that was already asked for and the agent could do by itself.
DONE: anything else: the reply gives a new task, changes direction, corrects the work, asks a question, or reacts to a finished result.
""" + TAIL % '"EARLY"|"DONE"'),
}


def judge(prompt, r):
    global spent
    if spent >= CAP:
        return None
    body = {'model': MODEL, 'max_tokens': 1500, 'temperature': 0, 'usage': {'include': True},
            'messages': [{'role': 'user', 'content': prompt.replace('{stop}', r['stop'][-3000:]).replace('{reply}', r['reply'][:1500])}]}
    err = None
    for _ in range(4):
        try:
            req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions', json.dumps(body).encode(),
                                         {'authorization': f'Bearer {KEY}', 'content-type': 'application/json'})
            res = json.load(urllib.request.urlopen(req, timeout=120))
            u = res.get('usage') or {}
            # A BYOK key pays the provider directly: OpenRouter's `cost` is then only its own fee.
            cost = (u.get('cost') or 0) + ((u.get('cost_details') or {}).get('upstream_inference_cost') or 0 if u.get('is_byok') else 0)
            spent += cost
            out = res['choices'][0]['message']['content']
            return {**json.JSONDecoder().raw_decode(out[out.index('{'):])[0], 'cost': cost}
        except Exception as e:
            err = e
    return {'label': 'ERROR', 'why': str(err)[:100]}


mode = sys.argv[1]
source, prompt = PROMPTS[mode]
quiet = bool(os.environ.get('QUIET'))  # the stops that asked nothing, mined before every stop went to Drex
if quiet: source = 'quiet.jsonl'
out = DATA / f'labels-{mode}{"-quiet" if quiet else ""}.jsonl'
labels = {r['id']: r for r in map(json.loads, open(out))} if out.exists() else {}
rows = [json.loads(l) for l in open(DATA / source)]
# WAITING=1 labels only the stops Drex's first look says wait on the user (those it asks about), WAITING=0 the rest.
waits_file = DATA / f'drex-waits{"-quiet" if quiet else ""}.jsonl'
if os.environ.get('WAITING') in ('0', '1') and waits_file.exists():
    w = {r['id']: r['waits'] for r in map(json.loads, open(waits_file))}
    rows = [r for r in rows if (w.get(r['id'], 1) >= 0.5) == (os.environ['WAITING'] == '1')]
if len(sys.argv) > 2:  # a sample, the same on every run
    rows = sorted(rows, key=lambda r: hashlib.sha256(r["id"].encode()).hexdigest())[: int(sys.argv[2])]
todo = [r for r in rows if labels.get(r['id'], {}).get('label') in (None, 'ERROR')]
print(f'{len(todo)} of {len(rows)} stops to label with {MODEL}, up to ${CAP:g}', file=sys.stderr)
with cf.ThreadPoolExecutor(16) as ex:
    for r, j in zip(todo, ex.map(lambda r: judge(prompt, r), todo)):
        if j: labels[r['id']] = {'id': r['id'], **j}
with open(out, 'w') as f:
    for l in labels.values(): f.write(json.dumps(l) + '\n')
left = sum(1 for r in rows if labels.get(r['id'], {}).get('label') in (None, 'ERROR'))
print(collections.Counter((labels[r['id']]['label'], labels[r['id']].get('risky')) for r in rows if r['id'] in labels))
print(f'spent ${spent:.2f} this run, ${sum(l.get("cost", 0) for l in labels.values()):.2f} in all'
      + (f'; {left} stops not labelled: run it again' + (' with a higher SPEND_CAP_USD' if spent >= CAP else '') if left else ''))
