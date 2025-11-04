## Development

```txt
npm install
npm run dev
```

## Deployment

### Prerequisites

1. **Cloudflare Account**: Ensure you have a Cloudflare account and are logged in
2. **Wrangler CLI**: Install and authenticate with Wrangler:
   ```txt
   pnpm wrangler login
   ```

### Setting Up Environment Variables

Before deploying, you need to set the required secrets in Cloudflare Workers. These secrets are configured using Wrangler:

```txt
wrangler secret put DATABASE_URL
wrangler secret put DEEPL_API_KEY
wrangler secret put REDIS_URL
wrangler secret put REDIS_TOKEN
```

Each command will prompt you to enter the secret value. Alternatively, you can pipe the value:

```txt
echo "your-secret-value" | wrangler secret put DATABASE_URL
```

The required secrets are:

- `DATABASE_URL` - PostgreSQL database connection string
- `DEEPL_API_KEY` - DeepL API key for translation services
- `REDIS_URL` - Upstash Redis instance URL
- `REDIS_TOKEN` - Upstash Redis authentication token

### Deploy to Cloudflare Workers

```txt
npm run deploy
```

This runs `wrangler deploy --minify` which builds and deploys your worker to Cloudflare with minified output.

### Type Generation

[For generating/synchronizing types based on your Worker configuration run](https://developers.cloudflare.com/workers/wrangler/commands/#types):

```txt
npm run cf-typegen
```

Pass the `CloudflareBindings` as generics when instantiating `Hono`:

```ts
// src/index.ts
const app = new Hono<{ Bindings: CloudflareBindings }>();
```
