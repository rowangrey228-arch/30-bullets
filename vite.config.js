import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import { otherFonts } from './scripts/other-fonts.js';
import settings from './settings.js';

export default defineConfig({
  plugins: [settingsInPage(), fontsInPage(), pdfAlphabets(), summaries()],
  build: { target: ['es2022', 'safari16'], chunkSizeWarningLimit: 1000 },
});

/** Puts the words, colors and fonts from settings.js into index.html wherever it says {{name}}. */
function settingsInPage() {
  return {
    name: 'settings-in-page',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace(/\{\{([\w.]+)\}\}/g, (whole, path) => {
        const value = path.split('.').reduce((part, name) => part?.[name], settings);
        if (typeof value !== 'string') throw new Error(`index.html asks for ${path}, which is not in settings.js`);
        return value.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
      }),
    },
  };
}

/** Loads the fonts named in settings.js that don't come with the site. */
function fontsInPage() {
  const css = readFileSync(new URL('./src/style.css', import.meta.url), 'utf8');
  return {
    name: 'fonts-in-page',
    transformIndexHtml: () => otherFonts(settings.fonts, css).map((href) => ({ tag: 'link', attrs: { rel: 'stylesheet', href } })),
  };
}

/** Some PDFs, mostly Chinese, Japanese and Korean ones, need these files to be read correctly. */
function pdfAlphabets() {
  const folder = join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), 'cmaps');
  return {
    name: 'pdf-alphabets',
    configureServer(server) {
      server.middlewares.use('/cmaps', (req, res, next) => {
        const name = req.url.slice(1);
        if (!readdirSync(folder).includes(name)) return next();
        res.end(readFileSync(join(folder, name)));
      });
    },
    generateBundle() {
      for (const name of readdirSync(folder).filter((file) => file.endsWith('.bcmap'))) {
        this.emitFile({ type: 'asset', fileName: `cmaps/${name}`, source: readFileSync(join(folder, name)) });
      }
    },
  };
}

/** Makes /api/summarize work in `npm run dev`. On Vercel, api/summarize.js does this. */
function summaries() {
  return {
    name: 'summaries',
    async configureServer(server) {
      const { createHandler } = await server.ssrLoadModule('/server/handler.js');
      const { toNodeHandler } = await server.ssrLoadModule('/server/node-adapter.js');
      server.middlewares.use('/api/summarize', toNodeHandler(createHandler()));
    },
  };
}
