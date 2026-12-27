"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Mark } from "../ui";
import { post, message } from "../request";
type Purpose = "login" | "verify" | "reset";
export default function Access({
  initial,
  next,
  initialEmail,
}: {
  initial: Purpose;
  next: string;
  initialEmail: string;
}) {
  const [purpose, mode] = useState(initial),
    [email, address] = useState(initialEmail),
    [proof, code] = useState(""),
    [sent, set] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [done, finish] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(location.hash.slice(1)),
      action = p.get("purpose");
    if (
      p.has("proof") &&
      (action === "login" || action === "verify" || action === "reset")
    ) {
      mode(action);
      address(p.get("email") ?? "");
      code(p.get("proof") ?? "");
      set(true);
      history.replaceState(null, "", location.pathname + location.search);
    }
  }, []);
  const title = {
    login: "Log in by email",
    reset: "Reset your password",
    verify: "Verify your email",
  }[purpose];
  const link = proof.length > 6;
  return (
    <div className="auth card">
      <Mark />
      <h1>{title}</h1>
      {done ? (
        <>
          <p role="status">
            {purpose === "reset"
              ? "Password changed. Previous sessions and assistant tokens have been revoked."
              : "Email verified."}
          </p>
          <Link
            href={purpose === "reset" ? "/login" : "/profile"}
            className="btn primary"
          >
            {purpose === "reset" ? "Log in" : "Return to profile"}
          </Link>
        </>
      ) : (
        <>
          <p>
            {sent
              ? link
                ? "Confirm this request for " + email + "."
                : "If this address is registered, check your inbox for a six-digit code or link. Use it within 10 minutes."
              : "We’ll send a one-time code and link. You can use either."}
          </p>
          <form
            className="stack"
            method="post"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              wait(true);
              fail("");
              try {
                if (!sent) {
                  await post("email/request", { purpose, email });
                  set(true);
                  return;
                }
                if (
                  purpose === "reset" &&
                  data.get("password") !== data.get("again")
                )
                  throw Error("Passwords must match.");
                await post("email/confirm", {
                  purpose,
                  email,
                  proof,
                  ...(purpose === "reset"
                    ? { password: data.get("password") }
                    : {}),
                });
                if (purpose === "login") location.replace(next);
                else finish(true);
              } catch (err) {
                fail(message(err));
              } finally {
                wait(false);
              }
            }}
          >
            <label>
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                readOnly={sent || purpose === "verify"}
                onChange={(e) => address(e.target.value)}
              />
            </label>
            {sent && !link && (
              <label>
                One-time code
                <input
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={proof}
                  onChange={(e) => code(e.target.value)}
                />
              </label>
            )}
            {sent && purpose === "reset" && (
              <>
                <label>
                  New password
                  <input
                    type="password"
                    autoComplete="new-password"
                    name="password"
                    required
                    minLength={8}
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    name="again"
                    required
                    minLength={8}
                  />
                </label>
                <small>
                  Changing your password signs out all devices and revokes
                  assistant tokens.
                </small>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy}>
              {busy ? "Please wait…" : sent ? title : "Send email"}
            </Button>
          </form>
          {sent && (
            <button
              type="button"
              className="textLink min-h-11"
              onClick={() => {
                set(false);
                code("");
                fail("");
              }}
            >
              Request a new code
            </button>
          )}
          <Link
            className="textLink"
            href={purpose === "verify" ? "/profile" : "/login"}
          >
            {purpose === "verify" ? "Back to profile" : "Use a password"}
          </Link>
        </>
      )}
    </div>
  );
}
