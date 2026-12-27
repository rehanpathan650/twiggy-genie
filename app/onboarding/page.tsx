import { ProfileForm } from "../profile-form";
import { requireAccount } from "../account";
import { destination } from "../../lib/domain/inputs";
export const metadata = { title: "Set up your profile" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { profile } = await requireAccount("/onboarding");
  return (
    <div className="narrow card">
      <ProfileForm
        initial={profile}
        next={destination((await searchParams).next)}
      />
    </div>
  );
}
