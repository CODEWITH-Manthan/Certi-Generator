import test from "node:test";
import assert from "node:assert/strict";
import { explicitMappingEdit, inspectRows, validPlan } from "../src/lib/batch-plan.ts";

const plan = { mapping: { name: "Recipient", course: "", date: "Completed", cert_id: "" }, checkColumns: ["Approved"] };

test("accepts only the four designer fields and known spreadsheet columns", () => {
  const columns = ["Recipient", "Completed", "Approved"];
  assert.equal(validPlan(plan, columns), true);
  assert.equal(validPlan({ ...plan, checkColumns: ["Other"] }, columns), false);
  assert.equal(validPlan({ ...plan, mapping: { ...plan.mapping, date: "Unknown" } }, columns), false);
  assert.equal(validPlan({ ...plan, mapping: { name: "Recipient" } }, columns), false);
});

test("review uses spreadsheet row numbers and previews the first complete row", () => {
  const rows = [
    { Recipient: "Test A", Completed: "  ", Approved: "" },
    { Recipient: "Test B", Completed: "May 4", Approved: "Yes" },
  ];
  assert.deepEqual(inspectRows(rows, plan), { issues: [{ row: 2, missing: ["Completed", "Approved"] }], sample: 1 });
});

test("an explicit correction distinguishes a column from a field with the same name", () => {
  const headers = ["Recipient Name", "Display Name", "Issue Date"];
  const edit = { field: "name", column: "Display Name" };
  assert.deepEqual(explicitMappingEdit("Use Display Name for recipient name. Keep the other fields.", headers), edit);
  assert.deepEqual(explicitMappingEdit('Switch Recipient Name to "Display Name".', headers), edit);
  assert.equal(explicitMappingEdit("Use Unknown for recipient name", headers), null);
  assert.equal(explicitMappingEdit("Use Display Name for recipient name and check Issue Date", headers), null);
  assert.equal(explicitMappingEdit("Do not use Display Name for recipient name", headers), null);
});
