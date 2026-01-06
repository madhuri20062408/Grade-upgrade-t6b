const { ethers, upgrades } = require("hardhat");

async function main() {
    const proxyAddress = "REPLACE_WITH_PROXY_ADDRESS";
    const TokenVaultV2 = await ethers.getContractFactory("TokenVaultV2");

    console.log("Upgrading to TokenVaultV2...");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, TokenVaultV2, {
        call: { fn: "initializeV2", args: [100] }, // 1% yield rate
    });
    await upgraded.waitForDeployment();

    console.log("TokenVault upgraded to V2");
    console.log("Implementation address:", await upgrades.erc1967.getImplementationAddress(proxyAddress));
}

if (require.main === module) {
    main().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
