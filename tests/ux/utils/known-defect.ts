/**
 * The message of an assertion about broken behavior. The assertion fails once
 * the defect is fixed, and the message says how to change the test then.
 *
 * @param row The area of the defect's row under "Proposed LOG rows" in
 *   docs/developer/modernization/notes/admin-portlet-specs.md.
 * @param change What the test has to expect instead.
 */
export function defect(row: string, change: string): string {
  return `Defect, note row "${row}". If it is fixed, ${change}`;
}
