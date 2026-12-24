// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ISchemeVerifier {
    function verify(bytes32 digest, bytes calldata signature) external view returns (bool);
}

contract PluggableVerifier {
    ISchemeVerifier public signatureVerifier;

    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4) {
        if (signatureVerifier.verify(hash, signature)) {
            return 0x1626ba7e;
        }
        return 0xffffffff;
    }
}
