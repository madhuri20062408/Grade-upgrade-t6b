const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("TokenVault Security Tests", function () {
    let TokenVaultV1, TokenVaultV2;
    let vault;
    let mockToken;
    let owner, admin, user1;
    const depositFee = 500;

    beforeEach(async function () {
        [owner, admin, user1] = await ethers.getSigners();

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
    });

    it("should prevent unauthorized upgrade", async function () {
        // Attempting to upgrade as non-admin (user1)
        const TokenVaultV2Unauthorized = await ethers.getContractFactory("TokenVaultV2", user1);

        await expect(
            upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2Unauthorized)
        ).to.be.reverted;
    });

    it("should allow upgrade only by account with UPGRADER_ROLE", async function () {
        const upgraderRole = await vault.UPGRADER_ROLE();
        expect(await vault.hasRole(upgraderRole, admin.address)).to.be.true;
        expect(await vault.hasRole(upgraderRole, user1.address)).to.be.false;

        // Upgrade as admin should succeed
        const upgradeTx = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2);
        expect(await upgradeTx.getAddress()).to.equal(await vault.getAddress());
    });

    it("should prevent re-initialization of the same version", async function () {
        await expect(
            vault.initialize(await mockToken.getAddress(), admin.address, depositFee)
        ).to.be.revertedWithCustomError(vault, "InvalidInitialization");
    });

    it("should prevent re-initialization of V2 after it has been initialized", async function () {
        // Upgrade and initialize V2
        vault = await upgrades.upgradeProxy(await vault.getAddress(), TokenVaultV2, {
            call: { fn: "initializeV2", args: [100] }
        });

        // Try calling initializeV2 again
        await expect(
            vault.initializeV2(200)
        ).to.be.revertedWithCustomError(vault, "InvalidInitialization");
    });

    it("should disable direct initialization of implementation contract", async function () {
        const implementationAddress = await upgrades.erc1967.getImplementationAddress(await vault.getAddress());
        const implementation = TokenVaultV1.attach(implementationAddress);

        await expect(
            implementation.initialize(await mockToken.getAddress(), admin.address, depositFee)
        ).to.be.revertedWithCustomError(vault, "InvalidInitialization");
    });
});
