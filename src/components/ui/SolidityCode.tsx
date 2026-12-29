import React from "react";

const KEYWORDS = new Set([
  "pragma", "solidity", "contract", "interface", "library", "struct", "enum",
  "function", "modifier", "event", "error", "constructor", "fallback", "receive",
  "external", "public", "internal", "private", "view", "pure", "payable",
  "virtual", "override", "returns", "return", "require", "revert", "emit",
  "if", "else", "for", "while", "do", "break", "continue", "unchecked",
  "import", "from", "using", "is", "as", "new", "delete", "memory", "storage",
  "calldata", "constant", "immutable", "indexed", "mapping", "true", "false",
]);

const TYPES = new Set([
  "address", "bool", "string", "bytes", "bytes4", "bytes20", "bytes32",
  "uint", "uint8", "uint16", "uint32", "uint64", "uint112", "uint128", "uint256",
  "int", "int256",
]);

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b0x[a-fA-F0-9]+\b|\b\d+\b|\b[a-zA-Z_]\w*\b)/g;

/**
 * Pure-React Solidity syntax highlighter (zero dangerouslySetInnerHTML, zero extra npm packages).
 */
export function SolidityCode({ code, className = "" }: { code: string; className?: string }) {
  const tokens: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<React.Fragment key={key++}>{code.slice(lastIndex, match.index)}</React.Fragment>);
    }
    const tok = match[0];
    let colorClass = "";
    if (tok.startsWith("//") || tok.startsWith("/*")) {
      colorClass = "text-slate-500 italic";
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      colorClass = "text-emerald-400";
    } else if (tok.startsWith("0x") || /^\d+$/.test(tok)) {
      colorClass = "text-amber-300";
    } else if (KEYWORDS.has(tok)) {
      colorClass = "text-blue-400 font-medium";
    } else if (TYPES.has(tok)) {
      colorClass = "text-cyan-300";
    }
    tokens.push(
      colorClass ? (
        <span key={key++} className={colorClass}>
          {tok}
        </span>
      ) : (
        <React.Fragment key={key++}>{tok}</React.Fragment>
      )
    );
    lastIndex = match.index + tok.length;
  }

  if (lastIndex < code.length) {
    tokens.push(<React.Fragment key={key++}>{code.slice(lastIndex)}</React.Fragment>);
  }

  return (
    <pre
      className={`p-3.5 rounded-lg text-[11.5px] font-mono leading-relaxed overflow-x-auto border ${className}`}
      style={{ backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }}
    >
      <code>{tokens}</code>
    </pre>
  );
}
