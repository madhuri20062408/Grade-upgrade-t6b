const { ethers, upgrades } = require("hardhat");

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying TokenVaultV1 with account:", deployer.address);

    // Deploy MockERC20 first
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    const token = await MockERC20.deploy("Test Token", "TEST");
    await token.waitForDeployment();
    const tokenAddress = await token.getAddress();
    console.log("MockERC20 deployed to:", tokenAddress);

    const TokenVaultV1 = await ethers.getContractFactory("TokenVaultV1");
    const depositFee = 500; // 5%

    const vault = await upgrades.deployProxy(TokenVaultV1, [tokenAddress, deployer.address, depositFee], {
        initializer: "initialize",
        kind: "uups",
    });
    await vault.waitForDeployment();

    console.log("TokenVaultV1 proxy deployed to:", await vault.getAddress());
    console.log("Implementation address:", await upgrades.erc1967.getImplementationAddress(await vault.getAddress()));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
