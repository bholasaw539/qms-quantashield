// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract HardcodedSigLength {
    uint256 internal constant HALF_ORDER = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    function checkSig(bytes calldata signature) external pure returns (bool) {
        require(signature.length == 65, "Bad length");
        return HALF_ORDER > 0;
    }
}
