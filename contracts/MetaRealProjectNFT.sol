// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Certificate} from "./Certificate.sol";

/// @notice A proposta aceita identifica o certificado. O arquivo do projeto permanece com o titular.
contract MetaRealProjectNFT is Certificate {
    struct Record { uint256 lotId; bytes32 designHash; address builder; uint256 issuedAt; uint256 priceWei; }
    mapping(uint256 quoteId => Record) public projects;
    constructor(address admin) Certificate("MetaReal Architectural Project", "MRPROJECT", admin) {}

    /// @notice Grava a associação antes de chamar o receptor ERC-721. Uma falha reverte a operação inteira.
    function mint(address buyer, uint256 quoteId, uint256 lotId, bytes32 designHash,
        address builder, uint256 priceWei, string calldata uri) external onlyRole(MINTER_ROLE) {
        projects[quoteId] = Record(lotId, designHash, builder, block.timestamp, priceWei);
        _issue(buyer, quoteId, uri);
    }
}
