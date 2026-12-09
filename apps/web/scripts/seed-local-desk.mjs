// Run only on the loopback Anvil fork created by dev-fork.sh.
import { createPublicClient, createTestClient, createWalletClient, encodeAbiParameters, http, parseAbiParameters } from 'viem'
import { foundry } from 'viem/chains'
import { aquaAbi, erc20Abi, hookAbi, midnightAbi } from '../src/lib/abis.ts'
import { MOONGLADE_DESK_HOOK_ARTIFACT as artifact } from '../src/lib/artifacts/moongladeDeskHook.ts'

const port = Number(process.env.MOONGLADE_RPC_PORT || 8545)
const transport = http(`http://127.0.0.1:${port}`)
const client = createPublicClient({ chain: foundry, transport })
const node = createTestClient({ chain: foundry, mode: 'anvil', transport })
const info = await node.request({method: 'anvil_nodeInfo'})
if (await client.getChainId() !== foundry.id || Number(info.forkConfig?.forkBlockNumber) !== 54118782) {
  throw new Error('Expected the pinned local Base development fork.')
}
const reference = '0x4c448fB2E4966d653F5A70Bb1eDd58EF926Cac1b'
const read = (address, abi, functionName, args = []) => client.readContract({address, abi, functionName, args})
const [maker, note, router, midnight, aqua, loan, pricing, risk] = await Promise.all(
  ['maker','note','router','midnight','aqua','loanToken','curveConfig','riskConfig'].map(method => read(reference, hookAbi, method)),
)
const wallet = createWalletClient({account: maker, chain: foundry, transport})
async function confirmed(hash) {
  const receipt = await client.waitForTransactionReceipt({hash})
  if (receipt.status !== 'success') throw new Error(`Local setup reverted in ${hash}`)
  return receipt
}
async function write(address, abi, functionName, args) {
  const {request} = await client.simulateContract({address, abi, functionName, args, account: maker})
  return confirmed(await wallet.writeContract(request))
}
await node.setBalance({address: maker, value: (await client.getBalance({address: maker})) + 10n ** 18n})
await node.impersonateAccount({address: maker})
try {
  const deployed = await confirmed(await wallet.deployContract({
    abi: artifact.constructorAbi, bytecode: artifact.bytecode, args: [maker,note,router],
  }))
  const hook = deployed.contractAddress
  await write(midnight, midnightAbi, 'setIsAuthorized', [hook,true,maker])
  const weth = '0x4200000000000000000000000000000000000006'
  for (const token of [loan,note,weth]) {
    const allowance = await read(token,erc20Abi,'allowance',[maker,reference])
    await write(token,erc20Abi,'approve',[hook,allowance])
  }
  // Keep the source desk's funding/risk parameters. Change only its YieldSpace fee to 25 bps.
  await write(hook,hookAbi,'configure',[{...pricing,data:`${pricing.data.slice(0,-4)}0019`},risk])
  const order = await read(hook,hookAbi,'order')
  const strategy = encodeAbiParameters(parseAbiParameters('(address maker,uint256 traits,bytes data)'),[order])
  await write(aqua,aquaAbi,'ship',[router,strategy,[loan,note],[10_000_000n,22_255_409n]])
  console.log(`Second local desk shipped at ${hook}`)
} finally {
  await node.stopImpersonatingAccount({address:maker})
}
