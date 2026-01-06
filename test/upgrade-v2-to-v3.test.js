const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("TokenVault Upgrade V2 to V3", function () {
    let TokenVaultV1, TokenVaultV2, TokenVaultV3;
    let vault;
    let mockToken;
    let owner, admin, user1, user2;
    const depositFee = 500; // 5%
    const yieldRate = 1000; // 10%
    const withdrawalDelay = 3600; // 1 hour

    beforeEach(async function () {
        [owner, admin, user1, user2] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        mockToken = await MockERC20.deploy("Test Token", "TEST");
        await mockToken.waitForDeployment();

        TokenVaultV1 = await ethers.getContractFactory("TokenVaultV1");
        TokenVaultV2 = await ethers.getContractFactory("TokenVaultV2", admin);
        TokenVaultV3 = await ethers.getContractFactory("TokenVaultV3", admin);

        vault = await upgrades.deployProxy(TokenVaultV1, [await mockToken.getAddress(), admin.address, depositFee], {
            initializer: "initialize",
            kind: "uups",
        });
        await vault.waitForDeployment();

        // Upgrade to V2
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [yieldRate] }
        });

        // Initial state in V2
        const amount = ethers.parseEther("100");
        await mockToken.mint(user1.address, amount);
        await mockToken.connect(user1).approve(await vault.getAddress(), amount);
        await vault.connect(user1).deposit(amount);
    });

    it("should preserve all V2 state after upgrade", async function () {
        const yieldRateBefore = await vault.yieldRate();
        const balanceBefore = await vault.balanceOf(user1.address);

        // Upgrade to V3
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV3, {
            call: { fn: "initializeV3", args: [withdrawalDelay] }
        });

        expect(await vault.yieldRate()).to.equal(yieldRateBefore);
        expect(await vault.balanceOf(user1.address)).to.equal(balanceBefore);
    });

    it("should allow setting withdrawal delay", async function () {
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV3, {
            call: { fn: "initializeV3", args: [withdrawalDelay] }
        });

        const newDelay = 7200;
        await vault.connect(admin).setWithdrawalDelay(newDelay);
        expect(await vault.getWithdrawalDelay()).to.equal(newDelay);
    });

    it("should handle withdrawal requests correctly", async function () {
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV3, {
            call: { fn: "initializeV3", args: [withdrawalDelay] }
        });

        const amount = ethers.parseEther("10");
        await vault.connect(user1).requestWithdrawal(amount);

        const [reqAmount, reqTime] = await vault.getWithdrawalRequest(user1.address);
        expect(reqAmount).to.equal(amount);
        expect(reqTime).to.be.gt(0);
    });

    it("should enforce withdrawal delay", async function () {
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV3, {
            call: { fn: "initializeV3", args: [withdrawalDelay] }
        });

        const amount = ethers.parseEther("10");
        await vault.connect(user1).requestWithdrawal(amount);

        // Try executing immediately
        await expect(vault.connect(user1).executeWithdrawal()).to.be.revertedWith("Delay not passed");

        // Fast forward 30 mins
        await ethers.provider.send("evm_increaseTime", [1800]);
        await expect(vault.connect(user1).executeWithdrawal()).to.be.revertedWith("Delay not passed");

        // Fast forward another 31 mins
        await ethers.provider.send("evm_increaseTime", [1860]);
        await vault.connect(user1).executeWithdrawal();

        expect(await vault.balanceOf(user1.address)).to.equal(ethers.parseEther("85")); // 95 - 10
    });

    it("should allow emergency withdrawals", async function () {
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV3, {
            call: { fn: "initializeV3", args: [withdrawalDelay] }
        });

        const balanceBefore = await vault.balanceOf(user1.address);
        const tokenBalanceBefore = await mockToken.balanceOf(user1.address);

        await vault.connect(user1).emergencyWithdraw();

        expect(await vault.balanceOf(user1.address)).to.equal(0);
        expect(await mockToken.balanceOf(user1.address)).to.equal(tokenBalanceBefore + balanceBefore);
    });

    it("should prevent premature withdrawal execution", async function () {
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV3, {
            call: { fn: "initializeV3", args: [withdrawalDelay] }
        });

        const amount = ethers.parseEther("10");
        await vault.connect(user1).requestWithdrawal(amount);

        // Fast forward 30 mins
        await ethers.provider.send("evm_increaseTime", [1800]);
        await expect(vault.connect(user1).executeWithdrawal()).to.be.revertedWith("Delay not passed");
    });
});
