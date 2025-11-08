import { ethers } from "ethers"

export interface SettlementConfig {
  provider: ethers.JsonRpcProvider
  wallet: ethers.Wallet
  usdxAddress: string
  merchantAddress: string
  feeBps: number
}

export interface PermitData {
  owner: string
  value: string
  deadline: number
  v: number
  r: string
  s: string
}

export interface SettlementResult {
  settled: boolean
  txHash: string
  blockNumber: number
  facilitatorAddress: string
  merchant: string
  payer: string
  amount: string
  feeBps: number
  chain: string
  gasUsed: string
  gasCost: string
  timestamp: number
}

/**
 * Execute settlement using EIP-2612 permit flow
 * @param config Settlement configuration
 * @param permitData User's permit signature data
 * @returns Settlement result with transaction details
 */
export async function executePermitSettlement(
  config: SettlementConfig,
  permitData: PermitData,
): Promise<SettlementResult> {
  const { provider, wallet, usdxAddress, merchantAddress, feeBps } = config

  // Create USDx contract instance
  const usdx = new ethers.Contract(
    usdxAddress,
    [
      "function decimals() view returns (uint8)",
      "function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)",
      "function transferFrom(address from, address to, uint256 amount) returns (bool)",
    ],
    wallet,
  )

  const bnbBalanceBefore = await provider.getBalance(wallet.address)

  // Execute permit to approve facilitator
  const permitTx = await usdx.permit(
    permitData.owner,
    wallet.address,
    permitData.value,
    permitData.deadline,
    permitData.v,
    permitData.r,
    permitData.s,
  )
  await permitTx.wait()

  // Calculate fee and amount to merchant
  const valueBigInt = BigInt(permitData.value)
  const fee = (valueBigInt * BigInt(feeBps)) / 10000n
  const amountToMerchant = valueBigInt - fee

  // Transfer from user to merchant
  const transferTx = await usdx.transferFrom(permitData.owner, merchantAddress, amountToMerchant)
  const txReceipt = await transferTx.wait()

  // Calculate gas cost
  const bnbBalanceAfter = await provider.getBalance(wallet.address)
  const gasCostBNB = ethers.formatEther(bnbBalanceBefore - bnbBalanceAfter)

  // Format amount
  const decimals = await usdx.decimals()
  const amountHuman = ethers.formatUnits(amountToMerchant, Number(decimals))

  return {
    settled: true,
    txHash: txReceipt.hash,
    blockNumber: txReceipt.blockNumber,
    facilitatorAddress: wallet.address,
    merchant: merchantAddress,
    payer: permitData.owner,
    amount: `${amountHuman} USDx`,
    feeBps,
    chain: "BNB Testnet",
    gasUsed: txReceipt.gasUsed.toString(),
    gasCost: gasCostBNB,
    timestamp: Date.now(),
  }
}

/**
 * Verify that facilitator has sufficient BNB for gas
 * @param provider RPC provider
 * @param facilitatorAddress Facilitator wallet address
 * @throws Error if balance is zero
 */
export async function verifyGasBalance(provider: ethers.JsonRpcProvider, facilitatorAddress: string): Promise<void> {
  const balance = await provider.getBalance(facilitatorAddress)
  if (balance === 0n) {
    throw new Error(
      `Facilitator wallet ${facilitatorAddress} has no BNB for gas. Please fund it from https://testnet.bnbchain.org/faucet-smart`,
    )
  }
}

/**
 * Get USDx balance for an address
 * @param provider RPC provider
 * @param usdxAddress USDx token contract address
 * @param address Address to check balance for
 * @returns Balance in USDx
 */
export async function getUSDxBalance(
  provider: ethers.JsonRpcProvider,
  usdxAddress: string,
  address: string,
): Promise<string> {
  const usdx = new ethers.Contract(
    usdxAddress,
    ["function decimals() view returns (uint8)", "function balanceOf(address) view returns (uint256)"],
    provider,
  )

  const balance = await usdx.balanceOf(address)
  const decimals = await usdx.decimals()

  return ethers.formatUnits(balance, Number(decimals))
}
