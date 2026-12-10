import { ethers } from "hardhat";
import fs from "node:fs";
import path from "node:path";

export const names = [
  "MetaRealLandNFT",
  "MetaRealProjectNFT",
  "MetaRealMarketplace",
] as const;
export async function target() {
  const { chainId } = await ethers.provider.getNetwork();
  if (chainId !== 31337n && chainId !== 11155111n)
    throw Error("Rede não autorizada.");
  return chainId === 31337n ? "local" : "sepolia";
}
export function file(network: string) {
  return path.join(__dirname, "..", "deployments", network + ".json");
}
export function writeManifest(network: string, data: unknown) {
  const dest = file(network);
  fs.writeFileSync(dest + ".tmp", JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(dest + ".tmp", dest);
}
