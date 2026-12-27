import { AuthForm } from "../auth-form";
import { destination } from "../../lib/domain/inputs";
export const metadata = { title: "Sign up" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <AuthForm signup={true} next={destination((await searchParams).next)} />
  );
}
