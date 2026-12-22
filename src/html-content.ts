import { createRequire } from 'node:module';
import { fallbackReason } from './content-mode.ts';

const _require = createRequire(import.meta.url);

/** Parse a page without forwarding resource and CSS errors to the CLI. */
export function pageDocument(html: string, url: string): Document {
  const { JSDOM, VirtualConsole } = _require('jsdom') as typeof import('jsdom');
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => undefined);
  return new JSDOM(html, { url, virtualConsole: vc }).window.document;
}

function resolveAttribute(node: Element, attr: string, url: string): void {
  const value = node.getAttribute(attr);
  if (!value) return;
  try {
    node.setAttribute(attr, new URL(value, url).href);
  } catch {
    // Preserve malformed URLs.
  }
}

/** Prepare a full page for Markdown conversion without Readability. */
export function fullPageHtml(document: Document, url: string): string {
  document.querySelectorAll('script, style, noscript, template').forEach((node) => node.remove());
  for (const node of document.querySelectorAll('[href], [src]')) {
    resolveAttribute(node, 'href', url);
    resolveAttribute(node, 'src', url);
  }
  return document.body.innerHTML;
}

/** Return replacement HTML only when automatic extraction loses content. */
export function fallbackHtml(
  original: Document,
  content: string | null | undefined,
  text: string | null | undefined,
  debug: (message: string) => void,
): string | undefined {
  const candidate = original.cloneNode(true) as Document;
  candidate
    .querySelectorAll('nav, footer, form, script, style, noscript, template, [role="navigation"]')
    .forEach((node) => node.remove());
  const region = candidate.querySelector('main, [role="main"], article');
  let reason: string | undefined;
  if (!content || (text?.trim().length ?? 0) < 200) {
    reason = 'article extraction failed or returned too little text';
  } else if (region) {
    const { JSDOM } = _require('jsdom') as typeof import('jsdom');
    reason = fallbackReason(region, new JSDOM(content).window.document.body);
  }
  if (!reason) {
    debug('content mode: article; content retention checks passed');
    return undefined;
  }
  debug(`content mode: ${region ? 'main region' : 'full page'}; ${reason}`);
  return (region ?? candidate.body).outerHTML;
}
