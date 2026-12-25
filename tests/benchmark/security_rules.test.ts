import { describe, expect, it } from "vitest";
import { analyzeSolidityProject } from "@/lib/analyzer";

describe("v1.1.0 General Solidity Security & Hash Primitive Rules", () => {
  it("detects reentrancy (QS-SEC-001), unchecked call (QS-SEC-002), delegatecall (QS-SEC-003), and selfdestruct (QS-SEC-005)", () => {
    const code = `
      pragma solidity ^0.8.20;
      contract Risky {
        mapping(address => uint256) public balances;
        function withdraw() external {
          uint256 amt = balances[msg.sender];
          (bool ok, ) = msg.sender.call{value: amt}("");
          require(ok);
          balances[msg.sender] = 0;
        }
        function fireAndForget(address target) external {
          target.call("");
        }
        function runDelegate(address impl, bytes calldata data) external {
          impl.delegatecall(data);
        }
        function destroy(address payable to) external {
          selfdestruct(to);
        }
      }
    `;
    const res = analyzeSolidityProject([{ path: "Risky.sol", content: code }]);
    const ids = new Set(res.findings.map((f) => f.ruleId));
    expect(ids.has("QS-SEC-001")).toBe(true);
    expect(ids.has("QS-SEC-002")).toBe(true);
    expect(ids.has("QS-SEC-003")).toBe(true);
    expect(ids.has("QS-SEC-005")).toBe(true);
  });

  it("detects unchecked arithmetic (QS-SEC-004), loop DoS (QS-SEC-006), oracle spot reserves (QS-SEC-007), and unprotected setter", () => {
    const code = `
      pragma solidity ^0.8.20;
      interface IPair { function getReserves() external view returns (uint112, uint112, uint32); }
      contract MoreRisks {
        address public admin;
        IPair public pair;
        function setAdmin(address a) external { admin = a; }
        function math(uint256 x) external pure returns (uint256) { unchecked { return x + 1; } }
        function airdrop(address payable[] calldata users) external {
          for (uint256 i = 0; i < users.length; i++) { users[i].transfer(1); }
        }
        function getPrice() external view returns (uint256) {
          (uint112 r0, uint112 r1, ) = pair.getReserves();
          return uint256(r1) / uint256(r0);
        }
      }
    `;
    const res = analyzeSolidityProject([{ path: "MoreRisks.sol", content: code }]);
    const ids = new Set(res.findings.map((f) => f.ruleId));
    expect(ids.has("QS-SEC-004")).toBe(true);
    expect(ids.has("QS-SEC-005")).toBe(true);
    expect(ids.has("QS-SEC-006")).toBe(true);
    expect(ids.has("QS-SEC-007")).toBe(true);
  });

  it("detects single-line unchecked low-level call (QS-SEC-002 regression test)", () => {
    const code = `pragma solidity ^0.8.20; contract OneLine { function poke(address t) external { t.call(""); } }`;
    const res = analyzeSolidityProject([{ path: "OneLine.sol", content: code }]);
    expect(res.findings.some((f) => f.ruleId === "QS-SEC-002")).toBe(true);
  });

  it("detects 256-bit hashes (QS-PQ-005) and legacy ripemd160 (QS-PQ-006)", () => {
    const code = `
      pragma solidity ^0.8.20;
      contract Hashes {
        function h1(bytes memory b) external pure returns (bytes32) { return keccak256(b); }
        function h2(bytes memory b) external pure returns (bytes20) { return ripemd160(b); }
      }
    `;
    const res = analyzeSolidityProject([{ path: "Hashes.sol", content: code }]);
    const ids = new Set(res.findings.map((f) => f.ruleId));
    expect(ids.has("QS-PQ-005")).toBe(true);
    expect(ids.has("QS-PQ-006")).toBe(true);
  });
});
