import type { ReactNode } from 'react';
import { parseMarkdownBlocks, type InlineToken } from '../utils/markdown';

function renderInlineTokens(tokens: InlineToken[]): ReactNode[] {
  return tokens.map((token, idx) => {
    switch (token.type) {
      case 'bold':
        return (
          <strong key={idx} className="font-semibold text-[#18181B]">
            {token.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={idx} className="italic">
            {token.text}
          </em>
        );
      case 'code':
        return (
          <code
            key={idx}
            className="font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#18181B]"
          >
            {token.text}
          </code>
        );
      case 'link':
        return (
          <a
            key={idx}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0D5C63] underline underline-offset-4 decoration-[#0D5C63]/40 hover:decoration-[#0D5C63] transition-colors"
          >
            {token.text}
          </a>
        );
      default:
        return <span key={idx}>{token.text}</span>;
    }
  });
}

interface MarkdownRendererProps {
  content: string;
  compact?: boolean;
}

export function MarkdownRenderer({ content, compact = false }: MarkdownRendererProps) {
  const blocks = parseMarkdownBlocks(content);

  if (blocks.length === 0) {
    return (
      <p className="text-sm text-[#71717A] italic">
        Nenhum conteúdo redigido ainda.
      </p>
    );
  }

  return (
    <div className={compact ? 'space-y-4 text-[15px] leading-relaxed' : 'space-y-6 text-[17px] leading-[1.78]'}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'h1':
            return (
              <h1
                key={index}
                className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] pt-2"
              >
                {renderInlineTokens(block.tokens)}
              </h1>
            );
          case 'h2':
            return (
              <h2
                key={index}
                className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B] pt-3"
              >
                {renderInlineTokens(block.tokens)}
              </h2>
            );
          case 'h3':
            return (
              <h3
                key={index}
                className="font-serif text-lg sm:text-xl font-semibold text-[#18181B] pt-2"
              >
                {renderInlineTokens(block.tokens)}
              </h3>
            );
          case 'p':
            return (
              <p key={index} className="text-[#27272A]">
                {renderInlineTokens(block.tokens)}
              </p>
            );
          case 'blockquote':
            return (
              <blockquote
                key={index}
                className="my-6 py-4 px-5 border-y border-[#E4E0D8] font-serif italic text-lg sm:text-xl text-[#27272A] bg-[#F5F2EB]/60"
              >
                {renderInlineTokens(block.tokens)}
              </blockquote>
            );
          case 'ul':
            return (
              <ul key={index} className="space-y-2 pl-5 list-disc marker:text-[#0D5C63] text-[#27272A]">
                {block.items.map((item, idx) => (
                  <li key={idx}>{renderInlineTokens(item)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={index} className="space-y-2 pl-5 list-decimal marker:text-[#0D5C63] marker:font-mono text-[#27272A]">
                {block.items.map((item, idx) => (
                  <li key={idx}>{renderInlineTokens(item)}</li>
                ))}
              </ol>
            );
          case 'code':
            return (
              <pre
                key={index}
                className="overflow-x-auto rounded-lg border border-[#E4E0D8] bg-[#18181B] text-[#F4F4F5] p-4 font-mono text-xs sm:text-sm leading-relaxed"
              >
                <code>{block.code}</code>
              </pre>
            );
          case 'hr':
            return <hr key={index} className="border-0 border-t border-[#E4E0D8] my-8" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
