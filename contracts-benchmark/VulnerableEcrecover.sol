// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract VulnerableEcrecover {
    address public owner;

    function authorize(bytes32 hash, uint8 v, bytes32 r, bytes32 s) external view returns (bool) {
        address recovered = ecrecover(hash, v, r, s);
        return recovered == owner;
    }

    function adminOnly() external view returns (bool) {
        require(tx.origin == owner, "Not owner");
        return true;
    }

    function setSigner(address newSigner) external {
        owner = newSigner;
    }
}
