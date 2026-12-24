// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

contract StandardPermitToken is EIP712 {
    mapping(address => uint256) public nonces;

    constructor() EIP712("StandardPermitToken", "1") {}

    function verifyPermit(bytes32 digest, bytes calldata signature, uint256 deadline, address expected)
        external
        view
        returns (bool)
    {
        require(block.timestamp <= deadline, "Expired");
        address signer = ECDSA.recover(digest, signature);
        return signer == expected;
    }
}
