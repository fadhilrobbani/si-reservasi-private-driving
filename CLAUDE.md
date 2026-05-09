# CLAUDE.md

@AGENTS.md

## IMPORTANT: Read Next.js Docs First

This project uses **Next.js 16** which has breaking changes from earlier versions.

**Before writing any code**, read the relevant docs:

```bash
# Read the proxy/middleware docs (important!)
cat node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md

# Read file conventions
ls node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/
```

**Key changes in Next.js 16:**
- `middleware.ts` → renamed to `proxy.ts`
- `middleware()` function → renamed to `proxy()`
- Use `npx @next/codemod@canary middleware-to-proxy .` to migrate

## Project Context

- **Tech Stack**: Next.js 16, TypeScript, shadcn/ui, Tailwind v4, Supabase
- **Project Type**: Driving school reservation system
- **Route Groups**: `(auth)`, `(student)`, `(admin)`
- **Package Manager**: pnpm
