import "./globals.css";
export const metadata = {
  title: "Twiggy Genie • City menus",
  description: "Explore the Twiggy food catalogue across six Indian cities.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
