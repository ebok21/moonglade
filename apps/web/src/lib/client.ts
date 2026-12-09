import { createPublicClient, http } from 'viem';
import { CHAIN, RPC_URL } from './contracts';

export const publicClient = createPublicClient({
  chain: CHAIN,
  transport: http(RPC_URL, {
    batch: { wait: 20, batchSize: 8 },
    retryCount: 1,
    timeout: 15_000,
  }),
});
