import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dictionary } from '../src/i18n.ts';
import { toolPath, toolPaths } from '../src/routes.ts';
import type { Tool } from '../src/tools.ts';

const ids = Object.keys(toolPaths) as Tool['id'][];

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export async function writeStaticPages(output: string, base: string) {
  const site = new URL(process.env.SITE_URL || 'https://elite19526520776-jpg.github.io/FileFree/');
  if (!['http:', 'https:'].includes(site.protocol) || site.search || site.hash || site.username || site.password) {
    throw new Error('SITE_URL must be an absolute HTTP(S) site URL without credentials, a query or a fragment.');
  }
  if (!site.pathname.endsWith('/')) site.pathname += '/';
  const template = await readFile(join(output, 'index.html'), 'utf8');
  const t = dictionary.en;
  const links = ids.map(id => '<li><a href="' + escape(base + toolPath(id)) + '">' + escape(t[id]) + '</a></li>').join('\n');
  const pages = [
    { path: '', name: 'Free online file tools', description: t.heroDescription },
    ...ids.map(id => ({ path: toolPath(id), name: t[id], description: t[`${id}Desc`] + ' Files are processed in your browser.' })),
  ];

  await Promise.all(pages.map(async ({ path, name, description }) => {
    const url = escape(new URL(path, site).href);
    const title = escape(name + ' | FileFree');
    const desc = escape(description);
    const meta = [
      '<title>' + title + '</title>',
      '<meta name="description" content="' + desc + '">',
      '<link rel="canonical" href="' + url + '">',
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="FileFree">',
      '<meta property="og:title" content="' + title + '">',
      '<meta property="og:description" content="' + desc + '">',
      '<meta property="og:url" content="' + url + '">',
      '<meta property="og:image" content="' + escape(new URL('icon-512.png', site).href) + '">',
      '<meta property="og:image:alt" content="FileFree app icon">',
    ].join('\n    ');
    const content = '<main class="container"><p><a href="' + escape(base) + '">FileFree</a></p><h1>' +
      escape(name) + '</h1><p>' + desc + '</p><ul>' + links + '</ul></main>';
    const html = template.replace(/<meta name="description"[^>]*>/, '')
      .replace('<title>FileFree</title>', () => meta)
      .replace('<div id="root"></div>', () => '<div id="root">' + content + '</div>');
    const destination = join(output, path);
    await mkdir(destination, { recursive: true });
    await writeFile(join(destination, 'index.html'), html);
  }));

  const locations = pages.map(({ path }) => '<url><loc>' + escape(new URL(path, site).href) + '</loc></url>');
  await writeFile(join(output, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + locations.join('\n') + '\n</urlset>\n');
  await writeFile(join(output, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + new URL('sitemap.xml', site).href + '\n');
}
