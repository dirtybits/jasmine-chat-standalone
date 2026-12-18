import { memo, type ReactNode } from 'react';
import { common, createLowlight } from 'lowlight';
import type { RootContent } from 'hast';

const syntax = createLowlight(common);
syntax.registerAlias({ bash: ['zsh'], cpp: ['c++'], csharp: ['c#'] });

// Treat the model's source as text even when it contains HTML or an unfinished tag.
function renderToken(node: RootContent, index: number): ReactNode {
  if (node.type === 'text') return node.value;
  if (node.type !== 'element' || node.tagName !== 'span') return null;
  const classes = node.properties.className;
  return <span key={index} className={Array.isArray(classes) ? classes.join(' ') : undefined}>
    {node.children.map(renderToken)}
  </span>;
}

export default memo(function HighlightedCode({ language, code }: { language: string; code: string }) {
  const name = language.toLowerCase();
  if (!syntax.registered(name) || code.length > 64_000) return code;
  try {
    return syntax.highlight(name, code).children.map(renderToken);
  } catch {
    // An incomplete block must never interrupt a live reply.
    return code;
  }
});
