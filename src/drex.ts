/** Drex over `/v1/systemone`: one state, a few typed questions, calibrated probabilities back. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Question =
  | { type: 'noul'; instructions: string }
  | { type: 'choice'; instructions: string; criteria: Record<string, string> };
export type Answer =
  | { type: 'noul'; noul: number }
  | { type: 'choice'; choice: string; probabilities: Record<string, number> };

const manifest = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'));
/** Who asks, as Drex's traffic page records it: the package name without its npm scope (Drex keeps what is before
 * the first slash), and its version. */
export const CLIENT = `${manifest.name.replace(/^@[^/]+\//, '')}/${manifest.version}`;

export interface DrexOptions {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  signal?: AbortSignal;
  /** The agent waits on this call, so it is given up quickly. */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export async function ask(state: object, questions: Record<string, Question>, o: DrexOptions): Promise<{ answers: Record<string, Answer>; inputTokens: number }> {
  const url = (o.baseUrl ?? 'https://console.nace.ai').replace(/\/+$/, '').replace(/\/v1(\/systemone)?$/, '') + '/v1/systemone';
  const timeout = AbortSignal.timeout(o.timeoutMs ?? 6_000); // Drex answered 1,584 eval stops in 4 s at most
  const r = await (o.fetch ?? fetch)(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${o.apiKey}`,
      'content-type': 'application/json',
      'x-nace-client': CLIENT,
      'user-agent': CLIENT,
      'x-nace-agent': 'pi',
    },
    // Drex refuses a state that holds a data URL, and sessions quote them in tool output.
    body: JSON.stringify({ model: o.model ?? 'drex-latest', state, questions }).replace(/data:(?=[a-z]+\/[\w.+-]*[;,])/gi, 'data :'),
    signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout,
  });
  const raw = await r.text();
  if (!r.ok) throw new Error(`Drex ${r.status}: ${raw.slice(0, 200)}`);
  const data = JSON.parse(raw);
  for (const k of Object.keys(questions)) if (!data.answers?.[k]) throw new Error(`Drex left "${k}" unanswered`);
  return { answers: data.answers, inputTokens: data.usage?.input_tokens ?? 0 };
}
