// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * This contract mentions ecrecover, secp256k1, tx.origin, block.prevrandao,
 * and ML-DSA-44 ONLY inside comments and string literals.
 * An AST-based scanner MUST report zero findings!
 */
contract CommentedFalsePositive {
    string public constant NOTE = "Avoid raw ecrecover and block.prevrandao on QMS";

    // ecrecover(digest, v, r, s);
    // require(tx.origin == msg.sender);
    // block.blobbasefee;
    function getNote() external pure returns (string memory) {
        return NOTE;
    }
}
