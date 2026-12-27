"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import {
  Sparkles,
  Utensils,
  ReceiptText,
  UserRound,
  Moon,
  Sun,
  X,
  Soup,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { MotionConfig, motion } from "motion/react";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import type { ComponentProps, ReactNode } from "react";

// shadcn/ui Button adapted to the Twiggy tokens
const buttonVariants = cva("btn", {
  variants: {
    variant: { default: "primary", outline: "outlineBtn", ghost: "ghost" },
  },
  defaultVariants: { variant: "default" },
});
export function Button({
  variant,
  className,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      data-slot="button"
      className={twMerge(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
export function Mark() {
  return (
    <span className="mark">
      <Soup size={25} />
      <Sparkles size={14} />
    </span>
  );
}
function Theme() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      className="icon"
      aria-label="Toggle colour theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon className="moon" />
      <Sun className="sun" />
    </button>
  );
}
const links = [
  ["/restaurants", "Restaurants", Utensils],
  ["/connect", "Connect", Sparkles],
  ["/profile", "Profile", UserRound],
] as const;
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const publicPage = ["/", "/login", "/signup", "/onboarding"].includes(path);
  return (
    <ThemeProvider attribute="class" defaultTheme="system">
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header>
          <div className="wrap bar">
            <Link href="/" className="brand">
              <Mark />
              Twiggy Genie
            </Link>
            {!publicPage && (
              <nav aria-label="Main">
                {links.map(([href, label, Icon]) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={path.startsWith(href) ? "page" : undefined}
                  >
                    <Icon size={18} />
                    {label}
                  </Link>
                ))}
              </nav>
            )}
            <div className="row">
              <Theme />
              {publicPage ? (
                <>
                  <Link className="wide" href="/restaurants">
                    Restaurants
                  </Link>
                  <Link
                    className="btn outlineBtn"
                    href={path === "/login" ? "/signup" : "/login"}
                  >
                    {path === "/login" ? "Sign up" : "Log in"}
                  </Link>
                </>
              ) : (
                <Link href="/" className="connectLink">
                  Home
                </Link>
              )}
            </div>
          </div>
        </header>
        <main id="main" className={"wrap " + (publicPage ? "" : "withTabs")}>
          {children}
        </main>
      </MotionConfig>
    </ThemeProvider>
  );
}
export function Sheet({
  title,
  children,
  label = title,
}: {
  title: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="btn outlineBtn">{label}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content aria-describedby={undefined} className="sheet">
          <motion.div initial={{ y: 12 }} animate={{ y: 0 }}>
            <div className="between mb-6">
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Close className="icon" aria-label="Close">
                <X />
              </Dialog.Close>
            </div>
            {children}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Empty({
  title,
  detail,
  href = "/restaurants",
  action = "Browse restaurants",
}: {
  title: string;
  detail: string;
  href?: string;
  action?: string;
}) {
  return (
    <section className="card empty">
      <Mark />
      <h2>{title}</h2>
      <p>{detail}</p>
      <Link className="btn primary" href={href}>
        {action}
      </Link>
    </section>
  );
}
