// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title FacoraBondRegistry
 * @notice Registry for bonded facilitators with staking and slashing
 * @dev Facilitators stake FAC tokens to join the network and can be slashed for misbehavior
 */
contract FacoraBondRegistry is Ownable {
    /// @notice FAC token used for staking
    IERC20 public immutable facToken;

    /// @notice Minimum bond required to register as a facilitator
    uint256 public minimumBond;

    struct Facilitator {
        address operator;
        uint256 bondAmount;
        string endpoint;
        uint16 feeBps; // Fee in basis points (e.g., 50 = 0.5%)
        bool active;
        uint256 registeredAt;
        uint256 totalSettlements;
        uint256 totalVolume;
    }

    /// @notice Mapping of facilitator address to facilitator data
    mapping(address => Facilitator) public facilitators;

    /// @notice List of all registered facilitator addresses
    address[] public facilitatorList;

    /// @notice Events
    event FacilitatorRegistered(address indexed operator, uint256 bondAmount, string endpoint, uint16 feeBps);
    event FacilitatorDeactivated(address indexed operator);
    event FacilitatorSlashed(address indexed operator, uint256 slashedAmount, string reason);
    event BondIncreased(address indexed operator, uint256 additionalAmount);
    event BondWithdrawn(address indexed operator, uint256 amount);
    event SettlementRecorded(address indexed operator, uint256 amount);

    constructor(address _facToken, uint256 _minimumBond) Ownable(msg.sender) {
        facToken = IERC20(_facToken);
        minimumBond = _minimumBond;
    }

    /**
     * @notice Register as a facilitator by staking FAC tokens
     * @param bondAmount Amount of FAC tokens to stake
     * @param endpoint API endpoint URL for this facilitator
     * @param feeBps Fee in basis points (e.g., 50 = 0.5%)
     */
    function register(uint256 bondAmount, string calldata endpoint, uint16 feeBps) external {
        require(bondAmount >= minimumBond, "Bond too low");
        require(feeBps <= 1000, "Fee too high"); // Max 10%
        require(!facilitators[msg.sender].active, "Already registered");
        require(bytes(endpoint).length > 0, "Invalid endpoint");

        // Transfer FAC tokens from operator
        require(facToken.transferFrom(msg.sender, address(this), bondAmount), "Transfer failed");

        facilitators[msg.sender] = Facilitator({
            operator: msg.sender,
            bondAmount: bondAmount,
            endpoint: endpoint,
            feeBps: feeBps,
            active: true,
            registeredAt: block.timestamp,
            totalSettlements: 0,
            totalVolume: 0
        });

        facilitatorList.push(msg.sender);

        emit FacilitatorRegistered(msg.sender, bondAmount, endpoint, feeBps);
    }

    /**
     * @notice Increase bond amount
     * @param additionalAmount Additional FAC tokens to stake
     */
    function increaseBond(uint256 additionalAmount) external {
        require(facilitators[msg.sender].active, "Not registered");
        require(facToken.transferFrom(msg.sender, address(this), additionalAmount), "Transfer failed");

        facilitators[msg.sender].bondAmount += additionalAmount;

        emit BondIncreased(msg.sender, additionalAmount);
    }

    /**
     * @notice Deactivate facilitator and withdraw bond
     * @dev Can only be called by the facilitator operator
     */
    function deactivate() external {
        Facilitator storage facilitator = facilitators[msg.sender];
        require(facilitator.active, "Not active");

        facilitator.active = false;

        // Return bond to operator
        require(facToken.transfer(msg.sender, facilitator.bondAmount), "Transfer failed");

        emit FacilitatorDeactivated(msg.sender);
        emit BondWithdrawn(msg.sender, facilitator.bondAmount);

        facilitator.bondAmount = 0;
    }

    /**
     * @notice Slash a facilitator for misbehavior
     * @param operator Address of the facilitator to slash
     * @param slashAmount Amount to slash from their bond
     * @param reason Reason for slashing
     * @dev Only callable by owner (governance in future)
     */
    function slash(address operator, uint256 slashAmount, string calldata reason) external onlyOwner {
        Facilitator storage facilitator = facilitators[operator];
        require(facilitator.bondAmount >= slashAmount, "Insufficient bond");

        facilitator.bondAmount -= slashAmount;

        // Slashed funds go to contract owner (treasury in future)
        require(facToken.transfer(owner(), slashAmount), "Transfer failed");

        emit FacilitatorSlashed(operator, slashAmount, reason);

        // Deactivate if bond falls below minimum
        if (facilitator.bondAmount < minimumBond) {
            facilitator.active = false;
            emit FacilitatorDeactivated(operator);
        }
    }

    /**
     * @notice Record a successful settlement
     * @param amount Amount settled in USDx
     * @dev Called by trusted oracle or could be verified on-chain
     */
    function recordSettlement(address operator, uint256 amount) external onlyOwner {
        require(facilitators[operator].active, "Not active");

        facilitators[operator].totalSettlements += 1;
        facilitators[operator].totalVolume += amount;

        emit SettlementRecorded(operator, amount);
    }

    /**
     * @notice Get list of active facilitators
     * @return List of active facilitator addresses
     */
    function getActiveFacilitators() external view returns (address[] memory) {
        uint256 activeCount = 0;

        // Count active facilitators
        for (uint256 i = 0; i < facilitatorList.length; i++) {
            if (facilitators[facilitatorList[i]].active) {
                activeCount++;
            }
        }

        // Build array of active facilitators
        address[] memory active = new address[](activeCount);
        uint256 index = 0;

        for (uint256 i = 0; i < facilitatorList.length; i++) {
            if (facilitators[facilitatorList[i]].active) {
                active[index] = facilitatorList[i];
                index++;
            }
        }

        return active;
    }

    /**
     * @notice Update minimum bond requirement
     * @param newMinimum New minimum bond amount
     */
    function setMinimumBond(uint256 newMinimum) external onlyOwner {
        minimumBond = newMinimum;
    }

    /**
     * @notice Get total number of registered facilitators
     */
    function getFacilitatorCount() external view returns (uint256) {
        return facilitatorList.length;
    }
}
