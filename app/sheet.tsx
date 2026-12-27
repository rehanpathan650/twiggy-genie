"use client";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "motion/react";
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
          <motion.div
            transition={{ duration: 0.2, ease: "easeOut" }}
            initial={{ y: 12 }}
            animate={{ y: 0 }}
          >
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
