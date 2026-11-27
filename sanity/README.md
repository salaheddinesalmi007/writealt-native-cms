# WriteAlt for Sanity Studio

Install the local npm tarball: `npm install /path/to/writealt-sanity-plugin-writealt-0.1.0.tgz`. In `sanity.config.ts`, add the tool alongside your existing plugins:

```ts
import { writeAlt } from '@writealt/sanity-plugin-writealt'

// In defineConfig({...}):
plugins: [
  writeAlt({
    fields: [{ type: 'post', field: 'heroImage', altField: 'alt' }],
    relayPath: '/api/writealt-sanity',
  }),
]
```

Map one existing top-level image field per document type. Its text field must already be defined on the image object and be editable. The tool lists existing drafts and their image placements by document title. WriteAlt writes only the nested alt field with the current draft revision. It does not auto-publish, create drafts, upload replacement assets, or modify image references.

## Generation relay

Static Studio can display images, but cannot generate until its configured relay is available. The WriteAlt API currently returns an authentication error to cross-origin browser preflights. For a Studio embedded on an existing Next.js or compatible Node host, use a same-origin authenticated route. This is not another WriteAlt hosting service. For example, in `app/api/writealt-sanity/route.ts`:

```ts
import { createWriteAltStudioRelay } from '@writealt/sanity-plugin-writealt/relay'
import { editorCanUseWriteAlt } from '@/server/editor-auth'

export const runtime = 'nodejs'
export const POST = createWriteAltStudioRelay({
  origin: 'https://studio.example.com',
  projectId: 'yourProjectId',
  dataset: 'production',
  verifyRequest: editorCanUseWriteAlt,
})
```

`editorCanUseWriteAlt` is your own site's server-side permission check, returning true only for a logged-in, authorized editor. Do not return true for everyone or expose the relay on an unauthenticated site. Set `WRITEALT_API_KEY` on that existing host; never use a `SANITY_STUDIO_` or browser-exposed variable for the key. The relay refuses cross-origin requests and constructs asset requests only for the configured project's public Sanity CDN images. Hosted static Studio without a compatible relay can omit `relayPath` and run the panel read-only. Validate the app in a real Studio before submitting to the Exchange.
