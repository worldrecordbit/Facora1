// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title USDx
 * @notice Stablecoin token with EIP-2612 permit support for gasless approvals
 * @dev Used for x402 payments on BNB Chain
 */
contract USDx is ERC20, ERC20Permit, Ownable {
    uint8 private constant DECIMALS = 6;

    constructor() ERC20("USDx Stablecoin", "USDx") ERC20Permit("USDx Stablecoin") Ownable(msg.sender) {
        // Mint initial supply to deployer (for testnet only)
        _mint(msg.sender, 1_000_000 * 10 ** DECIMALS);
    }

    /**
     * @notice Mint new tokens (testnet only)
     * @param to Address to mint tokens to
     * @param amount Amount of tokens to mint
     */
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /**
     * @notice Override decimals to return 6 (standard for stablecoins)
     */
    function decimals() public pure override returns (uint8) {
        return DECIMALS;
    }
}
