import { requireAccount } from "../account";
import { listTokens } from "../../lib/domain/accounts";
import Tokens from "./tokens";
export const metadata = { title: "Connect your assistant" };
export default async function Page() {
  const { uid } = await requireAccount("/connect");
  return (
    <div className="narrow stack">
      <h1>Connect your assistant</h1>
      <p>
        Create a private token for your MCP client. Use Streamable HTTP at /mcp
        with bearer authentication.
      </p>
      <Tokens initial={await listTokens(uid)} />
    </div>
  );
}
