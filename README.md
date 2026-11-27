# WriteAlt native CMS plugins

Local release candidates for Strapi 5, Payload 3, Statamic 6, and Sanity Studio. No new WriteAlt VPS service is needed. The server-side plugins run inside the site that already hosts each CMS. Sanity requires a project-hosted relay while WriteAlt's public API rejects browser CORS preflights; a static Studio alone cannot generate alt text with this build.

All four use a native admin tool with per-image generation, explicit regeneration, selected batches, missing-only fill for the current page, and one language per request. Existing descriptions are not overwritten by a missing-only run. File optimization is a separate action, never calls the WriteAlt API, and never generates an alt description. Supported replacement adapters require a configured, editable alt field even when its value is blank. If processing or eligibility checks fail before replacement, no file is changed. An ambiguous replacement is flagged for review.

| CMS | Where alt text is saved | Image optimization |
| --- | --- | --- |
| Strapi | Media Library asset's `alternativeText` | Off in this release; the existing provider upload is untouched |
| Payload | An existing, top-level text field on a configured upload collection | Opt-in local storage only; WebP, AVIF or original with adjustable quality |
| Statamic | An existing editable text field in the asset's blueprint | Opt-in GD compression in the original JPEG, PNG, or WebP format |
| Sanity | Existing top-level image field on a draft, in the image object's configured alt field | Disabled; the plugin never creates an asset or changes a reference |

Optimization controls are absent when file replacement is unsupported or disabled. The site administrator adds `WRITEALT_API_KEY` to the CMS server's private environment. Do not put it in a client bundle, a public Studio config variable, or a marketplace archive. Only image bytes and generation preferences are sent to WriteAlt. These packages have not been published. Complete a test install, access-control check, and save/readback from the host CMS before distributing. Enable replacement only on disposable data first.
