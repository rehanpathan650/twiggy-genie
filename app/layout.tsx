import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./globals.css";
import { Shell } from "./ui";
export const metadata = {
  title: { default: "Twiggy Genie", template: "%s · Twiggy Genie" },
  description:
    "Explore menus and discover food across six Indian cities with Twiggy Genie.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
