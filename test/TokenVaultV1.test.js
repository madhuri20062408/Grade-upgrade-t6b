const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("TokenVaultV1", function () {
    let TokenVaultV1;
    let vault;
    let mockToken;
    let owner;
    let admin;
    let user1;
    const depositFee = 500; // 5%

    beforeEach(async function () {
        [owner, admin, user1] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        mockToken = await MockERC20.deploy("Test Token", "TEST");
        await mockToken.waitForDeployment();

        TokenVaultV1 = await ethers.getContractFactory("TokenVaultV1");
        vault = await upgrades.deployProxy(TokenVaultV1, [await mockToken.getAddress(), admin.address, depositFee], {
            initializer: "initialize",
            kind: "uups",
        });
        await vault.waitForDeployment();
    });

    it("should initialize with correct parameters", async function () {
        expect(await vault.token()).to.equal(await mockToken.getAddress());
        expect(await vault.depositFee()).to.equal(depositFee);
        expect(await vault.hasRole(await vault.DEFAULT_ADMIN_ROLE(), admin.address)).to.be.true;
        expect(await vault.hasRole(await vault.UPGRADER_ROLE(), admin.address)).to.be.true;
    });

    it("should allow deposits and update balances", async function () {
        const amount = ethers.parseEther("100");
        await mockToken.mint(user1.address, amount);
        await mockToken.connect(user1).approve(await vault.getAddress(), amount);

        await vault.connect(user1).deposit(amount);

        const fee = (amount * BigInt(depositFee)) / 10000n;
        const expectedBalance = amount - fee;

        expect(await vault.balanceOf(user1.address)).to.equal(expectedBalance);
        expect(await vault.totalDeposits()).to.equal(expectedBalance);
    });

    it("should deduct deposit fee correctly", async function () {
        const amount = 1000n;
        await mockToken.mint(user1.address, amount);
        await mockToken.connect(user1).approve(await vault.getAddress(), amount);

        await vault.connect(user1).deposit(amount);

        const fee = (amount * BigInt(depositFee)) / 10000n; // 1000 * 500 / 10000 = 50
        expect(fee).to.equal(50n);
        expect(await vault.balanceOf(user1.address)).to.equal(950n);
    });

    it("should allow withdrawals and update balances", async function () {
        const amount = ethers.parseEther("100");
        await mockToken.mint(user1.address, amount);
        await mockToken.connect(user1).approve(await vault.getAddress(), amount);
        await vault.connect(user1).deposit(amount);

        const balance = await vault.balanceOf(user1.address);
        await vault.connect(user1).withdraw(balance);

        expect(await vault.balanceOf(user1.address)).to.equal(0n);
        expect(await vault.totalDeposits()).to.equal(0n);
        expect(await mockToken.balanceOf(user1.address)).to.equal(balance);
    });

    it("should prevent withdrawal of more than balance", async function () {
        const amount = ethers.parseEther("100");
        await mockToken.mint(user1.address, amount);
        await mockToken.connect(user1).approve(await vault.getAddress(), amount);
        await vault.connect(user1).deposit(amount);

        const balance = await vault.balanceOf(user1.address);
        await expect(vault.connect(user1).withdraw(balance + 1n)).to.be.revertedWith("Insufficient balance");
    });

    it("should prevent reinitialization", async function () {
        await expect(
            vault.initialize(await mockToken.getAddress(), admin.address, depositFee)
        ).to.be.revertedWithCustomError(vault, "InvalidInitialization");
    });
});
