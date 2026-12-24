import { config } from "./general-config";

/*
 * SQL Server keeps the 5.17 schema's varchar columns until the 6.0 schema step
 * (MOD-D44, MOD-I201), so it stores only text that fits the windows-1252 code
 * page. It changes any other text, and a test checks that it still does: once
 * the column is nvarchar the check fails, and every value must come back
 * unchanged on SQL Server too. Every other database stores all of it.
 */
const WINDOWS_1252 = new Set(
  new TextDecoder("windows-1252").decode(
    Uint8Array.from({ length: 256 }, (_, byte) => byte),
  ),
);

/** Whether the database under test stores this text unchanged. */
export function isStoredExactly(text: string): boolean {
  return (
    config.database !== "sqlserver" ||
    [...text].every((character) => WINDOWS_1252.has(character))
  );
}
