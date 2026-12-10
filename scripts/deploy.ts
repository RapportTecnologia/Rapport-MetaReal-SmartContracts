import { ethers } from "hardhat";
import { target, writeManifest } from "./common";
async function main() {
  const network = await target();
  const [admin, localTreasury] = await ethers.getSigners();
  if (!admin) throw Error("Configure uma conta de teste autorizada.");
  const treasury =
    network === "local" ? localTreasury.address : process.env.TREASURY_ADDRESS;
  if (!treasury || !ethers.isAddress(treasury))
    throw Error("Defina TREASURY_ADDRESS.");
  const land = await ethers.deployContract("MetaRealLandNFT", [admin.address]);
  await land.waitForDeployment();
  const project = await ethers.deployContract("MetaRealProjectNFT", [
    admin.address,
  ]);
  await project.waitForDeployment();
  const market = await ethers.deployContract("MetaRealMarketplace", [
    admin.address,
    treasury,
    land.target,
    project.target,
  ]);
  await market.waitForDeployment();
  for (const nft of [land, project]) {
    await (await nft.grantRole(await nft.MINTER_ROLE(), market.target)).wait();
    if (!(await nft.hasRole(await nft.MINTER_ROLE(), market.target)))
      throw Error("Emissor inválido.");
  }
  const receipt = await land.deploymentTransaction()!.wait();
  const contracts = {
    MetaRealLandNFT: String(land.target),
    MetaRealProjectNFT: String(project.target),
    MetaRealMarketplace: String(market.target),
  };
  for (const a of Object.values(contracts))
    if ((await ethers.provider.getCode(a)) === "0x")
      throw Error("Bytecode ausente.");
  const result = {
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    network,
    version: "0.1.0",
    deploymentBlock: receipt!.blockNumber,
    contracts,
    transactions: [land, project, market].map(
      (c) => c.deploymentTransaction()!.hash,
    ),
    treasury,
  };
  writeManifest(network, result);
  console.log(JSON.stringify(result, null, 2));
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
