// Transforma o README.md numa página só, com as fotos dentro, para acompanhar o programa: abre em qualquer navegador, sem internet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

const STYLE = `
:root { color-scheme: light dark; --text: #1d2733; --back: #fff; --soft: #f1f4f8; --line: #d5dce5; --link: #c2402f; }
@media (prefers-color-scheme: dark) { :root { --text: #e6ebf1; --back: #151b23; --soft: #202935; --line: #364250; --link: #ff8d79; } }
body { max-width: 52rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; background: var(--back); color: var(--text); font: 1.05rem/1.6 "Segoe UI", system-ui, sans-serif; }
h1, h2, h3 { line-height: 1.25; } h2 { margin-top: 2.6rem; padding-bottom: 0.3rem; border-bottom: 1px solid var(--line); }
a { color: var(--link); } img { max-width: 100%; border-radius: 0.6rem; }
blockquote { margin: 1.2rem 0; padding: 0.2rem 1.1rem; border-left: 0.3rem solid var(--link); background: var(--soft); }
table { display: block; overflow-x: auto; border-collapse: collapse; } th, td { padding: 0.45rem 0.8rem; border: 1px solid var(--line); text-align: left; } th { background: var(--soft); }
code { padding: 0.1em 0.35em; border-radius: 0.3em; background: var(--soft); font-size: 0.92em; } summary { cursor: pointer; } details { margin: 1rem 0; }`;

/** O endereço que o GitHub dá a cada título: os links do README apontam para ele. */
const anchor = text => text.toLowerCase().replace(/[^\p{L}\p{N}\- ]/gu, '').replaceAll(' ', '-');

export function buildGuide() {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8').replaceAll('\r\n', '\n')
    .replace(/<!-- só no GitHub -->[\s\S]*?<!-- fim -->\n?/g, '');
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth, text }) { return `<h${depth} id="${anchor(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`; },
    },
  });
  // Vale para as fotos e para a logo, que no README é uma etiqueta <img>.
  const body = marked.parse(readme).replace(/(<img [^>]*?src=")([^"]+)"/g, (_, start, file) =>
    `${start}data:${TYPES[path.extname(file)]};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}"`);
  const targets = new Set([...body.matchAll(/ id="([^"]+)"/g)].map(match => match[1]));
  for (const [, href] of body.matchAll(/<a href="([^"]+)"/g)) {
    if (!href.startsWith('http') && !targets.has(decodeURIComponent(href.slice(1)))) throw new Error(`o guia tem um link que não abre fora do GitHub: ${href}`);
  }
  return `<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>Guia do Pokémon Collection Launcher</title>\n<style>${STYLE}\n</style>\n</head>\n<body>\n${body}</body>\n</html>\n`;
}
