import { z } from "zod";
import { SCAN_LIMITS } from "@/lib/config";

export const ETH_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

export function isValidContractAddress(value: string): boolean {
  return ETH_ADDRESS_REGEX.test(value.trim());
}

/**
 * Normalizes and validates an untrusted file path for safe storage as metadata.
 * Never writes directly to disk; blocks path traversal, absolute paths, and non-.sol files.
 */
export function sanitizeSolidityPath(rawName: string): { ok: true; path: string } | { ok: false; error: string } {
  const trimmed = rawName.trim().replaceAll("\\", "/");
  if (!trimmed) {
    return { ok: false, error: "File name cannot be empty." };
  }
  if (trimmed.includes("\0")) {
    return { ok: false, error: "Invalid null byte in file name." };
  }
  if (trimmed.startsWith("/") || /^[a-zA-Z]:/.test(trimmed)) {
    return { ok: false, error: "Absolute paths are not allowed." };
  }
  const segments = trimmed.split("/").filter(Boolean);
  if (segments.length === 0) {
    return { ok: false, error: "Invalid file path." };
  }
  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.includes("..")) {
      return { ok: false, error: `Path traversal segment blocked: "${seg}".` };
    }
    if (WINDOWS_RESERVED.test(seg)) {
      return { ok: false, error: `Reserved filename blocked: "${seg}".` };
    }
    if (!/^[a-zA-Z0-9._\-+() ]+$/.test(seg)) {
      return { ok: false, error: `Unsupported characters in filename: "${seg}".` };
    }
  }
  const normalized = segments.join("/");
  const lower = normalized.toLowerCase();
  if (!SCAN_LIMITS.allowedExtensions.some((ext) => lower.endsWith(ext))) {
    return { ok: false, error: `Only ${SCAN_LIMITS.allowedExtensions.join(", ")} files are supported in Phase 1.` };
  }
  if (normalized.length > 180) {
    return { ok: false, error: "File path is too long (max 180 characters)." };
  }
  return { ok: true, path: normalized };
}

export function containsBinaryData(content: string): boolean {
  return content.includes("\0");
}

export const sourceFileSchema = z.object({
  path: z.string().min(1).max(180),
  content: z.string().min(1, "Source file cannot be empty."),
});

export const createScanSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("paste"),
    targetLabel: z.string().trim().min(1).max(120).optional(),
    fileName: z.string().trim().min(1).max(180).optional(),
    sourceCode: z.string().trim().min(1, "Please paste Solidity source code."),
    retainSource: z.boolean().optional(),
  }),
  z.object({
    mode: z.literal("upload"),
    targetLabel: z.string().trim().min(1).max(120).optional(),
    files: z.array(sourceFileSchema).min(1, "Upload at least one .sol file.").max(SCAN_LIMITS.maxFileCount),
    retainSource: z.boolean().optional(),
  }),
  z.object({
    mode: z.literal("address"),
    targetLabel: z.string().trim().min(1).max(120).optional(),
    contractAddress: z
      .string()
      .trim()
      .regex(ETH_ADDRESS_REGEX, "Enter a valid 0x-prefixed 40-hex EVM contract address."),
    retainSource: z.boolean().optional(),
  }),
]);

export const reviewFindingSchema = z.object({
  status: z.enum(["confirmed", "dismissed", "reviewed", "reopened"]),
  note: z.string().trim().max(1000).default(""),
}).refine(
  (data) => data.status !== "dismissed" || data.note.length >= 3,
  { message: "Please add a short reason (at least 3 characters) when dismissing a finding.", path: ["note"] }
);

export type CreateScanInput = z.infer<typeof createScanSchema>;
export type ReviewFindingInput = z.infer<typeof reviewFindingSchema>;
