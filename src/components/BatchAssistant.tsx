"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { fieldKeys, fieldLabels, inspectRows, validPlan, type BatchPlan, type Mapping } from "@/lib/batch-plan";

interface Props {
  columns: string[];
  rows: Record<string, string>[];
  current: Mapping;
  onApply: (mapping: Mapping, sample: number) => void;
}

export function BatchAssistant({ columns, rows, current, onApply }: Props) {
  const [instruction, setInstruction] = useState("Prepare this batch and flag missing values.");
  const [draft, setDraft] = useState<BatchPlan | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const profiles = useMemo(() => columns.map(header => ({
    header, blanks: rows.reduce((sum, row) => sum + Number(!row[header]?.trim()), 0),
  })), [columns, rows]);
  const review = useMemo(() => draft && inspectRows(rows, draft), [draft, rows]);

  async function prepare(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/assistant", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction, columns: profiles, rowCount: rows.length,
          revision: Boolean(draft), previous: draft ?? { mapping: current, checkColumns: [] } }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not prepare the batch.");
      if (!validPlan(data, columns)) throw new Error("The result did not match this sheet. Please retry.");
      setDraft(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to contact the assistant.");
    } finally {
      setPending(false);
    }
  }

  return <section className="brut-card my-6 p-6 bg-white" aria-labelledby="assistant-heading">
    <h2 id="assistant-heading" className="flex items-center gap-2 text-2xl font-black"><Sparkles aria-hidden size={22}/> Batch assistant</h2>
    {!rows.length ? <p className="mt-2">Upload a spreadsheet to prepare a certificate batch.</p> : <>
      <form onSubmit={prepare} className="mt-4 space-y-3">
        <label htmlFor="batch-request" className="block font-bold">How should I prepare these certificates?</label>
        <textarea id="batch-request" className="brut-input w-full" rows={2} maxLength={1000}
          value={instruction} onChange={e => setInstruction(e.target.value)} />
        <button className="brut-btn brut-btn-yellow" disabled={pending || !instruction.trim()}>
          {pending ? "Preparing draft..." : draft ? "Revise draft" : "Prepare draft"}</button>
      </form>
      {error && <p className="mt-3 font-bold" role="alert">{error}</p>}
      {draft && review && <div className="mt-5 border-t-2 border-black pt-4" aria-live="polite">
        <h3 className="font-bold">Draft preview · Spreadsheet row {review.sample + 2}</h3>
        <table className="my-3 w-full text-left text-sm"><thead><tr><th>Certificate field</th><th>Column</th><th>Preview</th></tr></thead>
          <tbody>{fieldKeys.map(key => <tr key={key}><th scope="row">{fieldLabels[key]}</th>
            <td>{draft.mapping[key] || "Unmapped"}</td><td>{rows[review.sample]?.[draft.mapping[key]] || "—"}</td></tr>)}</tbody></table>
        <p>{review.issues.length} of {rows.length} rows have missing values in the checked columns.</p>
        {review.issues.length > 0 && <details className="my-2"><summary>Review flagged rows</summary>
          <ul className="max-h-48 overflow-auto">{review.issues.slice(0, 100).map(i =>
            <li key={i.row}>Row {i.row} · {i.missing.join(", ")}</li>)}</ul>
          {review.issues.length > 100 && <p>Showing the first 100 flagged rows.</p>}</details>}
        <button type="button" className="brut-btn brut-btn-cyan mt-3" disabled={pending || !Object.values(draft.mapping).some(Boolean)}
          onClick={() => onApply(draft.mapping, review.sample)}>Apply to designer</button>
      </div>}
    </>}
  </section>;
}
