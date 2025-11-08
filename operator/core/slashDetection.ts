import { ethers } from "ethers"

export interface SlashableEvent {
  type: "double-spend" | "invalid-proof" | "failed-settlement" | "excessive-fee"
  facilitatorAddress: string
  details: string
  timestamp: number
  severity: "low" | "medium" | "high"
}

/**
 * Detect potential double-spend attempts
 * @param settlements List of recent settlements
 * @returns Slashable events if double-spend detected
 */
export function detectDoubleSpend(
  settlements: Array<{ txHash: string; payer: string; amount: string; timestamp: number }>,
): SlashableEvent[] {
  const events: SlashableEvent[] = []
  const seen = new Map<string, typeof settlements[0]>()

  for (const settlement of settlements) {
    const key = `${settlement.payer}-${settlement.amount}`
    const existing = seen.get(key)

    if (existing && Math.abs(settlement.timestamp - existing.timestamp) < 60000) {
      // Same payer and amount within 60 seconds - potential double-spend
      events.push({
        type: "double-spend",
        facilitatorAddress: "", // Would be filled by caller
        details: `Duplicate settlement detected: ${settlement.txHash} and ${existing.txHash}`,
        timestamp: Date.now(),
        severity: "high",
      })
    }

    seen.set(key, settlement)
  }

  return events
}

/**
 * Verify settlement proof on-chain
 * @param provider RPC provider
 * @param txHash Transaction hash to verify
 * @param expectedPayer Expected payer address
 * @param expectedMerchant Expected merchant address
 * @param usdxAddress USDx token address
 * @returns True if proof is valid
 */
export async function verifySettlementProof(
  provider: ethers.JsonRpcProvider,
  txHash: string,
  expectedPayer: string,
  expectedMerchant: string,
  usdxAddress: string,
): Promise<boolean> {
  try {
    const tx = await provider.getTransaction(txHash)
    if (!tx) return false

    const receipt = await provider.getTransactionReceipt(txHash)
    if (!receipt || receipt.status !== 1) return false

    // Verify Transfer event
    const transferTopic = ethers.id("Transfer(address,address,uint256)")
    const transferLog = receipt.logs.find(
      (log) => log.address.toLowerCase() === usdxAddress.toLowerCase() && log.topics[0] === transferTopic,
    )

    if (!transferLog) return false

    const from = ethers.getAddress("0x" + transferLog.topics[1].slice(26))
    const to = ethers.getAddress("0x" + transferLog.topics[2].slice(26))

    // Verify addresses match
    return (
      from.toLowerCase() === expectedPayer.toLowerCase() && to.toLowerCase() === expectedMerchant.toLowerCase()
    )
  } catch {
    return false
  }
}

/**
 * Detect invalid settlement proofs
 * @param provider RPC provider
 * @param txHash Transaction hash
 * @param expectedPayer Expected payer
 * @param expectedMerchant Expected merchant
 * @param usdxAddress USDx token address
 * @returns Slashable event if proof is invalid
 */
export async function detectInvalidProof(
  provider: ethers.JsonRpcProvider,
  txHash: string,
  expectedPayer: string,
  expectedMerchant: string,
  usdxAddress: string,
): Promise<SlashableEvent | null> {
  const isValid = await verifySettlementProof(provider, txHash, expectedPayer, expectedMerchant, usdxAddress)

  if (!isValid) {
    return {
      type: "invalid-proof",
      facilitatorAddress: "", // Would be filled by caller
      details: `Invalid settlement proof: ${txHash}`,
      timestamp: Date.now(),
      severity: "high",
    }
  }

  return null
}

/**
 * Detect excessive fees
 * @param feeBps Fee in basis points
 * @param maxFeeBps Maximum allowed fee
 * @returns Slashable event if fee is excessive
 */
export function detectExcessiveFee(feeBps: number, maxFeeBps: number = 1000): SlashableEvent | null {
  if (feeBps > maxFeeBps) {
    return {
      type: "excessive-fee",
      facilitatorAddress: "", // Would be filled by caller
      details: `Excessive fee: ${feeBps} bps (max: ${maxFeeBps} bps)`,
      timestamp: Date.now(),
      severity: "medium",
    }
  }

  return null
}

/**
 * Calculate slash amount based on event severity
 * @param bondAmount Current bond amount
 * @param severity Event severity
 * @returns Amount to slash
 */
export function calculateSlashAmount(bondAmount: bigint, severity: "low" | "medium" | "high"): bigint {
  switch (severity) {
    case "high":
      return bondAmount / 4n // 25% slash
    case "medium":
      return bondAmount / 10n // 10% slash
    case "low":
      return bondAmount / 100n // 1% slash
    default:
      return 0n
  }
}
