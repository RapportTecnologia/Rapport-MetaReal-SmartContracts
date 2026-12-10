# Rapport MetaReal · Smart contracts

Laboratório Solidity da Rapport Tecnologia e Inovação para o MVP idealizado por Carlos Delfino Carvalho Pinheiro. O conjunto implementa compra de lotes fictícios e contratação de projetos com ETH de desenvolvimento ou de teste.

## Executar

Com Node.js 22 LTS e npm, execute `npm ci`, `npm run compile` e `npm test`. O Hardhat usa o pacote npm solc 0.8.28 fixado no lock. Para uma cadeia persistente, mantenha `npm run node` em um terminal. Em outro execute `npm run deploy:local` e `npm run seed:local`. O seed pode ser repetido. O ID da rede é 31337.

O administrador é a conta local de índice 0, a tesouraria ocupa o índice 1, o comprador usa o índice 2 e as três construtoras usam os índices 3 a 5. O seed atribui BUILDER_ROLE e cadastra 40 IDs únicos. Use carteiras exclusivas de desenvolvimento.

## Compra e contratação

1. A administração registra um lote com preço em wei e URI pública.
2. O comprador chama `buyLot` com o valor exato. O marketplace marca a venda, credita a tesouraria e chama o Land NFT na mesma transação.
3. O titular solicita propostas com o hash Keccak-256 do arquivo canônico. Um pedido posterior encerra o anterior.
4. Uma carteira com BUILDER_ROLE informa valor em wei, orçamento em centavos de BRL, dias, instante de expiração Unix em segundos e URI do certificado.
5. O titular chama `acceptQuote`. O Project NFT usa o ID da proposta e preserva o hash, o lote, a construtora, o valor e a data. Apenas uma contratação pode ser aceita por lote.
6. O beneficiário chama `withdraw` para receber o crédito acumulado. A retirada segue disponível durante a pausa.

AccessControl protege os papéis. Os certificados ERC-721 restringem mudanças de titular na função `_update` do OpenZeppelin 5. A emissão usa `_safeMint`. Um revert do receptor ou da emissão desfaz os efeitos e os créditos. A emissão de `Transfer` é parte do padrão ERC-721. Eventos do marketplace identificam os pedidos, propostas e pagamentos.

## Sepolia e artefatos

Copie `.env.example` para `.env` e informe RPC, chave exclusiva da conta de teste, tesouraria, endereços de construtoras separados por vírgula e URI HTTPS permanente terminada em barra. Rode `npm run deploy:sepolia`, verifique recibos e endereços e execute `npm run seed:sepolia`. Os scripts conferem a rede, o bytecode e os emissores antes de salvar o manifesto. Um novo deploy cria um conjunto novo de contratos. O seed preserva lotes e papéis já existentes.

`npm run export:abi` gera as interfaces públicas em `abi/`. O superprojeto sincroniza esses arquivos e os manifestos com o frontend. Um nó Hardhat reiniciado requer nova implantação e sincronização.

## Limites

Os certificados representam atividades demonstrativas. Os contratos são imutáveis, autorizados em 31337 e 11155111 e carecem de auditoria independente. O beneficiário pode retirar o valor imediatamente após a operação. A entrega de uma obra física está fora desse modelo.
