"use client";

import { AlertDialog } from "radix-ui";
import { Button } from "./button";

type Props = {
  trigger: React.ReactNode;
  title: string;
  action: string;
  dismiss?: string;
  onConfirm: () => void;
  children: React.ReactNode;
};

export function Confirm({ trigger, title, action, dismiss = "Keep it", onConfirm, children }: Props) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-20 bg-ink/50" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-20 w-[min(28rem,calc(100vw-2rem))] -translate-1/2 rounded-2xl bg-paper p-6">
          <AlertDialog.Title>{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 break-words">{children}</AlertDialog.Description>
          <div className="mt-6 flex flex-wrap gap-3">
            <AlertDialog.Action asChild><Button variant="danger" onClick={onConfirm}>{action}</Button></AlertDialog.Action>
            <AlertDialog.Cancel asChild><Button variant="secondary">{dismiss}</Button></AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
