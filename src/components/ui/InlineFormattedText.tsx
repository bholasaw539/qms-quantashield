import React from "react";

/**
 * Pure React inline formatter for **bold** and `code` tokens.
 * Never uses dangerouslySetInnerHTML.
 */
export function InlineFormattedText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return (
            <strong key={idx} className="font-semibold" style={{ color: "var(--qs-text)" }}>
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
          return (
            <code
              key={idx}
              className="px-1 py-0.5 rounded font-mono text-[11px] border"
              style={{ backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }}
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}
