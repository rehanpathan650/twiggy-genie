import Link from "next/link";
import { ProfileForm } from "../profile-form";
import { requireAccount } from "../account";
import { Logout } from "../auth-form";
export const metadata = { title: "Your profile" };
export default async function Page() {
  const { profile } = await requireAccount("/profile");
  return (
    <div className="narrow stack">
      <div className="between">
        <h1>Your profile</h1>
        <Logout />
      </div>
      <Link className="btn outlineBtn" href="/connect">
        Connect your assistant →
      </Link>
      <div className="card">
        <ProfileForm initial={profile} />
      </div>
    </div>
  );
}
