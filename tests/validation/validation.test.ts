import { describe, expect, it } from "vitest";
import {
  containsBinaryData,
  createScanSchema,
  isValidContractAddress,
  reviewFindingSchema,
  sanitizeSolidityPath,
} from "@/lib/validation";

describe("Security & Input Validation", () => {
  it("allows safe relative .sol file paths", () => {
    expect(sanitizeSolidityPath("Token.sol")).toEqual({ ok: true, path: "Token.sol" });
    expect(sanitizeSolidityPath("contracts/vault/VaultV2.sol")).toEqual({
      ok: true,
      path: "contracts/vault/VaultV2.sol",
    });
  });

  it("blocks path traversal, absolute paths, reserved names, and non-.sol extensions", () => {
    expect(sanitizeSolidityPath("../../.env").ok).toBe(false);
    expect(sanitizeSolidityPath("contracts/../secret.sol").ok).toBe(false);
    expect(sanitizeSolidityPath("/etc/passwd.sol").ok).toBe(false);
    expect(sanitizeSolidityPath("C:\\Windows\\System32\\a.sol").ok).toBe(false);
    expect(sanitizeSolidityPath("CON.sol").ok).toBe(false);
    expect(sanitizeSolidityPath("malware.exe").ok).toBe(false);
    expect(sanitizeSolidityPath("script.js").ok).toBe(false);
  });

  it("validates EVM contract addresses strictly", () => {
    expect(isValidContractAddress("0x59ca63b6c1e0b42377edb27d93aa9c1a211f1cb1")).toBe(true);
    expect(isValidContractAddress("0x123")).toBe(false);
    expect(isValidContractAddress("not-an-address")).toBe(false);
    expect(isValidContractAddress("0xGGGG63b6c1e0b42377edb27d93aa9c1a211f1cb1")).toBe(false);
  });

  it("rejects binary null bytes in content", () => {
    expect(containsBinaryData("pragma solidity ^0.8.20;\0")).toBe(true);
    expect(containsBinaryData("pragma solidity ^0.8.20;")).toBe(false);
  });

  it("requires a short note when dismissing a finding as false positive", () => {
    expect(reviewFindingSchema.safeParse({ status: "dismissed", note: "" }).success).toBe(false);
    expect(
      reviewFindingSchema.safeParse({ status: "dismissed", note: "Protected by parent contract" }).success
    ).toBe(true);
    expect(reviewFindingSchema.safeParse({ status: "reviewed", note: "" }).success).toBe(true);
  });

  it("rejects invalid scan address requests", () => {
    const res = createScanSchema.safeParse({ mode: "address", contractAddress: "0xdead" });
    expect(res.success).toBe(false);
  });
});
