import assert from "node:assert/strict";
import { ethers, network, artifacts } from "hardhat";
import { Contract, Signer } from "ethers";
const hash = ethers.keccak256(ethers.toUtf8Bytes('{"schema":1}'));
describe("Ciclo comercial MetaReal", function () {
  let land: Contract, project: Contract, m: Contract;
  let admin: any, treasury: any, buyer: any, builder: any, other: any;
  const pay = 1000n;
  const as = (who: Signer) => m.connect(who) as Contract;
  const buy = () => as(buyer).buyLot(1, { value: pay });
  const expire = async () =>
    (await ethers.provider.getBlock("latest"))!.timestamp + 3600;
  async function quote(who = builder) {
    return as(who).submitQuote(
      1,
      2000,
      await expire(),
      9000000,
      150,
      "https://exemplo.test/project.json",
    );
  }
  async function setupQuote() {
    await buy();
    await as(buyer).requestQuote(1, hash);
    await quote();
  }
  beforeEach(async () => {
    [admin, treasury, buyer, builder, other] = await ethers.getSigners();
    land = await ethers.deployContract("MetaRealLandNFT", [admin.address]);
    project = await ethers.deployContract("MetaRealProjectNFT", [
      admin.address,
    ]);
    m = await ethers.deployContract("MetaRealMarketplace", [
      admin.address,
      treasury.address,
      land.target,
      project.target,
    ]);
    for (const n of [land, project])
      await n.grantRole(await n.MINTER_ROLE(), m.target);
    await m.grantRole(await m.BUILDER_ROLE(), builder.address);
    await m.registerLot(1, pay, "https://exemplo.test/lot-1.json");
  });
  it("cadastra uma vez e exige administrador ou gestor", async () => {
    assert.equal(await m.lotCount(), 1n);
    await assert.rejects(as(other).registerLot(2, 100, "x"));
    await assert.rejects(m.registerLot(1, 1, "x"));
    await assert.rejects(m.registerLot(0, 1, "x"));
    await assert.rejects(m.updateLot(2, 1, true));
    await m.updateLot(1, 20, false);
    await assert.rejects(buy());
  });
  it("emite Land NFT e contabiliza exatamente o valor", async () => {
    await assert.rejects(as(buyer).buyLot(1, { value: pay + 1n }));
    await buy();
    assert.equal(await land.ownerOf(1), buyer.address);
    assert.equal(await m.credits(treasury.address), pay);
    assert.equal(await land.tokenURI(1), "https://exemplo.test/lot-1.json");
    await assert.rejects(as(other).buyLot(1, { value: pay }));
    await assert.rejects(m.updateLot(1, 2, true));
    await assert.rejects(
      (land.connect(other) as Contract).mint(other.address, 2, "x"),
    );
  });
  it("ordena compras concorrentes e apenas uma recebe NFT", async () => {
    await network.provider.send("evm_setAutomine", [false]);
    try {
      const a = await as(buyer).buyLot(1, { value: pay, gasLimit: 400000 });
      const b = await as(other).buyLot(1, { value: pay, gasLimit: 400000 });
      await network.provider.send("evm_mine");
      const receipts = await Promise.all(
        [a.hash, b.hash].map((h) => ethers.provider.getTransactionReceipt(h)),
      );
      assert.deepEqual(receipts.map((r) => r!.status).sort(), [0, 1]);
      assert.equal(await m.totalCredits(), pay);
    } finally {
      await network.provider.send("evm_setAutomine", [true]);
    }
  });
  it("restringe pedidos ao comprador e propostas ao construtor", async () => {
    await buy();
    await assert.rejects(as(other).requestQuote(1, hash));
    await as(buyer).requestQuote(1, hash);
    await assert.rejects(quote(other));
    await quote();
    await assert.rejects(quote());
  });
  it("aceita uma proposta, grava projeto, fecha as concorrentes e permite retirada", async () => {
    await setupQuote();
    await m.grantRole(await m.BUILDER_ROLE(), other.address);
    await quote(other);
    await assert.rejects(as(other).acceptQuote(1, { value: 2000 }));
    await assert.rejects(as(buyer).acceptQuote(1, { value: 1999 }));
    await as(buyer).acceptQuote(1, { value: 2000 });
    assert.equal(await project.ownerOf(1), buyer.address);
    const record = await project.projects(1);
    assert.equal(record.designHash, hash);
    assert.equal(record.lotId, 1n);
    assert.equal(record.builder, builder.address);
    assert.equal(record.priceWei, 2000n);
    for (const id of [1, 2])
      await assert.rejects(as(buyer).acceptQuote(id, { value: 2000 }));
    await assert.rejects(as(buyer).requestQuote(1, hash));
    assert.equal(await m.credits(builder.address), 2000n);
    assert.equal(
      await ethers.provider.getBalance(m.target),
      await m.totalCredits(),
    );
    await m.setPaused(true);
    await as(builder).withdraw();
    assert.equal(await m.credits(builder.address), 0n);
    await assert.rejects(as(builder).withdraw());
    await assert.rejects(as(other).withdraw());
    assert.equal(await ethers.provider.getBalance(m.target), pay);
  });
  it("aplica expiração ao instante limite", async () => {
    await setupQuote();
    const q = await m.quotes(1);
    await network.provider.send("evm_setNextBlockTimestamp", [
      Number(q.validUntil),
    ]);
    await network.provider.send("evm_mine");
    await assert.rejects(as(buyer).acceptQuote(1, { value: 2000 }));
  });
  it("invalida propostas recusadas, canceladas e substituídas", async () => {
    await setupQuote();
    await as(buyer).rejectQuote(1);
    await assert.rejects(as(buyer).acceptQuote(1, { value: 2000 }));
    await as(buyer).requestQuote(1, hash);
    assert.equal((await m.requests(1)).open, false);
    await as(buyer).cancelRequest(2);
    assert.equal((await m.requests(2)).open, false);
  });
  it("proíbe transferência de ambos os certificados", async () => {
    await setupQuote();
    await as(buyer).acceptQuote(1, { value: 2000 });
    for (const n of [land, project])
      await assert.rejects(
        (n.connect(buyer) as Contract).transferFrom(
          buyer.address,
          other.address,
          1,
        ),
      );
  });
  it("preserva atomicidade se uma emissão falhar", async () => {
    await land.setPaused(true);
    await assert.rejects(buy());
    assert.equal((await m.lots(1)).buyer, ethers.ZeroAddress);
    assert.equal(await m.totalCredits(), 0n);
    await land.setPaused(false);
    await setupQuote();
    await project.setPaused(true);
    await assert.rejects(as(buyer).acceptQuote(1, { value: 2000 }));
    assert.equal((await m.requests(1)).open, true);
    assert.equal(await m.acceptedQuote(1), 0n);
    assert.equal(await m.credits(builder.address), 0n);
  });
  it("restringe pausa e permite retomada; rejeita pagamento direto", async () => {
    await assert.rejects(as(other).setPaused(true));
    await m.setPaused(true);
    await assert.rejects(buy());
    await m.setPaused(false);
    await buy();
    await assert.rejects(admin.sendTransaction({ to: m.target, value: 1 }));
  });
  it("verifica nos artefatos compilados a guarda nonReentrant nos pontos de interação", async () => {
    const info = await artifacts.getBuildInfo(
      "contracts/MetaRealMarketplace.sol:MetaRealMarketplace",
    );
    const tree: any =
      info!.output.sources["contracts/MetaRealMarketplace.sol"].ast;
    const contract = tree.nodes.find(
      (n: any) => n.name === "MetaRealMarketplace",
    );
    for (const name of ["buyLot", "acceptQuote", "withdraw"]) {
      const fn = contract.nodes.find((n: any) => n.name === name);
      assert.ok(
        fn.modifiers.some((x: any) => x.modifierName.name === "nonReentrant"),
      );
    }
  });
});
