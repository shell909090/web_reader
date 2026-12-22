import { pageDocument, fullPageHtml, fallbackHtml } from './html-content.ts';
import { contentMode, type ContentMode } from './content-mode.ts';
import type { HttpResponse } from './types.ts';
import { createRequire } from 'node:module';
const _require = createRequire(import.meta.url);

export class ExtractError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'ExtractError';
  }
}

// Module-level TurndownService instance (cheaper than per-call construction).
const _td = (() => {
  const TurndownService = _require('turndown') as typeof import('turndown');
  const instance = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
  });
  return instance;
})();

const TRAILING_NOISE_RE =
  /\n(?:#+\s*)?(?:Read (?:more|also|next)|Related(?: articles?| reading)?|更多阅读|相关阅读|推荐阅读|延伸阅读|推荐文章)[\s\S]*/i;
const MULTI_BLANK_RE = /\n{3,}/g;

/** Extract the main article body from raw HTML and return it as Markdown. */
export function extractMarkdown(
  html: string,
  url: string,
  selection?: ContentMode | boolean,
  debug: (message: string) => void = () => undefined,
): string {
  const original = pageDocument(html, url);
  const mode = contentMode(selection);
  if (mode === 'full') {
    const markdown = _td.turndown(fullPageHtml(original, url)).trim();
    if (!markdown) throw new ExtractError(`Empty page content at ${url}`);
    return markdown;
  }

  const { Readability } = _require('@mozilla/readability') as typeof import('@mozilla/readability');
  const article = new Readability(original.cloneNode(true) as Document).parse();
  if (mode === 'auto') {
    const replacement = fallbackHtml(original, article?.content, article?.textContent, debug);
    if (replacement) return extractMarkdown(replacement, url, 'full', debug);
  }

  return articleMarkdown(article?.content, url);
}

function articleMarkdown(content: string | null | undefined, url: string): string {
  if (!content) {
    throw new ExtractError(`Readability found no article content at ${url}`);
  }

  let md = _td.turndown(content);
  md = md.replace(TRAILING_NOISE_RE, '');
  md = md.replace(MULTI_BLANK_RE, '\n\n');
  md = md.trim();

  if (md.length < 200) {
    throw new ExtractError(`Extracted content too short (${md.length} chars) at ${url}`);
  }

  return md;
}

/** Reject unsuccessful HTTP responses before treating their content as an article. */
export function extractResponse(
  response: HttpResponse,
  selection?: ContentMode | boolean,
  debug?: (message: string) => void,
): string {
  if (response.status < 200 || response.status >= 300) {
    throw new ExtractError(
      `HTTP ${response.status} at ${response.finalUrl}; article content unavailable`,
    );
  }
  return extractMarkdown(response.html, response.finalUrl, selection, debug);
}
