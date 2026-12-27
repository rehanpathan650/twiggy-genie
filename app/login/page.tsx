import { AuthForm } from "../auth-form";
import { destination } from "../../lib/domain/inputs";
export const metadata = { title: "Log in" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <AuthForm signup={false} next={destination((await searchParams).next)} />
  );
}
