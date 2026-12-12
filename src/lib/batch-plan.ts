export const fieldLabels = {
  name: "Recipient name",
  course: "Course title",
  date: "Issue date",
  cert_id: "Certificate ID",
} as const;

export type FieldKey = keyof typeof fieldLabels;
export const fieldKeys = Object.keys(fieldLabels) as FieldKey[];
export type Mapping = Record<FieldKey, string>;
export type BatchPlan = { mapping: Mapping; checkColumns: string[] };
export type ColumnProfile = { header: string; blanks: number };

export function validPlan(value: unknown, headers: string[]): value is BatchPlan {
  if (!value || typeof value !== "object" || !("mapping" in value) || !("checkColumns" in value)) return false;
  const { mapping, checkColumns } = value;
  if (!mapping || typeof mapping !== "object" || !Array.isArray(checkColumns)) return false;
  const entries = Object.entries(mapping);
  return entries.length === fieldKeys.length &&
    fieldKeys.every(key => Object.prototype.hasOwnProperty.call(mapping, key)) &&
    entries.every(([, column]) => column === "" || headers.includes(column)) &&
    checkColumns.length <= headers.length &&
    checkColumns.every(column => headers.includes(column));
}

// Resolve a single explicit assignment by its source and destination. Compound requests use the planner.
export function explicitMappingEdit(instruction: string, headers: string[]) {
  const text = instruction.trim().replace(/^please\s+/i, "")
    .replace(/(?:[.,;]\s*|\s+and\s+)keep (?:all )?(?:the )?(?:other|remaining) (?:fields|mappings)(?: unchanged)?[.!]?$/i, "")
    .replace(/[.!]$/, "").trim();
  const norm = (value: string) => value.trim().replace(/^["'?]|["'?]$/g, "").toLowerCase();
  const sourcesFirst = /^(?:use|assign)\s+(.+?)\s+(?:for|as|to)\s+(.+)$/i.exec(text);
  const targetFirst = /^(?:set|switch|change)\s+(.+?)\s+to\s+(.+)$/i.exec(text);
  if (!sourcesFirst && !targetFirst) return null;
  const source = sourcesFirst ? sourcesFirst[1] : targetFirst![2];
  const target = sourcesFirst ? sourcesFirst[2] : targetFirst![1];
  const matches = headers.filter(header => norm(source) === header.toLowerCase());
  const field = fieldKeys.find(key => [key, fieldLabels[key].toLowerCase()].includes(norm(target)));
  return matches.length === 1 && field ? { field, column: matches[0] } : null;
}

export function inspectRows(rows: Record<string, string>[], plan: BatchPlan) {
  const columns = [...new Set([...Object.values(plan.mapping).filter(Boolean), ...plan.checkColumns])];
  const issues: { row: number; missing: string[] }[] = [];
  let sample = 0;
  let foundSample = false;
  rows.forEach((row, index) => {
    const missing = columns.filter(column => !row[column]?.trim());
    if (missing.length) issues.push({ row: index + 2, missing });
    else if (!foundSample) {
      sample = index;
      foundSample = true;
    }
  });
  return { issues, sample };
}
