# EQQO Translate

A serverless translation API built on Cloudflare Workers, providing fast and scalable translation services powered by DeepL.

## Technology Stack

This project leverages modern serverless technologies and tools:

### Core Framework

- **[Hono](https://hono.dev/)** - Ultra-fast web framework designed for edge computing. Provides a lightweight, fast alternative to Express.js with excellent TypeScript support and middleware ecosystem. Perfect for Cloudflare Workers' edge runtime.

### Database & ORM

- **[Neon](https://neon.tech/)** - Serverless PostgreSQL database that automatically scales and suspends when not in use. Provides a fully managed PostgreSQL experience with branching capabilities.
- **[Drizzle ORM](https://orm.drizzle.team/)** - TypeScript ORM with excellent type safety and performance. Uses a lightweight query builder approach with zero runtime overhead, making it ideal for serverless environments.

### Caching

- **[Upstash Redis](https://upstash.com/)** - Serverless Redis database designed for edge computing. Provides REST API access to Redis, eliminating the need for persistent connections and making it perfect for Cloudflare Workers.

### Deployment Platform

- **[Cloudflare Workers](https://workers.cloudflare.com/)** - Serverless platform that runs code at the edge in over 300+ cities worldwide. Provides global distribution, automatic scaling, and low latency.

### Additional Services

- **[DeepL API](https://www.deepl.com/docs-api)** - High-quality neural machine translation service for accurate translations across multiple languages.

## Prerequisites

Before you begin, ensure you have:

1. **Node.js** (v18 or higher recommended)
2. **pnpm** package manager installed (`npm install -g pnpm`)
3. **Cloudflare Account** - Sign up at [cloudflare.com](https://www.cloudflare.com/)
4. **Neon Account** - Sign up at [neon.tech](https://neon.tech/) for PostgreSQL database
5. **Upstash Account** - Sign up at [upstash.com](https://upstash.com/) for Redis
6. **DeepL API Key** - Get your API key from [DeepL Pro](https://www.deepl.com/pro-api)

## Getting Started

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd eqqo-translate
pnpm install
```

### 2. Set Up Local Environment Variables

Create environment variable files for development and production in the `translator/` directory (these files are gitignored):

```bash
cd translator
cp .dev.vars.example .dev.vars
cp .dev.vars.example .prod.vars
```

Edit `translator/.dev.vars` with your local development credentials:

```txt
DATABASE_URL=postgresql://user:password@host/database
DEEPL_API_KEY=your_deepl_api_key_here
REDIS_TOKEN=your_redis_token_here
REDIS_URL=https://your-redis-instance.upstash.io
```

Edit `translator/.prod.vars` with your production credentials:

```txt
DATABASE_URL=postgresql://user:password@host/database
DEEPL_API_KEY=your_deepl_api_key_here
REDIS_TOKEN=your_redis_token_here
REDIS_URL=https://your-redis-instance.upstash.io
```

**Getting your credentials:**

- **Neon Database URL**: Found in your Neon project dashboard under "Connection Details"
- **Upstash Redis**: Create a Redis database in Upstash dashboard, copy the REST URL and token
- **DeepL API Key**: Available in your DeepL account settings

### 3. Set Up Database

#### Create Neon Database

1. Sign in to [Neon Console](https://console.neon.tech/)
2. Create a new project
3. Copy the connection string (it will look like `postgresql://user:password@ep-xxx.region.aws.neon.tech/dbname`)

#### Run Database Migrations

This project uses Drizzle Kit for database migrations. Migrations are stored in the `drizzle/` directory.

**For development database:**

```bash
pnpm db:push --config=drizzle-dev.config.ts
```

**For production database:**

```bash
pnpm db:push --config=drizzle-prod.config.ts
```

**Generate new migrations:**

After modifying the schema in `drizzle/schema.ts`:

```bash
# Development
pnpm db:generate:dev

# Production
pnpm db:generate:prod
```

**Apply migrations:**

```bash
# Development
pnpm drizzle-kit migrate --config=drizzle-dev.config.ts

# Production
pnpm drizzle-kit migrate --config=drizzle-prod.config.ts
```

**Pull schema from existing database (Introspection):**

If you have an existing database and want to generate a Drizzle schema from it, you can use the `introspect` command (also known as "pulling" from the database). This introspects your database and generates a schema file based on the current database structure:

```bash
# Development
pnpm drizzle-kit introspect --config=drizzle-dev.config.ts

# Production
pnpm drizzle-kit introspect --config=drizzle-prod.config.ts
```

**What introspection does:**

- Connects to your database
- Analyzes all tables, columns, indexes, foreign keys, and constraints
- Generates a schema file in the location specified in your config (defaults to `drizzle/schema.ts`)

**Important:** The `introspect` command will **overwrite** your existing schema file, so make sure to:

- Back up your current schema file, or
- Commit your changes to version control before running it, or
- Review the generated schema carefully after introspection

**When to use introspection:**

- Starting a new project with an existing database
- Syncing your schema with database changes made outside of Drizzle (e.g., manual SQL changes)
- Understanding the structure of a database you didn't create
- Recovering schema definitions from a production database

**Example workflow:**

```bash
# 1. Connect to your existing database and pull the schema
pnpm drizzle-kit introspect --config=drizzle-dev.config.ts

# 2. Review the generated schema file
# The schema will be written to the path specified in your config

# 3. If needed, customize the generated schema
# Edit the schema file to add Drizzle-specific features or refinements

# 4. Generate migrations from your schema
pnpm drizzle-kit generate --config=drizzle-dev.config.ts
```

### 4. Authenticate with Cloudflare

```bash
pnpm wrangler login
```

This will open a browser window to authenticate with your Cloudflare account.

## Development

### Environment Variables in Development

When you run `pnpm dev` (which runs `wrangler dev`), Wrangler **automatically loads** environment variables from `.dev.vars`. This means:

- ✅ `wrangler dev` → Uses `.dev.vars` automatically
- ✅ `wrangler deploy` → Uses Cloudflare Workers secrets (set via `wrangler secret put`)

**No additional configuration needed!** Wrangler handles this automatically:

- Local development (`pnpm dev`) reads from `.dev.vars`
- Production deployment (`pnpm deploy`) uses secrets stored in Cloudflare Workers

### Start Development Server

**Translator service:**

```bash
pnpm dev:translator
```

**Frontend (when configured):**

```bash
pnpm dev:frontend
```

The translator service runs `wrangler dev` which starts a local development server that mimics the Cloudflare Workers environment. The server will be available at `http://localhost:8787` (or the port specified by Wrangler).

**Note:** Make sure your `translator/.dev.vars` file exists and contains all required variables before running `pnpm dev:translator`.

### Project Structure

This is a monorepo with the following structure:

```
eqqo-translate/
├── translator/          # Translator API service (Cloudflare Workers)
│   ├── src/
│   │   ├── api/         # API route handlers
│   │   ├── middleware/  # Request/response middleware
│   │   ├── services/    # Business logic services
│   │   │   ├── auth/    # Authentication service
│   │   │   ├── db/      # Database service (Drizzle)
│   │   │   ├── llm/     # LLM/Translation services (DeepL)
│   │   │   ├── redis/   # Redis caching service
│   │   │   └── translate/ # Translation orchestration
│   │   └── utils/       # Utility functions
│   ├── package.json
│   ├── tsconfig.json
│   └── wrangler.jsonc   # Cloudflare Workers configuration
├── frontend/            # Frontend application (to be configured)
│   ├── src/
│   ├── package.json
│   └── tsconfig.json
├── drizzle/             # Shared database migrations and schema
│   ├── schema.ts        # Shared Drizzle schema
│   └── relations.ts     # Shared Drizzle relations
├── drizzle-dev.config.ts  # Drizzle Kit config for dev
├── drizzle-prod.config.ts # Drizzle Kit config for prod
├── package.json         # Root package.json with workspace scripts
└── pnpm-workspace.yaml  # pnpm workspace configuration
```

## Deployment

### Prerequisites

1. **Cloudflare Account**: Ensure you have a Cloudflare account and are logged in
2. **Wrangler CLI**: Authenticate with Wrangler:
   ```bash
   pnpm wrangler login
   ```

### Setting Up Production Environment Variables

Before deploying, you need to set the required secrets in Cloudflare Workers. These secrets are configured using Wrangler and are **separate from your local `.dev.vars` file**.

**Important:** When you run `wrangler deploy`, it uses secrets stored in Cloudflare Workers (not `.dev.vars` or `.prod.vars`). This ensures your production credentials are secure and not stored in your local files.

Set production secrets using Wrangler (from the translator directory):

```bash
cd translator
wrangler secret put DATABASE_URL
wrangler secret put DEEPL_API_KEY
wrangler secret put REDIS_URL
wrangler secret put REDIS_TOKEN
```

Each command will prompt you to enter the secret value. Alternatively, you can pipe the value:

```bash
echo "your-secret-value" | wrangler secret put DATABASE_URL
```

**Required secrets:**

- `DATABASE_URL` - Neon PostgreSQL connection string for production
- `DEEPL_API_KEY` - DeepL API key for translation services
- `REDIS_URL` - Upstash Redis instance REST URL
- `REDIS_TOKEN` - Upstash Redis authentication token

**Note:** The `translator/.prod.vars` file is only used by `drizzle-prod.config.ts` for running database migrations against your production database. It is **not** used by the deployed Worker, which uses Cloudflare Workers secrets instead.

### Deploy to Cloudflare Workers

**Translator service:**

```bash
pnpm deploy:translator
```

This runs `wrangler deploy --minify` which builds and deploys your worker to Cloudflare with minified output.

Your API will be available at: `https://eqqo-translate.<your-subdomain>.workers.dev`

## Type Generation

For generating/synchronizing types based on your Worker configuration:

```bash
pnpm cf-typegen:translator
```

This generates TypeScript types for Cloudflare Workers bindings. The generated types can be imported and used in your code:

```ts
import { CloudflareBindings } from "./worker-configuration.d.ts";

// src/index.ts
const app = new Hono<{ Bindings: CloudflareBindings }>();
```

## Database Schema Management

The database schema is defined in `drizzle/schema.ts` using Drizzle ORM's schema definition syntax. The schema includes:

- **Accounts** - User account information with subscription plans and usage limits
- **API Keys** - API key management with authentication and authorization

To modify the schema:

1. Edit `drizzle/schema.ts`
2. Generate a new migration: `pnpm drizzle-kit generate --config=drizzle-dev.config.ts`
3. Review the generated migration in `drizzle/` directory
4. Apply the migration: `pnpm drizzle-kit push --config=drizzle-dev.config.ts`

## Additional Resources

- [Hono Documentation](https://hono.dev/)
- [Drizzle ORM Documentation](https://orm.drizzle.team/)
- [Cloudflare Workers Documentation](https://developers.cloudflare.com/workers/)
- [Neon Documentation](https://neon.tech/docs)
- [Upstash Redis Documentation](https://docs.upstash.com/redis)
- [DeepL API Documentation](https://www.deepl.com/docs-api)
