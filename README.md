# TokenVault Upgradeable System

Production-grade upgradeable smart contract system using the UUPS proxy pattern.

## Overview

TokenVault is a multi-version vault protocol that demonstrates secure upgrade patterns, storage layout management, and evolving business logic.

- **V1**: Basic deposit/withdrawal with fees and RBAC.
- **V2**: Added yield generation and pausing capabilities.
- **V3**: Added withdrawal delays, emergency withdrawals, and state migration.

## Architecture

- **Proxy Pattern**: UUPS (Universal Upgradeable Proxy Standard).
- **Security**: OpenZeppelin AccessControl for RBAC (`DEFAULT_ADMIN_ROLE`, `UPGRADER_ROLE`, `PAUSER_ROLE`).
- **Storage**: Explicit gaps (`__gap`) in each version to prevent collision.

## Setup

```bash
npm install
```

## Testing

```bash
npx hardhat test
```

## Deployment

1. Deploy V1:
   ```bash
   npx hardhat run scripts/deploy-v1.js --network <network>
   ```

2. Upgrade to V2:
   Edit `scripts/upgrade-to-v2.js` with your proxy address and run:
   ```bash
   npx hardhat run scripts/upgrade-to-v2.js --network <network>
   ```

3. Upgrade to V3:
   Edit `scripts/upgrade-to-v3.js` with your proxy address and run:
   ```bash
   npx hardhat run scripts/upgrade-to-v3.js --network <network>
   ```

## Key Security Features

- **Initializer Protection**: Implementation contracts have constructors that call `_disableInitializers()`.
- **RBAC Transitions**: Upgrade permissions are strictly enforced via the `UPGRADER_ROLE`.
- **Safe Operations**: Uses `SafeERC20` for all token transfers.
- **Reentrancy Protection**: Key functions are protected by `nonReentrant`.
