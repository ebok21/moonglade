# Moonglade web

React, TypeScript, Vite, RainbowKit, wagmi and viem power the market directory, trade ticket, Portfolio and maker dashboard.

## Local development fork

From the repository root, run the following with pnpm, Anvil, cast and jq installed.

```bash
pnpm install --frozen-lockfile
pnpm --filter @moonglade/web dev:fork
```

Open <http://127.0.0.1:5173/markets> and select **Use local test wallet**. The launcher pins Base block 54,118,782, starts Anvil on loopback port 8545 with signing chain ID 31337, ships a second same-market desk at a 25 bps fee, and funds the first unlocked account with 1,000 fork USDC and 2 WETH. The copied market keeps its original Base identity. Local desk discovery indexes shipments from the first block after the fork. An ordinary browser refresh preserves onchain progress. Stopping the launcher and starting it again creates a fresh chain.

Set `BASE_RPC_URL` in the launcher's environment to use a different archive provider. The browser only receives the loopback RPC address. For parallel test instances set `MOONGLADE_RPC_PORT` and `MOONGLADE_WEB_PORT` to unused ports.

## Base development and deployment

```bash
pnpm dev
pnpm --filter @moonglade/web check
pnpm build:web
```

Optional public settings are listed in `.env.example`. Vercel uses root `apps/web`, preset Vite, build `pnpm build`, output `dist` and branch `dev` for the development site. SPA routing is configured in `vercel.json`.

The directory reads Aqua strategy events and validates candidates against the pinned hook runtime and current onchain state. Indexing advances in bounded block ranges and reports its coverage. Users can also import a hook or note address. Transaction hooks are in `src/hooks`, network configuration and contract reads in `src/lib`, and token artwork in `public/tokens`.

[Dependency and font notices](THIRD_PARTY_NOTICES.md)
