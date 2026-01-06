const { ethers, upgrades } = require("hardhat");

async function main() {
    const proxyAddress = "REPLACE_WITH_PROXY_ADDRESS";
    const TokenVaultV3 = await ethers.getContractFactory("TokenVaultV3");

    console.log("Upgrading to TokenVaultV3...");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, TokenVaultV3, {
        call: { fn: "initializeV3", args: [3600] }, // 1 hour withdrawal delay
    });
    await upgraded.waitForDeployment();

    console.log("TokenVault upgraded to V3");
    console.log("Implementation address:", await upgrades.erc1967.getImplementationAddress(proxyAddress));
}

if (require.main === module) {
    main().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
