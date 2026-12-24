// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

contract SimpleProxy {
    address public impl;

    fallback() external payable {
        address target = impl;
        (bool ok, ) = target.delegatecall(msg.data);
        require(ok, "Delegatecall failed");
    }
}
