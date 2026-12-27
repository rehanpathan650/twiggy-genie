"use client";
import { Button } from "./ui";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="empty">
      <title>Page error · Twiggy Genie</title>
      <h1>We couldn’t load this page</h1>
      <Button onClick={reset}>Try again</Button>
      <Link href="/">Back home</Link>
    </section>
  );
}
