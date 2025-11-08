# Facora Smart Contracts

Core smart contracts for the Facora protocol on BNB Chain.

## Contracts

### USDx.sol
ERC-20 stablecoin with EIP-2612 permit support for gasless approvals.

**Features:**
- Standard ERC-20 functionality
- EIP-2612 permit for off-chain approvals
- 6 decimal places (standard for stablecoins)
- Mintable (testnet only)

**Deployed on BNB Testnet:**
`0xcfFA309a5Fb3ac7419eBC8Ba4a6063Ff2a7585F5`

### FacoraBondRegistry.sol
Registry for bonded facilitators with staking and slashing.

**Features:**
- Facilitator registration with FAC token staking
- Configurable fee structure (basis points)
- Slashing mechanism for misbehavior
- Settlement tracking
- Bond management

## Setup

### Install Foundry

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
```

### Install Dependencies

```bash
cd contracts
forge install OpenZeppelin/openzeppelin-contracts
```

### Compile

```bash
forge build
```

### Test

```bash
forge test
```

## Deployment

### Deploy to BNB Testnet

```bash
# Set environment variables
export BNB_TESTNET_RPC="https://data-seed-prebsc-1-s1.binance.org:8545"
export DEPLOYER_PRIVATE_KEY="your-private-key"

# Deploy USDx
forge create --rpc-url $BNB_TESTNET_RPC \
  --private-key $DEPLOYER_PRIVATE_KEY \
  src/USDx.sol:USDx

# Deploy FacoraBondRegistry (requires FAC token address)
forge create --rpc-url $BNB_TESTNET_RPC \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --constructor-args <FAC_TOKEN_ADDRESS> <MINIMUM_BOND> \
  src/FacoraBondRegistry.sol:FacoraBondRegistry
```

## Architecture

```
User signs permit (off-chain)
       ↓
Facilitator calls USDx.permit()
       ↓
Facilitator calls USDx.transferFrom()
       ↓
Payment settles to merchant
       ↓
FacoraBondRegistry tracks settlement
```

## Security

- **Testnet only** - Do not use for production
- **Permit replay protection** - EIP-2612 nonces prevent replay attacks
- **Bond slashing** - Facilitators lose stake if they misbehave
- **Permissioned slashing** - Only owner can slash (will be governance in future)

## License

MIT
