# Orientação para desenvolvimento

Use Node 22, Hardhat 2, TypeScript, Solidity 0.8.28 e OpenZeppelin 5. Os contratos ficam em contracts, os procedimentos operacionais em scripts e os testes em test.

Rode npm ci, npm run compile, npm test e npm run export:abi. Mantenha todos os valores de ETH em wei. Confira as permissões e o ID da rede também nos contratos. Preserve a atomicidade dos dois pagamentos, o bloqueio das transferências e as retiradas durante a pausa. Mantenha .env fora do Git. O frontend recebe apenas ABIs e manifestos públicos.

Abra uma branch feature/ ou fix/ com commits convencionais. Publique a mudança neste repositório antes de atualizar o gitlink na raiz. Testes devem cobrir o fluxo bem-sucedido e as rejeições que protegem os direitos do comprador.
