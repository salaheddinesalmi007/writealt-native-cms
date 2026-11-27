# WriteAlt native CMS plugins

WriteAlt brings bulk image alt text to Strapi 5, Payload 3, Statamic 6, and Sanity Studio. The server-side plugins run inside each CMS. Sanity Studio requires an authenticated relay on the project's existing host; a static Studio alone cannot generate alt text with this release.

All four use a native admin tool with per-image generation, explicit regeneration, selected batches, missing-only fill for the current page, and one language per request. Existing descriptions are not overwritten by a missing-only run. File optimization is a separate action, never calls the WriteAlt API, and never generates an alt description. Supported replacement adapters require a configured, editable alt field even when its value is blank. If processing or eligibility checks fail before replacement, no file is changed. An ambiguous replacement is flagged for review.

| CMS | Package | Where alt text is saved | File optimization |
| --- | --- | --- | --- |
| Strapi | [npm](https://www.npmjs.com/package/@writealt/strapi-plugin-writealt) | Media Library asset's `alternativeText` | Not available |
| Payload | [npm](https://www.npmjs.com/package/@writealt/payload-plugin-writealt) | Existing text field on the configured upload collection | WebP, AVIF or original; opt-in for compatible local uploads |
| Statamic | [GitHub release](https://github.com/salaheddinesalmi007/writealt-statamic/releases/tag/v0.1.0) | Existing editable text field in the asset blueprint | Same-format JPEG, PNG or WebP compression; opt-in with GD |
| Sanity | [npm](https://www.npmjs.com/package/@writealt/sanity-plugin-writealt) | Existing alt field on a configured draft image | Not available |

The plugins are free to install. Generation requires a WriteAlt account and uses credits. Set `WRITEALT_API_KEY` on the server, never in client code. For generation, the plugin sends image bytes and generation preferences to WriteAlt. Optimization runs separately and does not use credits. Test compatibility with your CMS, editor permissions, and storage in staging before enabling the plugin on a live site.
