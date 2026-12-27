import { requireAccount } from "../account";
import { threads } from "../../lib/domain/genie";
import Chat from "./chat";
export const metadata = { title: "Genie" };
export default async function Genie() {
  const { uid, profile } = await requireAccount("/genie");
  return <Chat initial={await threads(uid)} city={profile!.city} />;
}
