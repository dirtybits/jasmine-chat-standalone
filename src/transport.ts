import type { Message, Options, Row, Transport, Usage } from './types';

export class ChatError extends Error {}

// A stopped or interrupted exchange stays visible, but is never context for another request.
export function completedTurns(messages: Message[]): Row[] {
  const result: Row[] = [];
  for (let i = 1; i < messages.length; i++) {
    const question = messages[i-1], reply = messages[i];
    if (question.role !== 'user' || reply.role !== 'assistant' || reply.status !== 'complete') continue;
    result.push({role:'user', content:question.content}, {role:'assistant', content:reply.content});
  }
  return result;
}

function endpoint(base: string | undefined) {
  if (!base) throw new Error('Set baseUrl to an HTTPS API origin or its /v1 URL.');
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !/^\/(?:v1\/?)?$/.test(url.pathname)) {
    throw new Error('Expected an HTTPS origin or /v1 URL without credentials, query or fragment.');
  }
  return url.origin + '/v1/chat/completions';
}

function rejected(r: Response) {
  if (r.status === 401 || r.status === 403) return 'Chat access was denied. Check your session.';
  if (r.status === 429) {
    const delay = r.headers.get('Retry-After') || '';
    return /^\d{1,5}$/.test(delay) ? 'Busy. Try again in ' + delay + ' seconds.' : 'Busy. Try again shortly.';
  }
  if (r.status === 413) return 'The conversation is too long. Start a new chat.';
  if (r.status >= 500) return 'The chat service is temporarily unavailable.';
  return 'The request was declined. Check the model and conversation length.';
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

// Decode complete server-sent events, independent of network chunk and UTF-8 boundaries.
async function* events(stream: ReadableStream<Uint8Array>, signal: AbortSignal) {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '';
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      buffer += decoder.decode(value, {stream: !done});
      if (done) buffer += '\n\n';
      for (;;) {
        const split = /\r\n\r\n|\n\n|\r\r/.exec(buffer);
        if (!split) break;
        const event = buffer.slice(0,split.index);
        buffer = buffer.slice(split.index + split[0].length);
        const fields = event.split(/\r\n|\r|\n/);
        if (fields.some(field => /^event:\s*error\s*$/.test(field))) throw new ChatError('Stream interrupted.');
        const data = fields.filter(field => field.startsWith('data:'))
          .map(field => field.slice(5).trimStart()).join('\n').trim();
        if (data) yield data;
      }
      if (buffer.length > 1048576) throw new ChatError('Stream event is too large.');
      if (done) return;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

export function createTransport(options: Options, request: typeof fetch = fetch): Transport {
  if (!options.mode || options.mode === 'demo') return demo;
  if (options.mode !== 'api') throw new Error('Unsupported chat mode.');
  const url = endpoint(options.baseUrl);
  const model = options.model?.trim() || 'auto';
  return async (messages, signal, append) => {
    const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' });
    if (options.getAccessToken) {
      const token = await options.getAccessToken(signal);
      if (!token?.trim()) throw new ChatError('A chat session is required.');
      headers.set('Authorization', 'Bearer ' + token);
    }
    signal.throwIfAborted();
    const started = performance.now();
    const response = await request(url, {
      method: 'POST', headers, signal, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', cache: 'no-store',
      body: JSON.stringify({model, messages, stream: true, stream_options:{include_usage:true}}),
    });
    if (!response.ok || !response.body || !/^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) {
      await response.body?.cancel().catch(() => {});
      throw new ChatError(response.ok ? 'Expected a streamed chat response.' : rejected(response));
    }
    const usage: Usage = {};
    let visible = false, size = 0, reason: string | undefined;
    let nativeCount: number | undefined, nativeMs: number | undefined;
    for await (const event of events(response.body, signal)) {
      signal.throwIfAborted();
      if (event === '[DONE]') {
        if (!visible) throw new ChatError('The service returned no visible answer.');
        if (reason && !['stop','length'].includes(reason)) throw new ChatError('The reply ended early.');
        if (usage.output !== undefined && usage.output === nativeCount) usage.generationMs = nativeMs;
        return { usage, limited: reason === 'length' };
      }
      const frame = JSON.parse(event);
      if (frame?.error || !Array.isArray(frame?.choices)) throw new ChatError('The service interrupted the reply.');
      if (!frame.choices.length && frame.usage) {
        usage.output = count(frame.usage.completion_tokens);
        usage.prompt = count(frame.usage.prompt_tokens);
      }
      if (Number.isFinite(frame.timings?.predicted_ms) && frame.timings.predicted_ms > 0) {
        nativeCount = count(frame.timings.predicted_n);
        nativeMs = frame.timings.predicted_ms;
      }
      const choice = frame.choices[0];
      if (choice?.finish_reason) reason = choice.finish_reason;
      const text = choice?.delta?.content;
      if (typeof text !== 'string' || !text) continue;
      if ((size += text.length) > 262144) throw new ChatError('The reply exceeded the display limit.');
      if (!visible && text.trim()) {
        visible = true;
        usage.firstTextMs = performance.now() - started;
      }
      append(text);
    }
    throw new ChatError('Connection closed before the reply finished.');
  };
}

function wait(signal: AbortSignal, ms: number) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, {once:true});
  });
}

const demo: Transport = async (rows, signal, append) => {
  const text = rows.at(-1)?.content ?? '';
  const fence = String.fromCharCode(96).repeat(3);
  const sample = /code|function|python|javascript|prime|program/i.test(text)
    ? 'Here’s a small function that adds two numbers.\n\n' + fence +
      (/python/i.test(text) ? 'python\ndef add(a, b):\n    return a + b\n' : 'js\nfunction add(a, b) {\n  return a + b;\n}\n') +
      fence + '\n\nFor example, ' + String.fromCharCode(96) + 'add(2, 3)' + String.fromCharCode(96) + ' returns **5**.'
    : /email|write|draft|note/i.test(text)
      ? 'Here’s a short draft:\n\n**Subject: A quick design review**\n\nHi team,\n\nThe prototype is ready to try. Could you send one thing you liked and one thing that slowed you down by Friday?\n\nThanks!'
      : /plan|project|steps/i.test(text)
        ? '**Start with a testable idea.**\n\n1. Pick one task people need to finish.\n2. Build the smallest version that works.\n3. Watch someone try it without giving instructions.\n\nUse the first place they get stuck to decide what to change.'
        : 'This is a sample reply from the **offline demo**. Try asking for a JavaScript function to see a code block, or ask for a short email.\n\nYou can stop a reply while it streams, copy it, or try again.';
  for (const piece of sample.match(/[\s\S]{1,4}/g) ?? []) {
    await wait(signal, 52);
    append(piece);
  }
  return {usage: {}, limited: false};
};
