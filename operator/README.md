# Facora Operator Kit

Run your own facilitator and earn fees from x402 payments on BNB Chain.

## Overview

Facilitators are permissionless nodes that:
- Process EIP-2612 permit signatures from users
- Execute on-chain settlements to merchants
- Pay BNB gas fees on behalf of users
- Earn fees per settlement (0.5% - 2.0%)
- Stake FAC tokens and get slashed if they cheat

## Directory Structure

```
/operator
  /core              Shared modules for all facilitators
    settlement.ts    On-chain settlement execution
    permitVerification.ts  EIP-2612 permit validation
    slashDetection.ts      Fraud detection and slashing
  /alpha             Alpha facilitator (0.5% fee)
  /beta              Beta facilitator (1.0% fee)
  /gamma             Gamma facilitator (2.0% fee)
```

## Quick Start

### Prerequisites

1. **BNB Testnet BNB** - For gas fees
   - Get from: https://testnet.bnbchain.org/faucet-smart
2. **USDx Tokens** - For testing legacy flow
   - Token: `0xcfFA309a5Fb3ac7419eBC8Ba4a6063Ff2a7585F5`
3. **FAC Tokens** - For staking (Phase 2)
4. **Private Key** - For facilitator wallet

### Environment Setup

Create `.env.local`:

```bash
# BNB Chain RPC
BNB_TESTNET_RPC=https://data-seed-prebsc-1-s1.binance.org:8545

# USDx Token
NEXT_PUBLIC_USDX_TOKEN_ADDRESS=0xcfFA309a5Fb3ac7419eBC8Ba4a6063Ff2a7585F5

# Merchant Address (where payments go)
MERCHANT_WALLET_ADDRESS=0x183052a3526d2ebd0f8dd7a90bed2943e0126795

# Facilitator Private Keys (KEEP SECRET!)
FACILITATOR_ALPHA_PRIVATE_KEY=your_alpha_private_key
FACILITATOR_BETA_PRIVATE_KEY=your_beta_private_key
FACILITATOR_GAMMA_PRIVATE_KEY=your_gamma_private_key
```

### Run a Facilitator

#### Option 1: Use API Routes (Recommended)

The facilitators are deployed as Next.js API routes:

```bash
npm install
npm run dev
```

Endpoints:
- Alpha: `http://localhost:3000/api/facilitators/alpha` (0.5% fee)
- Beta: `http://localhost:3000/api/facilitators/beta` (1.0% fee)
- Gamma: `http://localhost:3000/api/facilitators/gamma` (2.0% fee)

#### Option 2: Standalone Operator

Import the operator modules directly:

```typescript
import { processPayment } from './operator/alpha/facilitator-alpha'

const result = await processPayment({
  owner: userAddress,
  value: "1000000", // 1 USDx
  deadline: Math.floor(Date.now() / 1000) + 3600,
  v, r, s // User's permit signature
})

console.log(result.txHash) // Settlement proof
```

## How It Works

### 1. Merchant returns 402

```typescript
return new Response(JSON.stringify({
  price: "1000000",
  asset: "0xcfFA309a5Fb3ac7419eBC8Ba4a6063Ff2a7585F5",
  facilitators: [
    { name: "Alpha", url: "https://api.facora.network/alpha", feeBps: 50 }
  ]
}), { status: 402 })
```

### 2. User signs permit (off-chain)

```typescript
// User signs EIP-2612 permit
const { v, r, s } = await signPermit({
  owner: userAddress,
  spender: facilitatorAddress,
  value: "1000000",
  deadline: deadline
})
```

### 3. Facilitator settles on-chain

```typescript
// Execute permit
await usdx.permit(owner, facilitator, value, deadline, v, r, s)

// Transfer from user to merchant
const fee = (value * feeBps) / 10000
const amountToMerchant = value - fee
await usdx.transferFrom(owner, merchant, amountToMerchant)
```

### 4. Merchant verifies proof

```typescript
const isValid = await verifySettlement(txHash, expectedPayer, expectedAmount)
if (isValid) {
  return { status: 200, data: secretContent }
}
```

## Fee Structure

| Facilitator | Fee (bps) | Fee (%) | Example (1 USDx) |
|-------------|-----------|---------|------------------|
| Alpha       | 50        | 0.5%    | 0.005 USDx       |
| Beta        | 100       | 1.0%    | 0.01 USDx        |
| Gamma       | 200       | 2.0%    | 0.02 USDx        |

**Lower fees = more competitive = more volume**

## Economics

### Revenue
- Earn fees on every settlement
- Example: 1000 settlements/day × 1 USDx × 0.5% = 5 USDx/day

### Costs
- BNB gas fees (~0.0001 BNB per settlement)
- Server hosting
- FAC token staking (Phase 2)

### Risks
- **Slashing**: Lose stake if you double-spend or submit fake proofs
- **Competition**: Lower-fee facilitators get more volume
- **Gas spikes**: BNB gas price increases eat into margins

## Staking & Slashing (Phase 2)

### Register as Facilitator

```solidity
// Approve FAC tokens
facToken.approve(bondRegistry, minimumBond)

// Register
bondRegistry.register({
  bondAmount: 1000e18,      // 1000 FAC
  endpoint: "https://api.example.com/facilitator",
  feeBps: 50                // 0.5%
})
```

### Get Slashed

You lose your stake if you:
- **Double-spend**: Submit the same permit twice
- **Fake proof**: Claim settlement without on-chain tx
- **Excessive fees**: Charge more than advertised
- **Failed settlement**: Take permit but don't settle

**Slash amounts**:
- High severity (double-spend, fake proof): 25% of stake
- Medium severity (excessive fees): 10% of stake
- Low severity (failed settlement): 1% of stake

## Monitoring

### Check Your Wallet

```bash
# BNB balance (for gas)
cast balance $FACILITATOR_ADDRESS --rpc-url $BNB_TESTNET_RPC

# USDx balance
cast call $USDX_ADDRESS "balanceOf(address)" $FACILITATOR_ADDRESS --rpc-url $BNB_TESTNET_RPC
```

### Monitor Settlements

```bash
# Watch for Transfer events
cast logs --address $USDX_ADDRESS --rpc-url $BNB_TESTNET_RPC
```

### Explorer API

```bash
# Get settlement stats
curl http://localhost:3000/api/stats

# Get settlement history
curl http://localhost:3000/explorer-api/stats
```

## Security

### Best Practices

1. **Keep private keys secure** - Never commit to git
2. **Monitor for slashable events** - Run fraud detection
3. **Fund gas wallet** - Ensure sufficient BNB balance
4. **Verify permits** - Check deadline, signature, and nonce
5. **Rate limit** - Prevent spam and DoS

### Slash Detection

```typescript
import { detectDoubleSpend, detectInvalidProof } from './core/slashDetection'

// Check for double-spend
const events = detectDoubleSpend(recentSettlements)

// Verify settlement proof
const isValid = await verifySettlementProof(
  provider,
  txHash,
  expectedPayer,
  expectedMerchant,
  usdxAddress
)
```

## Production Deployment

### Mainnet Checklist

- [ ] Deploy USDx contract with real collateral
- [ ] Deploy FacoraBondRegistry with FAC token
- [ ] Register facilitator with minimum bond
- [ ] Set up monitoring and alerting
- [ ] Configure rate limiting and DDoS protection
- [ ] Implement automated gas management
- [ ] Set up multi-sig for facilitator wallet
- [ ] Get security audit

### Infrastructure

Recommended setup:
- **Server**: Cloud VM (AWS, GCP, Azure)
- **RPC**: Dedicated BNB Chain node or provider (QuickNode, Alchemy)
- **Monitoring**: Grafana + Prometheus
- **Alerting**: PagerDuty, Slack
- **Secrets**: HashiCorp Vault, AWS Secrets Manager

## FAQ

**Q: How much can I earn?**
A: Depends on volume. 1000 settlements/day × 1 USDx × 0.5% = 5 USDx/day (~$5)

**Q: Do I need to stake FAC tokens?**
A: Not yet. Phase 2 will require staking.

**Q: What if I go offline?**
A: Clients will try the next facilitator. You lose volume but don't get slashed.

**Q: Can I run multiple facilitators?**
A: Yes! Run Alpha, Beta, and Gamma with different fees to capture different markets.

**Q: How do I set my fee?**
A: Lower fees = more competitive. Start at 0.5% and adjust based on volume.

## Support

- **Issues**: https://github.com/worldrecordbit/Facora1/issues
- **Docs**: `/contracts/README.md`, `/sdk/README.md`
- **X**: https://x.com/facora1

## License

MIT
