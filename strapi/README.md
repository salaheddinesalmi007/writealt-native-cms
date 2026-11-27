# WriteAlt for Strapi 5

Install the local npm tarball from the Strapi project root with `npm install /path/to/writealt-strapi-plugin-writealt-0.1.0.tgz`. Strapi 5 on Node 22 or later is required.

Merge the plugin into `config/plugins.ts` or `config/plugins.js`:

```js
export default {
  'writealt-cms': {
    enabled: true,
    config: { origins: [] }
  }
};
```

Set `WRITEALT_API_KEY` in the site server environment, rebuild the Strapi admin, and restart. Open **WriteAlt** in the admin navigation. Both native Media Library read and asset update permissions are required. A local provider asset is read in the Strapi public uploads directory; for remote public images add exact HTTPS origins (for example, `https://cdn.example.com`) to `origins`. Private/signed assets are not supported in this version.

The plugin writes only Media Library `alternativeText`. It does not change file bytes or publish content. Confirm the image's alt value in the Media Library and that your frontend renders it. Before marketplace submission, verify a fresh compatible Strapi install and test both an editor who has the native Media Library permissions and an editor who doesn't.
