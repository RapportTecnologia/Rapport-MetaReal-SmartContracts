import { ethers } from "hardhat";
import fs from "node:fs";
import { target, file } from "./common";
async function main() {
  const network = await target();
  const manifest = JSON.parse(fs.readFileSync(file(network), "utf8"));
  const market = await ethers.getContractAt(
    "MetaRealMarketplace",
    manifest.contracts.MetaRealMarketplace,
  );
  const accounts = await ethers.getSigners();
  const builders =
    network === "local"
      ? accounts.slice(3, 6).map((a) => a.address)
      : (process.env.BUILDER_ADDRESSES ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
  const base =
    process.env.NFT_METADATA_BASE_URI ||
    (network === "local"
      ? "http://127.0.0.1:5173/Rapport-MetaReal/metadata/"
      : "");
  if (
    !base.endsWith("/") ||
    (network === "sepolia" && !/^https:\/\//.test(base))
  )
    throw Error(
      "Defina NFT_METADATA_BASE_URI com barra final e HTTPS em Sepolia.",
    );
  if (!builders.length || builders.some((a) => !ethers.isAddress(a)))
    throw Error("Informe carteiras válidas de construtoras.");
  for (const builder of builders)
    if (!(await market.hasRole(await market.BUILDER_ROLE(), builder)))
      await (
        await market.grantRole(await market.BUILDER_ROLE(), builder)
      ).wait();
  for (let id = 1; id <= 40; id++) {
    if ((await market.lots(id)).price === 0n)
      await (
        await market.registerLot(
          id,
          BigInt(1 + ((id - 1) % 3)) * 10n ** 15n,
          base + "lot-" + id + ".json",
        )
      ).wait();
  }
  console.log(
    "Catálogo conferido:",
    String(await market.lotCount()),
    "lotes.",
    builders.length,
    "construtoras.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
