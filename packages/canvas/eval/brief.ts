// Compact tool listing for `mcp-call.ts list --brief`. Pure, so it can be tested.

/** The fixed values a JSON-schema property allows (enum, const, through anyOf/oneOf and array items), if any. */
function allowed(prop: unknown): string[] {
  const p = (prop ?? {}) as { enum?: unknown[]; const?: unknown; anyOf?: unknown[]; oneOf?: unknown[]; items?: unknown };
  if (Array.isArray(p.enum)) return p.enum.map(String);
  if (p.const !== undefined) return [String(p.const)];
  const options = [...(p.anyOf ?? []), ...(p.oneOf ?? [])].flatMap(allowed);
  if (options.length) return [...new Set(options)];
  return p.items ? allowed(p.items) : [];
}

/**
 * One line per tool, "name(param, optional?)", for a quick look before reading the full schemas.
 * A parameter with a fixed set of values lists them ("side?: under|beside", item 179 a).
 */
export function briefListing(tools: { name: string; inputSchema: unknown }[]) {
  return tools
    .map(({ name, inputSchema }) => {
      const schema = (inputSchema ?? {}) as { properties?: Record<string, unknown>; required?: string[] };
      const required = new Set(schema.required ?? []);
      const params = Object.entries(schema.properties ?? {}).map(([p, prop]) => {
        const values = allowed(prop);
        return `${required.has(p) ? p : `${p}?`}${values.length ? `: ${values.join("|")}` : ""}`;
      });
      return `${name}(${params.join(", ")})`;
    })
    .join("\n");
}
