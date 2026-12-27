import { Empty } from "./ui";
export const metadata = { title: "Page not found" };
export default function Missing() {
  return (
    <Empty
      title="We couldn’t find that page"
      detail="Check the link or choose a restaurant to explore."
    />
  );
}
