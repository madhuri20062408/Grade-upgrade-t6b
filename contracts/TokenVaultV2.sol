// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "./TokenVaultV1.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";

contract TokenVaultV2 is TokenVaultV1, PausableUpgradeable {
    using SafeERC20 for IERC20;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    uint256 public yieldRate; // Basis points (e.g., 500 = 5% annual yield)
    uint256 public upgradeTime;
    mapping(address => uint256) public lastClaimTime;
    mapping(address => uint256) public accumulatedYield;

    uint256[46] private __gapV2; // Reduced by 4: yieldRate, upgradeTime, lastClaimTime, accumulatedYield

    event YieldClaimed(address indexed user, uint256 amount);
    event YieldRateUpdated(uint256 newRate);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initializeV2(uint256 _yieldRate) public reinitializer(2) {
        __Pausable_init();
        yieldRate = _yieldRate;
        upgradeTime = block.timestamp;
        // The admin from V1 should be granted PAUSER_ROLE if needed, 
        // but typically we do that via access control calls after upgrade.
        // However, we can initialize it here if we want the caller to be pauser.
        _grantRole(PAUSER_ROLE, msg.sender);
    }

    function deposit(uint256 amount) external override virtual nonReentrant whenNotPaused {
        require(amount > 0, "Amount must be > 0");
        
        // Before updating balance, update yield
        _updateYield(msg.sender);

        uint256 fee = (amount * depositFee) / 10000;
        uint256 amountAfterFee = amount - fee;

        token.safeTransferFrom(msg.sender, address(this), amount);
        
        balances[msg.sender] += amountAfterFee;
        totalDeposits += amountAfterFee;

        emit Deposited(msg.sender, amount, fee);
    }

    function withdraw(uint256 amount) external override virtual nonReentrant {
        require(amount > 0, "Amount must be > 0");
        require(balances[msg.sender] >= amount, "Insufficient balance");

        _updateYield(msg.sender);

        balances[msg.sender] -= amount;
        totalDeposits -= amount;

        token.safeTransfer(msg.sender, amount);

        emit Withdrawn(msg.sender, amount);
    }

    function setYieldRate(uint256 _yieldRate) external onlyRole(DEFAULT_ADMIN_ROLE) {
        yieldRate = _yieldRate;
        emit YieldRateUpdated(_yieldRate);
    }

    function getYieldRate() external view returns (uint256) {
        return yieldRate;
    }

    function claimYield() external nonReentrant returns (uint256) {
        _updateYield(msg.sender);
        uint256 amount = accumulatedYield[msg.sender];
        require(amount > 0, "No yield to claim");

        accumulatedYield[msg.sender] = 0;
        // Note: In a real case, we might need a separate yield reserve 
        // but here we just transfer from the contract's balance.
        token.safeTransfer(msg.sender, amount);

        emit YieldClaimed(msg.sender, amount);
        return amount;
    }

    function getUserYield(address user) external view returns (uint256) {
        uint256 currentYield = accumulatedYield[user];
        uint256 additionalYield = _calculatePendingYield(user);
        return currentYield + additionalYield;
    }

    function pauseDeposits() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpauseDeposits() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function isDepositsPaused() external view returns (bool) {
        return paused();
    }

    function getImplementationVersion() external pure override virtual returns (string memory) {
        return "V2";
    }

    function _updateYield(address user) internal {
        accumulatedYield[user] += _calculatePendingYield(user);
        lastClaimTime[user] = block.timestamp;
    }

    function _calculatePendingYield(address user) internal view returns (uint256) {
        uint256 userStartTime = lastClaimTime[user] == 0 ? upgradeTime : lastClaimTime[user];
        if (block.timestamp <= userStartTime) {
            return 0;
        }
        uint256 timeElapsed = block.timestamp - userStartTime;
        // Yield = (userBalance * yieldRate * timeElapsed) / (365 days * 10000)
        return (balances[user] * yieldRate * timeElapsed) / (365 days * 10000);
    }
}
