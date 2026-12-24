"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import { states, type Address } from "@/lib/catalog";
import { addressesQuery } from "@/lib/queries";
import { AddressForm } from "./address-form";

const LIMIT = 5;

export function AddressBook() {
  const queries = useQueryClient();
  const addresses = useQuery(addressesQuery);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const refresh = () => {
    // An exchange page may be waiting for an address.
    void queries.invalidateQueries({ queryKey: ["exchange"] });
    return queries.invalidateQueries({ queryKey: addressesQuery.queryKey });
  };
  const remove = useMutation({
    mutationFn: (id: string) => api(`/users/me/addresses/${id}`, { method: "DELETE" }),
    onSettled: refresh,
  });

  if (addresses.isPending) return <Loading what="your addresses" />;
  if (addresses.isError) return <LoadProblem error={addresses.error} retry={() => void addresses.refetch()} />;
  const list = addresses.data;
  const close = async () => {
    await refresh();
    setEditing(null);
  };

  return (
    <>
      <h1>Your addresses</h1>
      <p className="mt-4 text-lg">
        Where gifts reach you, and where couriers collect from. We encrypt these, and they never appear on your profile.
      </p>
      {remove.isError && <Notice tone="problem" live className="mt-6">{messageOf(remove.error)}</Notice>}

      <ul className="mt-8 grid gap-4">
        <AnimatePresence initial={false}>
          {list.map((address) => (
            <motion.li key={address.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {editing === address.id ? (
                <AddressForm address={address} onSaved={close} onCancel={() => setEditing(null)} />
              ) : (
                <AddressLabel address={address}>
                  <Button variant="quiet" onClick={() => setEditing(address.id)}>
                    Edit<span className="sr-only"> address for {address.recipient_name}, {address.pin_code}</span>
                  </Button>
                  <Confirm
                    trigger={<Button variant="quiet" className="text-berry">Delete<span className="sr-only"> address for {address.recipient_name}, {address.pin_code}</span></Button>}
                    title="Delete this address?"
                    action="Delete address"
                    onConfirm={() => remove.mutate(address.id)}
                  >
                    {address.recipient_name}, {address.line1}, {address.city}
                  </Confirm>
                </AddressLabel>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <div className="mt-6">
        {editing === "new" ? (
          <AddressForm onSaved={close} onCancel={() => setEditing(null)} />
        ) : list.length < LIMIT ? (
          <Button onClick={() => setEditing("new")}>{list.length ? "Add another address" : "Add an address"}</Button>
        ) : (
          <p className="text-mute">You&apos;ve saved {LIMIT} addresses, which is the most you can have. Delete one to add another.</p>
        )}
      </div>
    </>
  );
}

function AddressLabel({ address, children }: { address: Address; children: React.ReactNode }) {
  return (
    <div className="rounded bg-kraft p-3">
      <div className="rounded-sm bg-paper p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-xl break-words sm:text-xl">{address.recipient_name}</h2>
          {address.is_default && <span className="rounded bg-forest-soft px-2 font-semibold text-forest">Default</span>}
        </div>
        <address className="mt-1 break-words not-italic">
          {[address.line1, address.line2, address.landmark && `Near ${address.landmark}`].filter(Boolean).map((line) => (
            <span key={line} className="block">{line}</span>
          ))}
          <span className="block">{address.city}, {states[address.state_code]} {address.pin_code}</span>
          <span className="block">+91 {address.phone.slice(0, 5)} {address.phone.slice(5)}</span>
        </address>
        <div className="mt-2 -ml-2 flex gap-2">{children}</div>
      </div>
    </div>
  );
}
