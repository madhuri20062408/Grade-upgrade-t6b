const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("TokenVault Upgrade V1 to V2", function () {
    let TokenVaultV1, TokenVaultV2;
    let vault;
    let mockToken;
    let owner, admin, user1, user2;
    const depositFee = 500; // 5%
    const yieldRate = 1000; // 10%

    beforeEach(async function () {
        [owner, admin, user1, user2] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        mockToken = await MockERC20.deploy("Test Token", "TEST");
        await mockToken.waitForDeployment();

        TokenVaultV1 = await ethers.getContractFactory("TokenVaultV1");
        TokenVaultV2 = await ethers.getContractFactory("TokenVaultV2", admin);

        vault = await upgrades.deployProxy(TokenVaultV1, [await mockToken.getAddress(), admin.address, depositFee], {
            initializer: "initialize",
            kind: "uups",
        });
        await vault.waitForDeployment();

        // Initial state in V1
        const amount = ethers.parseEther("100");
        await mockToken.mint(user1.address, amount);
        await mockToken.connect(user1).approve(await vault.getAddress(), amount);
        await vault.connect(user1).deposit(amount);
    });

    it("should preserve user balances after upgrade", async function () {
        const balanceBefore = await vault.balanceOf(user1.address);

        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        expect(await vault.balanceOf(user1.address)).to.equal(balanceBefore);
    });

    it("should preserve total deposits after upgrade", async function () {
        const totalBefore = await vault.totalDeposits();

        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        expect(await vault.totalDeposits()).to.equal(totalBefore);
    });

    it("should maintain admin access control after upgrade", async function () {
        const adminRole = await vault.DEFAULT_ADMIN_ROLE();
        expect(await vault.hasRole(adminRole, admin.address)).to.be.true;

        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        expect(await vault.hasRole(adminRole, admin.address)).to.be.true;
    });

    it("should allow setting yield rate in V2", async function () {
        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        const newRate = 2000;
        await vault.connect(admin).setYieldRate(newRate);
        expect(await vault.getYieldRate()).to.equal(newRate);
    });

    it("should calculate yield correctly", async function () {
        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        // Fast forward 1 year
        await ethers.provider.send("evm_increaseTime", [365 * 24 * 60 * 60]);
        await ethers.provider.send("evm_mine");

        const userBalance = await vault.balanceOf(user1.address);
        // Yield = (userBalance * yieldRate * timeElapsed) / (365 days * 10000)
        // 365 days elapsed, so Yield = userBalance * 1000 / 10000 = userBalance * 0.1
        const expectedYield = (userBalance * BigInt(yieldRate)) / 10000n;

        // We check getUserYield. Due to small block time differences, we check roughly.
        const actualYield = await vault.getUserYield(user1.address);
        expect(actualYield).to.be.closeTo(expectedYield, ethers.parseEther("0.0001"));
    });

    it("should prevent non-admin from setting yield rate", async function () {
        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        await expect(vault.connect(user1).setYieldRate(2000)).to.be.reverted;
    });

    it("should allow pausing deposits in V2", async function () {
        // Upgrade
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        // In initializeV2, we grant PAUSER_ROLE to msg.sender (which is admin here)
        await vault.connect(admin).pauseDeposits();
        expect(await vault.isDepositsPaused()).to.be.true;

        const amount = ethers.parseEther("10");
        await expect(vault.connect(user1).deposit(amount)).to.be.reverted;
    });
});
