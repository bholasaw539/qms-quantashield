// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract QmsHazards {
    function getRandom() external view returns (uint256) {
        return block.prevrandao;
    }

    function getBlobFee() external view returns (uint256) {
        return block.blobbasefee;
    }

    function isMainnet() external view returns (bool) {
        return block.chainid == 1;
    }
}
