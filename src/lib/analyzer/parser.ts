import parser from "@solidity-parser/parser";
import { sha256Hex } from "@/lib/analyzer/fingerprint";

export interface AstLoc {
  start?: { line: number; column: number };
  end?: { line: number; column: number };
}

export interface AstNode {
  type: string;
  loc?: AstLoc;
  [key: string]: unknown;
}

export interface ParsedSolidityFile {
  path: string;
  content: string;
  lines: string[];
  lineCount: number;
  fileHash: string;
  ast: AstNode | null;
  parseError?: string;
  pragmaVersion?: string;
  imports: string[];
  contracts: string[];
}

export function parseSolidityFile(path: string, rawContent: string): ParsedSolidityFile {
  const content = rawContent.replace(/\r\n/g, "\n");
  const lines = content.split("\n");
  const fileHash = sha256Hex(content);
  const imports: string[] = [];
  const contracts: string[] = [];
  let pragmaVersion: string | undefined;

  try {
    const ast = parser.parse(content, { loc: true, range: true, tolerant: false }) as unknown as AstNode;

    walkAst(ast, (node) => {
      if (node.type === "PragmaDirective" && node.name === "solidity" && typeof node.value === "string") {
        pragmaVersion = node.value;
      } else if (node.type === "ImportDirective" && typeof node.path === "string") {
        imports.push(node.path);
      } else if (node.type === "ContractDefinition" && typeof node.name === "string") {
        contracts.push(node.name);
      }
    });

    return {
      path,
      content,
      lines,
      lineCount: lines.length,
      fileHash,
      ast,
      pragmaVersion,
      imports,
      contracts,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to parse Solidity source.";
    // Still capture simple line pragma/import hints? No — keep AST honesty clear!
    return {
      path,
      content,
      lines,
      lineCount: lines.length,
      fileHash,
      ast: null,
      parseError: message.slice(0, 300),
      imports,
      contracts,
    };
  }
}

/**
 * Iterative/safe AST walker with a node-visit cap to defend against deeply crafted AST bombs.
 */
export function walkAst(
  root: AstNode | null | undefined,
  visitor: (node: AstNode, parent: AstNode | null, ancestors: AstNode[]) => void,
  maxVisits = 50_000
): void {
  if (!root || typeof root !== "object") return;
  let visits = 0;

  const visit = (node: unknown, parent: AstNode | null, ancestors: AstNode[]): void => {
    if (!node || typeof node !== "object" || visits >= maxVisits) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item, parent, ancestors);
      }
      return;
    }
    const candidate = node as AstNode;
    if (typeof candidate.type !== "string") return;
    visits += 1;
    visitor(candidate, parent, ancestors);
    const nextAncestors = [...ancestors, candidate];
    for (const key of Object.keys(candidate)) {
      if (key === "loc" || key === "range") continue;
      const value = candidate[key];
      if (value && typeof value === "object") {
        visit(value, candidate, nextAncestors);
      }
    }
  };

  visit(root, null, []);
}

export function getLineRange(node: AstNode | null | undefined): { start: number; end: number } {
  const start = node?.loc?.start?.line ?? 1;
  const end = node?.loc?.end?.line ?? start;
  return { start: Math.max(1, start), end: Math.max(start, end) };
}

export function getEvidenceLines(lines: string[], start: number, end: number, maxLines = 3): string {
  const from = Math.max(0, start - 1);
  const to = Math.min(lines.length, Math.min(end, start - 1 + maxLines));
  const snippet = lines.slice(from, to).join("\n").trim();
  return snippet.slice(0, 320);
}

/**
 * Collects identifier text contained inside any AST subtree (never matches comments!).
 */
export function collectIdentifiers(node: unknown): string[] {
  const out: string[] = [];
  walkAst(node as AstNode, (n) => {
    if (n.type === "Identifier" && typeof n.name === "string") {
      out.push(n.name);
    } else if (n.type === "MemberAccess" && typeof n.memberName === "string") {
      out.push(n.memberName);
    }
  });
  return out;
}

export function containsMemberAccess(node: unknown, objectName: string, memberName: string): boolean {
  let found = false;
  walkAst(node as AstNode, (n) => {
    if (found) return;
    if (
      n.type === "MemberAccess" &&
      n.memberName === memberName &&
      typeof n.expression === "object" &&
      n.expression !== null &&
      (n.expression as AstNode).type === "Identifier" &&
      (n.expression as AstNode).name === objectName
    ) {
      found = true;
    }
  });
  return found;
}
