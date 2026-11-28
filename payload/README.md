# WriteAlt for Payload

**Update alt text across a media library from the Payload admin.** WriteAlt helps editors find uploads with missing descriptions, generate alt text for selected images, and save it to the field your site already uses. No need to open each upload separately.

## What you can do

- **Find images that need a description.** Search by filename and filter the current page for missing or existing alt text.
- **Generate individually or in batches.** Choose a language, writing style, and optional keywords. Fill missing descriptions without overwriting existing ones, or explicitly regenerate a description.
- **Optimize files separately.** With local storage and optimization enabled, compress supported still images in their original format or convert them to WebP or AVIF. Image optimization does not generate alt text or consume WriteAlt credits.

### Example: fill missing descriptions on a product site

Open **WriteAlt** from the Payload admin navigation, choose **Missing alt**, select your product photos, and choose **Generate for selected**. Review the saved descriptions on the upload records. Generating alt text does not replace image files.

## Install and configure

Requires **Payload 3**, a matching `@payloadcms/ui` version, **React 19**, and **Node.js 22 or later**, subject to your app's supported runtimes. Installation is free; generation requires a WriteAlt API key and uses account credits.

```sh
npm install @writealt/payload-plugin-writealt
```

Add the plugin to `payload.config.ts`:

```ts
import { writeAlt } from '@writealt/payload-plugin-writealt'

// In buildConfig({...}):
plugins: [
  writeAlt({ collection: 'media', altField: 'alt', optimization: false }),
]
```

Use the slug of an existing upload collection and the name of an existing top-level, editable, non-localized text or textarea field. Set `WRITEALT_API_KEY` in the server environment, run `npx payload generate:importmap`, then rebuild or restart your app. The plugin respects Payload's collection and field access checks and update locks. Use `canUse(req)` to narrow access further if needed.

For public remote images, configure `assetOrigins` with exact HTTPS origins, such as `https://cdn.example.com`.

### Optional image optimization

Set `optimization: true` only for a collection that stores files locally. WriteAlt updates the existing upload document, preserves its alt text, and skips candidates that aren't smaller. Changing formats may change the direct asset URL. Payload relationships retain the same record ID, but manually pasted URLs aren't rewritten. Test storage hooks, resized images, rollback, and direct links on staging before enabling optimization on live assets.

## Data and support

Generation sends image bytes and writing preferences to WriteAlt from your server. Store the API key only on the server. Optimization runs locally within the app.

[npm package](https://www.npmjs.com/package/@writealt/payload-plugin-writealt) | [Privacy policy](https://writealt.com/terms-privacy-policy) | [Contact support](mailto:support@writealt.com)
