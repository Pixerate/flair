import node from "@apphosting/astro-adapter";
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import svelte from '@astrojs/svelte';

const site = process.env.DOCS_SITE_URL || 'https://flair.pixerate.com';

// Social cards: Starlight writes og:title, og:description, og:url, og:site_name and twitter:card
// from each page; these add the shared image (crawlers need an absolute URL) and the locale.
const ogImage = new URL('/og.png', site).href;
const ogImageAlt = 'Flair: visual effects and motion graphics for the web.';
const meta = (key, value, content) => ({ tag: 'meta', attrs: { [key]: value, content } });

// https://astro.build/config
export default defineConfig({
  site,
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [
    starlight({
      title: 'Flair',
      description: 'Visual effects and motion graphics for the web: WebGL2 shaders, animated vectors, ready-made catalog, and agent-ready editor.',
      favicon: '/favicon.png',
      head: [
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        },
        meta('property', 'og:locale', 'en_US'),
        meta('property', 'og:image', ogImage),
        meta('property', 'og:image:type', 'image/png'),
        meta('property', 'og:image:width', '1200'),
        meta('property', 'og:image:height', '630'),
        meta('property', 'og:image:alt', ogImageAlt),
        meta('name', 'twitter:image', ogImage),
        meta('name', 'twitter:image:alt', ogImageAlt),
      ],
      logo: {
        src: './src/assets/logo.png',
        replacesTitle: false,
      },
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/Pixerate/flair' }],
      customCss: ['./src/styles/custom.css'],
      components: {
        Hero: './src/components/StarlightHeroOverride.astro',
        ThemeSelect: './src/components/ThemeSelectOverride.astro',
        ThemeProvider: './src/components/ThemeProviderOverride.astro',
        SiteTitle: './src/components/SiteTitleOverride.astro',
      },
      sidebar: [
        {
          label: 'Start Here',
          items: [{ autogenerate: { directory: 'getting-started' } }],
        },
        {
          label: 'Catalog & Gallery',
          items: [{ autogenerate: { directory: 'catalog' } }],
        },
        {
          label: 'Shader Engine',
          items: [{ autogenerate: { directory: 'shader-engine' } }],
        },
        {
          label: 'Vector & Motion',
          items: [{ autogenerate: { directory: 'vector-motion' } }],
        },
        {
          label: 'Directing & Scenes',
          items: [{ autogenerate: { directory: 'directing' } }],
        },
        {
          label: 'Editor & Agents',
          items: [{ autogenerate: { directory: 'editor-and-agents' } }],
        },
        {
          label: 'Frameworks',
          items: [{ autogenerate: { directory: 'frameworks' } }],
        },
        {
          label: 'Reference',
          items: [{ autogenerate: { directory: 'reference' } }],
        },
      ],
    }),
    svelte(),
  ],
});
