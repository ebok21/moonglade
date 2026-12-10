#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
rpc_port=${MOONGLADE_RPC_PORT:-8545}
web_port=${MOONGLADE_WEB_PORT:-5173}
[[ "$rpc_port" =~ ^[0-9]{1,5}$ && "$web_port" =~ ^[0-9]{1,5}$ ]]
export ETH_RPC_URL="http://127.0.0.1:$rpc_port"
origin="http://127.0.0.1:$web_port"
wallet=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
usdc=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
weth=0x4200000000000000000000000000000000000006
holder=0x4e65fE4DbA92790696d040ac24Aa414708F5c0AB
if curl --silent --max-time 2 --output /dev/null "$ETH_RPC_URL"; then
  echo "Port $rpc_port is in use. Stop the existing node before starting a new fork." >&2
  exit 1
fi
anvil --fork-url "${BASE_RPC_URL:-https://mainnet.base.org}" --fork-block-number 54118782 \
  --chain-id 31337 --host 127.0.0.1 --port "$rpc_port" --allow-origin "$origin" --silent &
node_pid=$!
trap 'kill "$node_pid" 2>/dev/null || true' EXIT
until cast chain-id >/dev/null 2>&1; do kill -0 "$node_pid"; sleep 1; done
[[ "$(cast chain-id)" == 31337 ]]
cast rpc anvil_nodeInfo >/dev/null
cast rpc anvil_impersonateAccount "$holder" >/dev/null
cast rpc anvil_setBalance "$holder" 0xDE0B6B3A7640000 >/dev/null
cast send "$usdc" 'transfer(address,uint256)' "$wallet" 1000000000 --unlocked --from "$holder" --gas-limit 120000 --json | jq -e '.status == "0x1"' >/dev/null
cast rpc anvil_stopImpersonatingAccount "$holder" >/dev/null
cast send "$weth" 'deposit()' --value 2ether --unlocked --from "$wallet" --gas-limit 120000 --json | jq -e '.status == "0x1"' >/dev/null
node scripts/seed-local-desk.mjs
echo "Local fork ready. Open $origin/markets and choose Use local test wallet."
VITE_LOCAL_FORK=1 VITE_FORK_RPC_PORT="$rpc_port" pnpm exec vite --host 127.0.0.1 --port "$web_port" --strictPort
