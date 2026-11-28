# WriteAlt for Strapi

**Fill missing alt text without opening every image in the Media Library.** WriteAlt adds an image workspace to the Strapi admin where editors can find images, select a batch, and save descriptions directly to the Media Library's existing alternative text field.

## What you can do

- **Find gaps.** Search by image name and filter the current page by whether images have alt text.
- **Generate one description or a batch.** Choose a language, writing style, and optional keywords. Generate for selected images or fill only missing descriptions on the current page.
- **Keep existing work.** Missing-only generation leaves descriptions in place. Use **Regenerate alt text** when you want to replace a specific description. The plugin never replaces image files or publishes content.

### Example: update a collection of product photos

Open **WriteAlt** in the admin navigation, search for the image names, and choose **Missing alt**. Select the photos and choose **Generate for selected**. Review the saved descriptions in the Media Library. Your frontend still needs to render the asset's `alternativeText` as the image's `alt` attribute.

## Install and configure

Requires **Strapi 5**, **React 18**, and **Node.js 22 or later**, subject to your Strapi version's supported runtimes. The plugin is free to install; generation requires a WriteAlt API key and uses account credits.

```sh
npm install @writealt/strapi-plugin-writealt
```

Add the plugin to your existing `config/plugins.ts` configuration:

```ts
export default {
  'writealt-cms': {
    enabled: true,
    config: { origins: [] }
  }
};
```

For a CommonJS `config/plugins.js`, use `module.exports` instead of `export default`. Set `WRITEALT_API_KEY` in the server environment, rebuild the Strapi admin, and restart. Editors need both Media Library read and asset update permissions.

Local images are read from Strapi's public uploads directory. For images on remote public storage, add each exact HTTPS origin to `origins`, such as `https://cdn.example.com`. Private and signed assets are not supported in this release.

## Data and support

Generation sends image bytes and writing preferences to the WriteAlt API from your Strapi server. Keep the API key out of admin bundles and version control.

[npm package](https://www.npmjs.com/package/@writealt/strapi-plugin-writealt) | [Privacy policy](https://writealt.com/terms-privacy-policy) | [Contact support](mailto:support@writealt.com)
