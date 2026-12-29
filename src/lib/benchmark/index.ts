import { analyzeSolidityProject } from "@/lib/analyzer";

interface BenchmarkCase {
  name: string;
  intent: string;
  expectedRules: string[];
  forbiddenRules: string[];
  code: string;
}

const BENCHMARK_CASES: BenchmarkCase[] = [
  {
    name: "SafeCounter.sol",
    intent: "Non-crypto contract (must emit 0 false positives)",
    expectedRules: [],
    forbiddenRules: ["QS-CRYPTO-001", "QS-SIG-001", "QS-SEC-001", "QS-QMS-001"],
    code: `pragma solidity ^0.8.20;
contract SafeCounter {
    uint256 public count;
    function inc() external { count += 1; }
}`,
  },
  {
    name: "CommentedFalsePositive.sol",
    intent: "Keywords inside comments/strings only (must emit 0 findings)",
    expectedRules: [],
    forbiddenRules: ["QS-CRYPTO-001", "QS-SIG-004", "QS-QMS-001", "QS-SEC-001"],
    code: `pragma solidity ^0.8.20;
contract CommentedOnly {
    string public constant NOTE = "Avoid ecrecover and block.prevrandao";
    // ecrecover(h, v, r, s);
    // require(tx.origin == msg.sender);
    function note() external pure returns (string memory) { return NOTE; }
}`,
  },
  {
    name: "StandardPermitToken.sol",
    intent: "Standard OZ ECDSA/EIP-712 (must NOT flag high-severity bugs)",
    expectedRules: ["QS-CRYPTO-002", "QS-CRYPTO-006"],
    forbiddenRules: ["QS-SIG-001", "QS-SIG-003", "QS-SIG-004"],
    code: `pragma solidity ^0.8.20;
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
contract StandardPermitToken is EIP712 {
    mapping(address => uint256) public nonces;
    constructor() EIP712("Token", "1") {}
    function ok(bytes32 d, bytes calldata sig, uint256 deadline, address s) external view returns (bool) {
        require(block.timestamp <= deadline);
        return ECDSA.recover(d, sig) == s;
    }
}`,
  },
  {
    name: "VulnerableEcrecover.sol",
    intent: "Classic ECDSA + replay + tx.origin defects",
    expectedRules: ["QS-CRYPTO-001", "QS-SIG-001", "QS-SIG-002", "QS-SIG-003", "QS-SIG-004", "QS-SIG-005", "QS-SEC-005"],
    forbiddenRules: [],
    code: `pragma solidity ^0.8.20;
contract VulnerableEcrecover {
    address public owner;
    function auth(bytes32 h, uint8 v, bytes32 r, bytes32 s) external view returns (bool) {
        return ecrecover(h, v, r, s) == owner;
    }
    function admin() external view returns (bool) { require(tx.origin == owner); return true; }
    function setSigner(address n) external { owner = n; }
}`,
  },
  {
    name: "QmsHazards.sol",
    intent: "Verified QMS v1 execution-layer quirks",
    expectedRules: ["QS-QMS-001", "QS-QMS-002", "QS-QMS-003"],
    forbiddenRules: [],
    code: `pragma solidity ^0.8.20;
contract QmsHazards {
    function rnd() external view returns (uint256) { return block.prevrandao; }
    function blob() external view returns (uint256) { return block.blobbasefee; }
    function main() external view returns (bool) { return block.chainid == 1; }
}`,
  },
  {
    name: "ReentrancyOracleVault.sol",
    intent: "v1.1.0 security & legacy hash rules (including single-line unchecked call)",
    expectedRules: ["QS-SEC-001", "QS-SEC-002", "QS-SEC-003", "QS-SEC-005", "QS-SEC-007", "QS-PQ-006"],
    forbiddenRules: [],
    code: `pragma solidity ^0.8.20;
interface IPair { function getReserves() external view returns (uint112, uint112, uint32); }
contract ReentrancyOracleVault {
    mapping(address => uint256) public balances;
    IPair public pair;
    function withdraw() external {
        (bool ok, ) = msg.sender.call{value: balances[msg.sender]}("");
        require(ok);
        balances[msg.sender] = 0;
    }
    function poke(address t) external { t.call(""); }
    function runD(address impl, bytes calldata d) external { impl.delegatecall(d); }
    function price() external view returns (uint256) {
        (uint112 r0, uint112 r1, ) = pair.getReserves();
        return uint256(r1) / uint256(r0);
    }
    function h(bytes memory x) external pure returns (bytes20) { return ripemd160(x); }
    function boom(address payable to) external { selfdestruct(to); }
}`,
  },
  {
    name: "PluggableVerifier.sol",
    intent: "Positive agility signals (EIP-1271 + mutable verifier)",
    expectedRules: ["QS-CRYPTO-005", "QS-UPG-003"],
    forbiddenRules: ["QS-SIG-001", "QS-SEC-001"],
    code: `pragma solidity ^0.8.20;
interface IVerifier { function verify(bytes32 d, bytes calldata s) external view returns (bool); }
contract PluggableVerifier {
    IVerifier public signatureVerifier;
    function isValidSignature(bytes32 h, bytes calldata s) external view returns (bytes4) {
        return signatureVerifier.verify(h, s) ? bytes4(0x1626ba7e) : bytes4(0xffffffff);
    }
}`,
  },
];

export interface BenchmarkCaseResult {
  name: string;
  intent: string;
  passed: boolean;
  score: number | null;
  durationMs: number;
  detectedRules: string[];
  missingExpected: string[];
  unexpectedForbidden: string[];
}

export interface BenchmarkSuiteReport {
  executedAt: string;
  totalCases: number;
  passedCases: number;
  falsePositivesCount: number;
  falseNegativesCount: number;
  totalDurationMs: number;
  results: BenchmarkCaseResult[];
}

export function runLiveBenchmarkSuite(): BenchmarkSuiteReport {
  const startAll = Date.now();
  let passedCases = 0;
  let falsePositivesCount = 0;
  let falseNegativesCount = 0;

  const results: BenchmarkCaseResult[] = BENCHMARK_CASES.map((tc) => {
    const res = analyzeSolidityProject([{ path: tc.name, content: tc.code }]);
    const detectedSet = new Set(res.findings.map((f) => f.ruleId));
    const missingExpected = tc.expectedRules.filter((r) => !detectedSet.has(r));
    const unexpectedForbidden = tc.forbiddenRules.filter((r) => detectedSet.has(r));
    falseNegativesCount += missingExpected.length;
    falsePositivesCount += unexpectedForbidden.length;
    const passed = missingExpected.length === 0 && unexpectedForbidden.length === 0;
    if (passed) passedCases += 1;

    return {
      name: tc.name,
      intent: tc.intent,
      passed,
      score: res.readiness.overallScore,
      durationMs: res.durationMs,
      detectedRules: Array.from(detectedSet).sort(),
      missingExpected,
      unexpectedForbidden,
    };
  });

  return {
    executedAt: new Date().toISOString(),
    totalCases: BENCHMARK_CASES.length,
    passedCases,
    falsePositivesCount,
    falseNegativesCount,
    totalDurationMs: Date.now() - startAll,
    results,
  };
}
