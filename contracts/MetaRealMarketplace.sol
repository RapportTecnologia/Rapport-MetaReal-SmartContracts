// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MetaRealLandNFT} from "./MetaRealLandNFT.sol";
import {MetaRealProjectNFT} from "./MetaRealProjectNFT.sol";

/// @notice Marketplace educacional para Hardhat e Sepolia. BRL e wei têm tabelas de preços independentes.
contract MetaRealMarketplace is AccessControl, Pausable, ReentrancyGuard {
    bytes32 public constant LAND_MANAGER_ROLE = keccak256("LAND_MANAGER_ROLE");
    bytes32 public constant BUILDER_ROLE = keccak256("BUILDER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    MetaRealLandNFT public immutable landNFT;
    MetaRealProjectNFT public immutable projectNFT;
    address public immutable treasury;

    struct Lot { uint256 price; bool active; address buyer; string uri; }
    struct Request { uint256 lotId; address buyer; bytes32 designHash; bool open; }
    struct Quote { uint256 requestId; address builder; uint256 price; uint64 validUntil; uint64 cents; uint16 daysToBuild; bool rejected; string uri; }
    mapping(uint256 => Lot) public lots;
    uint256[] public lotIds;
    mapping(uint256 => Request) public requests;
    mapping(uint256 => Quote) public quotes;
    mapping(uint256 lotId => uint256) public currentRequest;
    mapping(uint256 lotId => uint256) public acceptedQuote;
    mapping(uint256 requestId => mapping(address => bool)) public hasQuoted;
    mapping(address => uint256) public credits;
    uint256 public totalCredits;
    uint256 public requestCount;
    uint256 public quoteCount;

    error InvalidInput();
    error Unavailable();
    error WrongPayment();
    error NotBuyer();
    error TransferFailed();

    event LandRegistered(uint256 indexed lotId, uint256 price);
    event LandUpdated(uint256 indexed lotId, uint256 price, bool active);
    event LandPurchased(uint256 indexed lotId, address indexed buyer, uint256 price);
    event QuoteRequested(uint256 indexed requestId, uint256 indexed lotId, address indexed buyer, bytes32 designHash);
    event QuoteSubmitted(uint256 indexed quoteId, uint256 indexed requestId, address indexed builder, uint256 price, uint64 validUntil);
    event QuoteAccepted(uint256 indexed quoteId, address indexed buyer, uint256 price);
    event QuoteRejected(uint256 indexed quoteId);
    event RequestCancelled(uint256 indexed requestId);
    event FundsWithdrawn(address indexed recipient, uint256 amount);

    constructor(address admin, address treasury_, MetaRealLandNFT land, MetaRealProjectNFT project) {
        if ((block.chainid != 31337 && block.chainid != 11155111) || admin == address(0) || treasury_ == address(0)
            || address(land).code.length == 0 || address(project).code.length == 0) revert InvalidInput();
        treasury = treasury_; landNFT = land; projectNFT = project;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(LAND_MANAGER_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    function lotCount() external view returns (uint256) { return lotIds.length; }
    function setPaused(bool value) external onlyRole(PAUSER_ROLE) { if (value) _pause(); else _unpause(); }

    /// @notice Cada lote só pode ser registrado uma vez e precisa de uma URI persistente.
    function registerLot(uint256 id, uint256 price, string calldata uri) external onlyRole(LAND_MANAGER_ROLE) whenNotPaused {
        if (id == 0 || price == 0 || bytes(uri).length == 0 || lots[id].price != 0) revert InvalidInput();
        lots[id] = Lot(price, true, address(0), uri);
        lotIds.push(id);
        emit LandRegistered(id, price);
    }
    function updateLot(uint256 id, uint256 price, bool active) external onlyRole(LAND_MANAGER_ROLE) whenNotPaused {
        Lot storage l = lots[id];
        if (price == 0 || l.price == 0 || l.buyer != address(0)) revert Unavailable();
        l.price = price; l.active = active;
        emit LandUpdated(id, price, active);
    }
    /// @notice Registra o crédito e emite o NFT na mesma transação. O destinatário retira depois.
    function buyLot(uint256 id) external payable whenNotPaused nonReentrant {
        Lot storage l = lots[id];
        if (!l.active || l.buyer != address(0)) revert Unavailable();
        if (msg.value != l.price) revert WrongPayment();
        l.buyer = msg.sender; l.active = false;
        _credit(treasury, msg.value);
        landNFT.mint(msg.sender, id, l.uri);
        emit LandPurchased(id, msg.sender, msg.value);
    }

    /// @notice Um pedido novo substitui o pedido anterior do lote e invalida suas propostas.
    function requestQuote(uint256 id, bytes32 designHash) external whenNotPaused {
        if (lots[id].buyer != msg.sender) revert NotBuyer();
        if (designHash == bytes32(0) || acceptedQuote[id] != 0) revert Unavailable();
        uint256 previous = currentRequest[id];
        if (requests[previous].open) { requests[previous].open = false; emit RequestCancelled(previous); }
        uint256 n = ++requestCount;
        requests[n] = Request(id, msg.sender, designHash, true);
        currentRequest[id] = n;
        emit QuoteRequested(n, id, msg.sender, designHash);
    }

    /// @notice O construtor informa valor, prazo, validade e orçamento ilustrativo em centavos.
    function submitQuote(uint256 id, uint256 price, uint64 validUntil, uint64 cents, uint16 daysToBuild,
        string calldata uri) external onlyRole(BUILDER_ROLE) whenNotPaused {
        if (!requests[id].open || hasQuoted[id][msg.sender] || price == 0 || validUntil <= block.timestamp
            || cents == 0 || daysToBuild == 0 || bytes(uri).length == 0) revert InvalidInput();
        hasQuoted[id][msg.sender] = true;
        uint256 n = ++quoteCount;
        quotes[n] = Quote(id, msg.sender, price, validUntil, cents, daysToBuild, false, uri);
        emit QuoteSubmitted(n, id, msg.sender, price, validUntil);
    }

    /// @notice O aceite encerra todas as outras propostas para o lote.
    function acceptQuote(uint256 id) external payable whenNotPaused nonReentrant {
        Quote storage q = quotes[id]; Request storage r = requests[q.requestId];
        if (r.buyer != msg.sender || lots[r.lotId].buyer != msg.sender) revert NotBuyer();
        if (!r.open || q.rejected || block.timestamp >= q.validUntil || acceptedQuote[r.lotId] != 0) revert Unavailable();
        if (msg.value != q.price) revert WrongPayment();
        r.open = false; acceptedQuote[r.lotId] = id;
        _credit(q.builder, msg.value);
        projectNFT.mint(msg.sender, id, r.lotId, r.designHash, q.builder, msg.value, q.uri);
        emit QuoteAccepted(id, msg.sender, msg.value);
    }

    function rejectQuote(uint256 id) external whenNotPaused {
        Quote storage q = quotes[id];
        Request storage r = requests[q.requestId];
        if (r.buyer != msg.sender) revert NotBuyer();
        if (!r.open || q.rejected) revert Unavailable();
        q.rejected = true; emit QuoteRejected(id);
    }

    function cancelRequest(uint256 id) external whenNotPaused {
        Request storage r = requests[id];
        if (r.buyer != msg.sender) revert NotBuyer();
        if (!r.open) revert Unavailable();
        r.open = false; emit RequestCancelled(id);
    }

    function _credit(address recipient, uint256 amount) private {
        credits[recipient] += amount; totalCredits += amount;
    }

    /// @notice Retira somente o crédito do chamador, inclusive durante a pausa.
    function withdraw() external nonReentrant {
        uint256 amount = credits[msg.sender];
        if (amount == 0) revert Unavailable();
        credits[msg.sender] = 0; totalCredits -= amount;
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit FundsWithdrawn(msg.sender, amount);
    }
}
