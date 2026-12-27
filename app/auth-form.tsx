"use client";
import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button, Mark } from "./ui";
import { post, message } from "./request";
import { credentials } from "../lib/domain/inputs";

export function AuthForm({ signup, next }: { signup: boolean; next: string }) {
  const [show, toggle] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const action = signup ? "Sign up" : "Log in";
  return (
    <div className="auth card">
      <Mark />
      <h1>{signup ? "Create your account" : "Welcome back"}</h1>
      <p>
        {signup
          ? "Save your food preferences across devices."
          : "Log in to manage your profile and assistants."}
      </p>
      <form
        method="post"
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = credentials.safeParse(
            Object.fromEntries(new FormData(e.currentTarget)),
          );
          if (!data.success) {
            setError(
              "Enter a valid email and a password of at least 8 characters, up to 72 bytes.",
            );
            return;
          }
          setBusy(true);
          setError("");
          try {
            await post(signup ? "signup" : "login", data.data);
            location.assign(
              signup ? "/onboarding?next=" + encodeURIComponent(next) : next,
            );
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        <label>
          Email address
          <input required name="email" type="email" autoComplete="email" />
        </label>
        <div>
          <label htmlFor="password">Password</label>
          <div className="relative mt-2">
            <input
              className="pr-12"
              id="password"
              type={show ? "text" : "password"}
              required
              name="password"
              minLength={8}
              autoComplete={signup ? "new-password" : "current-password"}
            />
            <button
              className="icon absolute right-1 top-1"
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => toggle(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {signup ? (
            <small>
              Use at least 8 characters. Verify your email from Profile.
            </small>
          ) : (
            <Link
              className="textLink inline-flex items-center min-h-11"
              href="/access?purpose=reset"
            >
              Forgot password?
            </Link>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>{busy ? "Please wait…" : action}</Button>
      </form>
      {!signup && (
        <Link
          className="btn outlineBtn"
          href={"/access?next=" + encodeURIComponent(next)}
        >
          Email a code or magic link
        </Link>
      )}
      <div className="small">
        {signup ? "Already have an account?" : "New to Twiggy?"}{" "}
        <Link
          className="textLink"
          href={
            (signup ? "/login" : "/signup") +
            "?next=" +
            encodeURIComponent(next)
          }
        >
          {signup ? "Log in" : "Create an account"}
        </Link>
      </div>
    </div>
  );
}
export function Logout() {
  const [error, setError] = useState("");
  return (
    <>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await post("logout", {});
            location.replace("/login");
          } catch (e) {
            setError(message(e));
          }
        }}
      >
        Log out
      </Button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
