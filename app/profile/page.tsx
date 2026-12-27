import { identity, settings } from "../../lib/domain/personal";
import { Places } from "../personal";
import Link from "next/link";
import { ProfileForm } from "../profile-form";
import { requireAccount } from "../account";
import { Logout } from "../auth-form";
export const metadata = { title: "Your profile" };
export default async function Page() {
  const { uid, profile } = await requireAccount("/profile");
  const [account, prefs] = await Promise.all([identity(uid), settings(uid)]);
  return (
    <div className="narrow stack">
      <div className="between">
        <h1>Your profile</h1>
        <Logout />
      </div>
      <section className="card stack">
        <h2>Account</h2>
        <b>{account.email}</b>
        <small>Account ID · {uid}</small>
        {account.verified ? (
          <p>Email verified</p>
        ) : (
          <Link className="textLink" href="/access?purpose=verify">
            Verify email →
          </Link>
        )}
        <Link className="textLink" href="/access?purpose=reset">
          Reset password →
        </Link>
        {account.admin && (
          <Link className="btn outlineBtn" href="/admin">
            Super admin
          </Link>
        )}
        <Link className="textLink" href="/home">
          Your picks, favourites and history →
        </Link>
      </section>
      <section className="card stack">
        <p>
          Delivering to {profile!.address}, {profile!.city}
        </p>
        <Places places={prefs.addresses} />
      </section>
      <Link className="btn outlineBtn" href="/connect">
        Connect your assistant →
      </Link>
      <div className="card">
        <ProfileForm initial={profile} />
      </div>
    </div>
  );
}
