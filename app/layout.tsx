import localFont from "next/font/local";
const jakarta = localFont({
  src: "../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  display: "swap",
});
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
      <body className={jakarta.className}>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
import "./store.css";
