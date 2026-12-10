import { artifacts } from "hardhat";
import fs from "node:fs";
import path from "node:path";
import { names } from "./common";
async function main() {
  for (const name of names) {
    const artifact = await artifacts.readArtifact(name);
    fs.writeFileSync(
      path.join(__dirname, "..", "abi", name + ".json"),
      JSON.stringify(artifact.abi, null, 2) + "\n",
    );
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
