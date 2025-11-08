import { ethers } from "ethers"
import { executePermitSettlement, verifyGasBalance } from "../core/settlement"
import { isPermitFlow, extractPermitData } from "../core/permitVerification"

/**
 * Gamma Facilitator - 2.0% fee (200 basis points)
 * Processes EIP-2612 permit settlements for x402 payments
 */

const FEE_BPS = 200 // 2.0%

export async function processPayment(body: any) {
  const provider = new ethers.JsonRpcProvider(process.env.BNB_TESTNET_RPC)
  const wallet = new ethers.Wallet(process.env.FACILITATOR_GAMMA_PRIVATE_KEY!, provider)

  // Verify facilitator has gas
  await verifyGasBalance(provider, wallet.address)

  if (isPermitFlow(body)) {
    // EIP-2612 permit flow
    const permitData = extractPermitData(body)

    const result = await executePermitSettlement(
      {
        provider,
        wallet,
        usdxAddress: process.env.NEXT_PUBLIC_USDX_TOKEN_ADDRESS!,
        merchantAddress: process.env.MERCHANT_WALLET_ADDRESS!,
        feeBps: FEE_BPS,
      },
      permitData,
    )

    return {
      ...result,
      facilitator: "Gamma",
    }
  } else {
    // Legacy flow: facilitator pays from own balance
    const usdx = new ethers.Contract(
      process.env.NEXT_PUBLIC_USDX_TOKEN_ADDRESS!,
      [
        "function decimals() view returns (uint8)",
        "function transfer(address to, uint256 amount) returns (bool)",
        "function balanceOf(address account) view returns (uint256)",
      ],
      wallet,
    )

    const decimals = await usdx.decimals()
    const amount = ethers.parseUnits("1", Number(decimals))

    const usdxBalance = await usdx.balanceOf(wallet.address)
    if (usdxBalance < amount) {
      throw new Error(
        `Facilitator wallet ${wallet.address} has ${ethers.formatUnits(usdxBalance, Number(decimals))} USDx but needs 1 USDx`,
      )
    }

    const bnbBalanceBefore = await provider.getBalance(wallet.address)
    const txResponse = await usdx.transfer(process.env.MERCHANT_WALLET_ADDRESS!, amount)
    const txReceipt = await txResponse.wait()
    const bnbBalanceAfter = await provider.getBalance(wallet.address)
    const gasCostBNB = ethers.formatEther(bnbBalanceBefore - bnbBalanceAfter)

    return {
      paid: true,
      facilitator: "Gamma",
      facilitatorAddress: wallet.address,
      fee: "2.0%",
      amount: "1.00 USDx",
      asset: process.env.NEXT_PUBLIC_USDX_TOKEN_ADDRESS,
      merchant: process.env.MERCHANT_WALLET_ADDRESS,
      txHash: txReceipt.hash,
      network: "BNB Testnet",
      blockNumber: txReceipt.blockNumber,
      gasCost: gasCostBNB,
    }
  }
}
