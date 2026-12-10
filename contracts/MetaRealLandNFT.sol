// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Certificate} from "./Certificate.sol";

/// @notice Certificado digital de lote fictício. O tokenId coincide com o ID do catálogo.
contract MetaRealLandNFT is Certificate {
    constructor(address admin) Certificate("MetaReal Virtual Land", "MRLAND", admin) {}

    /// @notice O marketplace emite o certificado durante a compra.
    function mint(address buyer, uint256 lotId, string calldata uri) external onlyRole(MINTER_ROLE) {
        _issue(buyer, lotId, uri);
    }
}
