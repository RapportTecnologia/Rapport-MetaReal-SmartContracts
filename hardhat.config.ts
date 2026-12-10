import "dotenv/config";
import "@nomicfoundation/hardhat-ethers";
import { HardhatUserConfig, subtask } from "hardhat/config";
import { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } from "hardhat/builtin-tasks/task-names";

// Usar o compilador fixado no lock também em CI e em ambientes sem o cache do Hardhat.
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(
  async ({ solcVersion }, _, next) => {
    if (solcVersion !== "0.8.28") return next();
    return {
      compilerPath: require.resolve("solc/soljson.js"),
      isSolcJs: true,
      version: solcVersion,
      longVersion: require("solc").version(),
    };
  },
);
const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" },
  },
  networks: {
    hardhat: { chainId: 31337, hardfork: "cancun" },
    localhost: { url: "http://127.0.0.1:8545", chainId: 31337, gas: "auto" },
    ...(process.env.SEPOLIA_RPC_URL
      ? {
          sepolia: {
            url: process.env.SEPOLIA_RPC_URL,
            chainId: 11155111,
            accounts: process.env.SEPOLIA_PRIVATE_KEY
              ? [process.env.SEPOLIA_PRIVATE_KEY]
              : [],
          },
        }
      : {}),
  },
};
export default config;
