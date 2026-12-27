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
        Prepare a private token for your MCP client. The ordering server is
        scheduled for Phase 4. Connections won’t work yet.
      </p>
      <Tokens initial={await listTokens(uid)} />
    </div>
  );
}
