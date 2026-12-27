"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/field";
import { states } from "@/lib/catalog";
import { postingQuery } from "@/lib/club";
import { useMyClub } from "./require-club";

/** Ten to an A4 page. Everything except the labels disappears when printed. */
export function Labels({ id }: { id: string }) {
  const club = useMyClub();
  const posting = useQuery(postingQuery(id));
  const [everyone, setEveryone] = useState(false);
  if (posting.isPending) return <Loading what="your labels" />;
  if (posting.isError) return <LoadProblem error={posting.error} retry={() => void posting.refetch()} />;
  const paid = posting.data.rows.filter((row) => row.address);
  const shown = everyone ? paid : paid.filter((row) => !row.posted_at);
  return (
    <>
      <div className="print:hidden">
        <h1>Labels</h1>
        <p className="mt-3 text-lg">{shown.length === 1 ? "1 label" : `${shown.length} labels`} for {posting.data.box.title}. Ten fit on an A4 page: print on sticker paper, or cut and glue.</p>
        <div className="mt-4"><CheckboxField label="Include people I've already posted to" checked={everyone} onChange={(event) => setEveryone(event.target.checked)} /></div>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button disabled={!shown.length} onClick={() => window.print()}>Print</Button>
          <Button asChild variant="secondary"><Link href={`/club/boxes/${id}/post`}>Back to posting day</Link></Button>
        </div>
      </div>
      <ul aria-label="Labels" className="mt-8 grid gap-3 sm:grid-cols-2 print:mt-0 print:grid-cols-2 print:gap-0">
        {shown.map(({ member_id, address }) => address && (
          <li key={member_id} className="flex flex-col justify-center overflow-hidden border border-dashed border-field bg-white p-4 text-[11pt] leading-snug break-words text-black print:h-[54mm] print:break-inside-avoid print:p-[5mm]">
            <p className="text-[13pt] font-bold">{address.recipient_name}</p>
            <p>{[address.line1, address.line2].filter(Boolean).join(", ")}</p>
            {address.landmark && <p>Near {address.landmark.replace(/^near\s+/i, "")}</p>}
            <p>{address.city}, {states[address.state_code]}</p>
            <p className="text-[13pt] font-bold">{address.pin_code}</p>
            <p>Phone {address.phone}</p>
            <p className="mt-1 text-[9pt]">From {club.name}</p>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="print:hidden">Nothing to print. Mark people as paid first, on the posting day page.</p>}
    </>
  );
}
