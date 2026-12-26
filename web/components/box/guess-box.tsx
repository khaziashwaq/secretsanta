"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import { states, type BoxAnswer, type StateCode, type WallBox } from "@/lib/catalog";
import { guessOf, rememberGuess, verdict } from "@/lib/guesses";
import { cn } from "@/lib/utils";

const nameOf = (code: StateCode) => states[code];

/** One box and its puzzle. The API only says where it is from once someone has guessed. */
export function GuessBox({ box, alone = false }: { box: WallBox; alone?: boolean }) {
  const [guessed, setGuessed] = useState(() => guessOf(box.id));
  const guess = useMutation({
    mutationFn: (state_code: StateCode) => api<BoxAnswer>(`/boxes/${box.id}/guess`, { method: "POST", body: { state_code } }),
    onSuccess: (answer, chosen) => {
      rememberGuess(box.id, { chosen, answer });
      setGuessed({ chosen, answer });
    },
  });
  const Title = alone ? "h1" : "h2";
  return (
    <article className="rounded-md bg-kraft p-3 shadow-[0_10px_0_-5px_var(--color-kraft-deep)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size, and served by our own API */}
      <img src={`/api/v1/boxes/${box.id}/photo`} alt="An open box of small things from one city" loading={alone ? "eager" : "lazy"} className={cn("block w-full rounded-sm bg-kraft-deep object-cover", alone ? "max-h-[70vh]" : "aspect-4/3")} />
      <div className="mt-3 grid gap-4 rounded-sm bg-paper p-5">
        <Title className={alone ? "text-3xl sm:text-4xl" : "text-xl sm:text-xl"}>
          {guessed ? `${guessed.answer.city}, ${states[guessed.answer.state_code]}` : "Where is this box from?"}
        </Title>
        {box.clue && <p className="text-lg break-words">“{box.clue}”</p>}
        {guessed ? (
          <p role="status" className={cn("font-semibold", guessed.answer.correct ? "text-forest" : "text-berry")}>{verdict(guessed, nameOf)}</p>
        ) : (
          <div role="group" aria-label="Your guess" className="grid gap-2 sm:grid-cols-2">
            {box.choices.map((code) => (
              <button
                key={code}
                type="button"
                disabled={guess.isPending}
                onClick={() => guess.mutate(code)}
                className={cn("min-h-12 rounded-[10px] border-2 border-forest px-3 py-2 font-semibold text-forest transition-colors hover:bg-forest hover:text-white", guess.isPending && guess.variables === code && "bg-forest text-white")}
              >
                {states[code]}
              </button>
            ))}
          </div>
        )}
        {guess.isError && <Notice tone="problem" live>{messageOf(guess.error)}</Notice>}
        <div className="flex flex-wrap items-center gap-x-5">
          <Share id={box.id} />
          {!alone && <Link href={`/boxes/${box.id}`} className="py-2 underline underline-offset-4">Open<span className="sr-only"> this box on its own page</span></Link>}
        </div>
      </div>
    </article>
  );
}

function Share({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}/boxes/${id}`;
    try {
      if (navigator.share) await navigator.share({ title: "Where is this box from?", url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // They closed the share sheet, or the browser refused. The page's own address still works.
    }
  };
  return (
    <>
      <Button variant="quiet" className="-ml-2" onClick={() => void share()}>Share this box</Button>
      <span role="status">{copied && "Link copied."}</span>
    </>
  );
}
