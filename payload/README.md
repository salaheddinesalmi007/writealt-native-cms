# WriteAlt for Payload 3

Install the local npm tarball from the existing Payload project: `npm install /path/to/writealt-payload-plugin-writealt-0.1.0.tgz`. Add the plugin to `payload.config.ts`:

```ts
import { writeAlt } from '@writealt/payload-plugin-writealt'

// In buildConfig({...}):
plugins: [
  writeAlt({ collection: 'media', altField: 'alt', optimization: false }),
]
```

`media` must be an upload collection with a top-level, editable, non-localized text or textarea field named `alt`, or substitute a real field. Set `WRITEALT_API_KEY` in the existing server environment, run `npx payload generate:importmap`, and restart the app. Open **WriteAlt** from the Payload admin navigation. Use `canUse(req)` to narrow access further (for example, to a site's editor roles). Data operations keep native collection and field access checks and update locks.

Local media is supported through the collection's existing upload directory. For public remote images, configure `assetOrigins` with exact HTTPS origins. File replacements are disabled unless you set `optimization: true`, and are only offered with local file storage. The plugin updates the existing upload document, preserves alt text and checks the replacement bytes. WebP/AVIF may change the direct image URL: document relationships keep the same ID, but manually pasted URLs are not rewritten. Test storage hooks, resized images, rollback, and direct links before enabling on live content. No changes are published automatically by the plugin; Payload and site hooks still govern content workflow.
