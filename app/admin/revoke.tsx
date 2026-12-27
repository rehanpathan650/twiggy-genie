"use client";
import { useState } from "react";
import { post, message } from "../request";
import { Button } from "../ui";
import { useRouter } from "next/navigation";
export default function Revoke() {
  const [target, set] = useState(""),
    [busy, wait] = useState(false),
    [status, notify] = useState("");
  const router = useRouter();
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          !confirm(
            "Sign out all devices and revoke all assistant tokens and email links for " +
              target +
              "?",
          )
        )
          return;
        wait(true);
        try {
          await post("admin/revoke", { target });
          notify("Access revoked. The customer can log in again.");
          set("");
          router.refresh();
        } catch (e) {
          notify(message(e));
        } finally {
          wait(false);
        }
      }}
    >
      <h2>Secure a customer account</h2>
      <p>
        Revoke active sessions, assistant tokens and outstanding login links.
        This action is recorded.
      </p>
      <label>
        Customer account ID
        <input
          required
          value={target}
          onChange={(e) => set(e.target.value.trim())}
        />
      </label>
      <Button disabled={busy} variant="outline">
        Review revocation
      </Button>
      {status && <p role="status">{status}</p>}
    </form>
  );
}
