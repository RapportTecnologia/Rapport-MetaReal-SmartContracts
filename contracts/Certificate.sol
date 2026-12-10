// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @notice Base dos certificados demonstrativos. A única mudança de titularidade permitida é a emissão.
abstract contract Certificate is ERC721URIStorage, AccessControl, Pausable {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    error NonTransferable();
    error InvalidSetup();

    constructor(string memory name_, string memory symbol_, address admin) ERC721(name_, symbol_) {
        if (admin == address(0) || (block.chainid != 31337 && block.chainid != 11155111)) revert InvalidSetup();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    /// @notice Suspende ou retoma novas emissões.
    function setPaused(bool value) external onlyRole(PAUSER_ROLE) { if (value) _pause(); else _unpause(); }

    function _issue(address buyer, uint256 id, string calldata uri) internal {
        _safeMint(buyer, id);
        _setTokenURI(id, uri);
    }

    function _update(address to, uint256 id, address auth) internal override whenNotPaused returns (address) {
        if (_ownerOf(id) != address(0) || to == address(0)) revert NonTransferable();
        return super._update(to, id, auth);
    }

    function supportsInterface(bytes4 id) public view override(ERC721URIStorage, AccessControl) returns (bool) {
        return super.supportsInterface(id);
    }
}
