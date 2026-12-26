"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Panel } from "@/components/exchange/join-panel";
import type { PanelProps } from "@/components/exchange/types";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ApiError, messageOf } from "@/lib/api";
import { keysOf, states, themes, type ExchangeDetail, type StateCode } from "@/lib/catalog";
import { formatMoment } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { PhotoError, base64Of, shrinkPhoto } from "@/lib/photo";
import { meQuery } from "@/lib/queries";
import { PrivatePhoto } from "./private-photo";

/** Everyone packs before anyone is matched, so nobody can take a box without having one to give. */
export function PackBox(props: PanelProps) {
  const { exchange } = props;
  const { box } = exchange.viewer;
  const [editing, setEditing] = useState(false);
  const free = ["open", "voting", "review"].includes(exchange.status);
  if (!free && !box) return null;
  const decided = exchange.winning_amount_paise;
  return (
    <div id="your-box" className="scroll-mt-6">
      <Panel title={box ? "Your box" : "Pack your box"}>
        {editing ? (
          <PackForm {...props} close={() => setEditing(false)} />
        ) : box ? (
          <>
            {box.has_photo && <PrivatePhoto id={box.id} version={box.packed_at} alt="The box you packed" />}
            <p className="break-words">
              From <strong>{box.city}, {states[box.state_code]}</strong>.{" "}
              {box.is_public ? "Once it arrives, people can guess where it's from." : "You chose to keep its photo private."}
            </p>
            {box.clue && <p className="break-words">“{box.clue}”</p>}
            {free && <Button variant="secondary" onClick={() => setEditing(true)}>Change your box</Button>}
          </>
        ) : (
          <>
            <p>
              {decided === null
                ? "Start collecting ideas now, but wait for the vote before you spend anything."
                : `Fill it with about ${formatPaise(decided)} of things from where you live.`}
              {exchange.theme !== "anything" && <> The theme is <strong>{themes[exchange.theme].toLowerCase()}</strong>.</>}
            </p>
            <p>Add a photo by {formatMoment(exchange.dates.matching_at)}. Only packed boxes are matched.</p>
            <Button onClick={() => setEditing(true)}>Add a photo of your box</Button>
          </>
        )}
      </Panel>
    </div>
  );
}

function PackForm({ exchange, send, show, close }: PanelProps & { close: () => void }) {
  const { box } = exchange.viewer;
  const me = useQuery(meQuery);
  const [photo, setPhoto] = useState<string>();
  const [reading, setReading] = useState(false);
  const [photoProblem, setPhotoProblem] = useState<string>();
  const [typed, setTyped] = useState<{ city?: string; state?: string }>({});
  const [clue, setClue] = useState(box?.clue ?? "");
  const [isPublic, setIsPublic] = useState<boolean | undefined>(box?.is_public);
  const [tried, setTried] = useState(false);
  const city = typed.city ?? box?.city ?? me.data?.city ?? "";
  const state = typed.state ?? box?.state_code ?? me.data?.state_code ?? "";

  const save = useMutation({
    mutationFn: () =>
      send<ExchangeDetail>("/box", "PUT", {
        photo: photo ? base64Of(photo) : null,
        city: city.trim(),
        state_code: state as StateCode,
        clue: clue.trim(),
        is_public: isPublic,
      }),
    onSuccess: (next) => {
      show(next);
      close();
    },
  });
  const wrong = save.error instanceof ApiError ? save.error.fields : {};
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setPhotoProblem(undefined);
    try {
      setPhoto(await shrinkPhoto(file));
    } catch (error) {
      setPhotoProblem(error instanceof PhotoError ? error.message : "We couldn't read that photo. Try another.");
    } finally {
      setReading(false);
    }
  };
  const complete = (photo || box?.has_photo) && city.trim().length >= 2 && state && isPublic !== undefined;

  return (
    <form
      method="post"
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (complete && !reading && !save.isPending) save.mutate();
      }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a photo still on this device
        <img src={photo} alt="The photo you chose" className="block w-full rounded-sm" />
      ) : (
        box?.has_photo && <PrivatePhoto id={box.id} version={box.packed_at} alt="The box you packed" />
      )}
      <TextField
        label={photo || box?.has_photo ? "Choose a different photo" : "Photo of the open box"}
        hint="Show what's inside. Leave out faces, names, addresses and anything that says where it's from."
        type="file"
        accept="image/*"
        onChange={(event) => void choose(event.target.files?.[0])}
        error={photoProblem ?? wrong.photo ?? (tried && !photo && !box?.has_photo && !reading ? "Add a photo of your box." : undefined)}
      />
      <TextField label="City or town" maxLength={60} value={city} onChange={(e) => setTyped({ ...typed, city: e.target.value })} error={wrong.city ?? (tried && city.trim().length < 2 ? "Enter where your box is from." : undefined)} />
      <SelectField label="State" value={state} onChange={(e) => setTyped({ ...typed, state: e.target.value })} error={tried && !state ? "Choose a state." : undefined}>
        <option value="">Choose one</option>
        {keysOf(states).map((code) => <option key={code} value={code}>{states[code]}</option>)}
      </SelectField>
      <TextAreaField label="A clue" optional hint="Something true about your city that doesn't give it away." rows={2} maxLength={200} value={clue} onChange={(e) => setClue(e.target.value)} error={wrong.clue} />
      <fieldset className="grid gap-2" aria-describedby={tried && isPublic === undefined ? "wall-problem" : undefined}>
        <legend className="mb-1 font-semibold">Can people guess where it&apos;s from?</legend>
        {([[true, "Yes, once it has arrived", "Anyone can see the photo and clue, and learns the city after guessing. Never your name."], [false, "No, keep it private", "Only you and our administrators see the photo."]] as const).map(([value, title, detail]) => (
          <label key={title} className="flex cursor-pointer gap-3 rounded-xl border-2 border-line p-3 has-checked:border-forest has-focus-visible:outline-3 has-focus-visible:outline-gold">
            <input type="radio" name="is_public" className="mt-1 size-5 shrink-0 accent-forest" checked={isPublic === value} onChange={() => setIsPublic(value)} />
            <span><span className="block font-semibold">{title}</span><span className="block text-base text-mute">{detail}</span></span>
          </label>
        ))}
        {tried && isPublic === undefined && <p id="wall-problem" className="text-base font-medium text-berry">Choose one.</p>}
      </fieldset>
      {save.isError && !Object.keys(wrong).length && <Notice tone="problem" live>{messageOf(save.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={save.isPending || reading}>{save.isPending ? "Saving" : reading ? "Reading the photo" : "It's packed"}</Button>
        <Button variant="secondary" onClick={close}>Cancel</Button>
      </div>
    </form>
  );
}
