// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.SITE ?? 'https://axeloummm.github.io',
  base: '/open-documentaries',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
