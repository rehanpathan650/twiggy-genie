"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../ui";
import { post, message } from "../request";
export default function Tokens({
  initial,
}: {
  initial: { id: string; name: string; expires: Date }[];
}) {
  const [token, setToken] = useState(""),
    [notice, setNotice] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const router = useRouter();
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Copied to clipboard.");
    } catch {
      fail("Copy unavailable. Select the token manually.");
    }
  }
  async function change(id?: string, name?: string) {
    wait(true);
    fail("");
    setNotice("");
    try {
      if (id) {
        await post("tokens/revoke", { id });
        setToken("");
        setNotice("Token revoked.");
      } else {
        const data = await post("tokens", { name });
        setToken(data.token);
        setNotice("Token created. Copy it before leaving.");
      }
      router.refresh();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      {token ? (
        <div className="card stack">
          <h2>Save your token now</h2>
          <p>
            This secret is shown once. Anyone with it can act as you. Keep the
            configuration private.
          </p>
          <code className="break-all">{token}</code>
          <Button onClick={() => copy(token)}>Copy token</Button>
          <Button
            variant="outline"
            onClick={() =>
              copy(
                JSON.stringify(
                  {
                    mcpServers: {
                      twiggy: {
                        url: location.origin + "/mcp",
                        headers: { Authorization: "Bearer " + token },
                      },
                    },
                  },
                  null,
                  2,
                ),
              )
            }
          >
            Copy Cursor configuration
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setToken("");
              setNotice("");
            }}
          >
            Done
          </Button>
        </div>
      ) : (
        <form
          method="post"
          className="stack card"
          onSubmit={(e) => {
            e.preventDefault();
            change(
              undefined,
              String(new FormData(e.currentTarget).get("name")),
            );
          }}
        >
          <label>
            Token name
            <input required maxLength={60} name="name" />
          </label>
          <small>
            Tokens expire after 30 days. Revoke unused tokens below.
          </small>
          <Button disabled={busy}>Create token</Button>
        </form>
      )}
      <div role="status">{notice}</div>
      {error && <p role="alert">{error}</p>}
      <h2>Active tokens</h2>
      {!initial.length && <p>You have no active tokens.</p>}
      {initial.map((t) => (
        <div className="between card" key={t.id}>
          <div className="break-all">
            <b>{t.name}</b>
            <p>Expires {t.expires.toISOString().slice(0, 10)} UTC</p>
          </div>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Revoke " + t.name + "? Connected clients will lose access.",
                )
              )
                change(t.id);
            }}
          >
            Revoke
          </Button>
        </div>
      ))}
      <details className="card">
        <summary className="cursor-pointer min-h-11">Client setup</summary>
        <p>
          In Cursor, open MCP settings and add the copied entry under mcpServers
          in your private user configuration. For Inspector use Streamable HTTP,
          the /mcp URL on this site and a bearer token. Keep secrets out of
          project files.
        </p>
      </details>
    </div>
  );
}
