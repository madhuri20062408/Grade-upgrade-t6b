// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "./TokenVaultV2.sol";

contract TokenVaultV3 is TokenVaultV2 {
    using SafeERC20 for IERC20;

    struct WithdrawalRequest {
        uint256 amount;
        uint256 requestTime;
    }

    uint256 public withdrawalDelay;
    mapping(address => WithdrawalRequest) public withdrawalRequests;

    uint256[48] private __gapV3; // Reserves 50 slots for V3 extensions (2 vars used)

    event WithdrawalRequested(address indexed user, uint256 amount, uint256 requestTime);
    event WithdrawalExecuted(address indexed user, uint256 amount);
    event EmergencyWithdrawn(address indexed user, uint256 amount);
    event WithdrawalDelayUpdated(uint256 newDelay);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initializeV3(uint256 _withdrawalDelay) public reinitializer(3) {
        withdrawalDelay = _withdrawalDelay;
    }

    function setWithdrawalDelay(uint256 _delaySeconds) external onlyRole(DEFAULT_ADMIN_ROLE) {
        withdrawalDelay = _delaySeconds;
        emit WithdrawalDelayUpdated(_delaySeconds);
    }

    function getWithdrawalDelay() external view returns (uint256) {
        return withdrawalDelay;
    }

    function requestWithdrawal(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount must be > 0");
        require(balances[msg.sender] >= amount, "Insufficient balance");

        _updateYield(msg.sender);

        withdrawalRequests[msg.sender] = WithdrawalRequest({
            amount: amount,
            requestTime: block.timestamp
        });

        emit WithdrawalRequested(msg.sender, amount, block.timestamp);
    }

    function executeWithdrawal() external nonReentrant returns (uint256) {
        WithdrawalRequest memory request = withdrawalRequests[msg.sender];
        require(request.amount > 0, "No withdrawal request");
        require(block.timestamp >= request.requestTime + withdrawalDelay, "Delay not passed");
        require(balances[msg.sender] >= request.amount, "Insufficient balance");

        uint256 amount = request.amount;
        delete withdrawalRequests[msg.sender];

        balances[msg.sender] -= amount;
        totalDeposits -= amount;

        token.safeTransfer(msg.sender, amount);

        emit WithdrawalExecuted(msg.sender, amount);
        return amount;
    }

    function emergencyWithdraw() external nonReentrant returns (uint256) {
        _updateYield(msg.sender);
        uint256 amount = balances[msg.sender];
        require(amount > 0, "No balance to withdraw");

        // Clear any pending withdrawal request
        delete withdrawalRequests[msg.sender];

        balances[msg.sender] = 0;
        totalDeposits -= amount;

        token.safeTransfer(msg.sender, amount);

        emit EmergencyWithdrawn(msg.sender, amount);
        return amount;
    }

    function getWithdrawalRequest(address user) external view returns (uint256 amount, uint256 requestTime) {
        WithdrawalRequest memory request = withdrawalRequests[user];
        return (request.amount, request.requestTime);
    }

    // Override V1 withdraw to prevent bypassing delay
    function withdraw(uint256 /*amount*/) external pure override {
        revert("Use requestWithdrawal/executeWithdrawal");
    }

    function getImplementationVersion() external pure override returns (string memory) {
        return "V3";
    }
}
