import { Clock3, Gauge, Hash, TimerReset } from 'lucide-react';
import type { Message } from '../types';

function duration(ms: number) {
  return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s';
}

export function ResponseMetrics({ message }: { message: Message }) {
  if (!message.usage || message.status !== 'complete') return null;
  const { output, generationMs, firstTextMs } = message.usage;
  if (output === undefined && firstTextMs === undefined && generationMs === undefined) return null;
  return <section className="response-metrics" aria-label="Response statistics">
    <dl className="metrics-row">
      {output !== undefined && generationMs !== undefined && generationMs > 0 &&
        <div className="metric-pill"><dt className="sr-only">Generation speed</dt>
          <dd><Gauge size={13} />{(output * 1000 / generationMs).toFixed(1)} tokens/sec</dd></div>}
      {output !== undefined && <div className="metric-pill"><dt className="sr-only">Output</dt>
        <dd><Hash size={13} />{output.toLocaleString()} tokens</dd></div>}
      {firstTextMs !== undefined && <div className="metric-pill" title="From sending the request to the first visible text received in this browser">
        <dt className="sr-only">Browser latency</dt><dd><TimerReset size={13} />{duration(firstTextMs)} first text</dd></div>}
      {generationMs !== undefined && <div className="metric-pill"><dt className="sr-only">Generation</dt>
        <dd><Clock3 size={13} />{duration(generationMs)} gen</dd></div>}
    </dl>
  </section>;
}
