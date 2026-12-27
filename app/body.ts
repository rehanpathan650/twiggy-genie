import { NextRequest } from "next/server";
import { AccountError } from "../lib/domain/accounts";
export async function readBody(req: NextRequest) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new AccountError(415, "JSON required.");
  const reader = req.body?.getReader();
  if (!reader) throw new AccountError(400, "Missing body.");
  const bytes = new Uint8Array(8192);
  let n = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (n + value.length > bytes.length) {
      await reader.cancel();
      throw new AccountError(413, "Request too large.");
    }
    bytes.set(value, n);
    n += value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0, n))) as unknown;
}
