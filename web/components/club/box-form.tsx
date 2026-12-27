"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import { linesOf, myBoxQuery, type MyBox } from "@/lib/club";
import { dayOf } from "@/lib/dates";
import { clubBoxSchema, showErrors } from "@/lib/forms";
import { PhotoError, base64Of, shrinkPhoto } from "@/lib/photo";
import { MyPhoto } from "./my-photo";

const MOST_PHOTOS = 6;

function BoxFields({ box, onSaved, children }: { box?: MyBox; onSaved: (box: MyBox) => void; children: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(clubBoxSchema),
    defaultValues: {
      title: box?.title ?? "",
      description: box?.description ?? "",
      items: box?.items.join("\n") ?? "",
      closes_on: box?.closes_on ?? "",
      posts_on: box?.posts_on ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      const body = { ...values, items: linesOf(values.items) };
      onSaved(await api<MyBox>(box ? `/my-club/boxes/${box.id}` : "/my-club/boxes", { method: box ? "PUT" : "POST", body }));
    } catch (error) {
      setProblem(showErrors(form, error));
    }
  });
  const today = dayOf(new Date());
  return (
    <form method="post" onSubmit={submit} noValidate className="mt-6 grid gap-5 sm:grid-cols-2">
      {problem && <Notice tone="problem" live className="sm:col-span-2">{problem}</Notice>}
      <div className="sm:col-span-2"><TextField label="Name of this box" placeholder="The Isle of Everblue" error={errors.title?.message} {...form.register("title")} /></div>
      <div className="sm:col-span-2"><TextAreaField label="About it" optional rows={3} error={errors.description?.message} {...form.register("description")} /></div>
      <div className="sm:col-span-2"><TextAreaField label="What's inside" optional hint="One thing on each line." rows={5} error={errors.items?.message} {...form.register("items")} /></div>
      <TextField label="Orders close" hint="Open until midnight that day." type="date" min={box ? undefined : today} error={errors.closes_on?.message} {...form.register("closes_on")} />
      <TextField label="You start posting" hint="Members see this." type="date" min={box ? undefined : today} error={errors.posts_on?.message} {...form.register("posts_on")} />
      <div className="sm:col-span-2"><Button type="submit" busy={isSubmitting}>{isSubmitting ? "Saving" : children}</Button></div>
    </form>
  );
}

export function NewBox() {
  const router = useRouter();
  const queries = useQueryClient();
  return (
    <>
      <h1>Add a box</h1>
      <p className="mt-3 text-lg">Photos come next.</p>
      <BoxFields
        onSaved={(box) => {
          queries.setQueryData(myBoxQuery(box.id).queryKey, box);
          void queries.invalidateQueries({ queryKey: ["my-club", "boxes"], exact: true });
          router.replace(`/club/boxes/${box.id}`);
        }}
      >
        Save and add photos
      </BoxFields>
    </>
  );
}

export function EditBox({ id }: { id: string }) {
  const router = useRouter();
  const queries = useQueryClient();
  const box = useQuery(myBoxQuery(id));
  const [saved, setSaved] = useState(false);
  const show = (next: MyBox) => {
    queries.setQueryData(myBoxQuery(id).queryKey, next);
    void queries.invalidateQueries({ queryKey: ["my-club", "boxes"], exact: true });
    void queries.invalidateQueries({ queryKey: ["my-club", "kit"] });
  };
  const remove = useMutation({
    mutationFn: () => api(`/my-club/boxes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: ["my-club", "boxes"], exact: true });
      router.replace("/club");
    },
  });
  if (box.isPending) return <Loading what="this box" />;
  if (box.isError) return <LoadProblem error={box.error} retry={() => void box.refetch()} />;
  return (
    <>
      <h1 className="break-words">{box.data.title}</h1>
      <p className="mt-3 text-lg">
        {{ current: "This is the box on your page now.", upcoming: "Hidden until the box before it closes.", past: "Closed. It's among the past boxes on your page." }[box.data.state]}
      </p>
      <Photos box={box.data} show={show} />
      {box.data.photos.length > 0 && (
        <p className="mt-6"><Button asChild><Link href={`/club/boxes/${id}/content`}>See the posts made from these</Link></Button></p>
      )}
      <section className="mt-12">
        <h2>Details</h2>
        <BoxFields box={box.data} onSaved={(next) => { show(next); setSaved(true); }}>Save details</BoxFields>
        {saved && <Notice tone="success" live className="mt-4">Saved.</Notice>}
      </section>
      {box.data.paid === 0 && (
        <section className="mt-12 border-t border-line pt-6">
          {remove.isError && <Notice tone="problem" live className="mb-4">{messageOf(remove.error)}</Notice>}
          <Confirm trigger={<Button variant="quiet">Delete this box</Button>} title="Delete this box?" action="Delete box" onConfirm={() => remove.mutate()}>
            Its photos and posts go too. This can&apos;t be undone.
          </Confirm>
        </section>
      )}
    </>
  );
}

function Photos({ box, show }: { box: MyBox; show: (box: MyBox) => void }) {
  const [caption, setCaption] = useState("");
  const [picked, setPicked] = useState<string>();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const first = box.photos.length === 0;
  const add = useMutation({
    mutationFn: (photo: string) => api<MyBox>(`/my-club/boxes/${box.id}/photos`, { method: "POST", body: { photo: base64Of(photo), caption: caption.trim() } }),
    onSuccess: (next) => {
      show(next);
      setPicked(undefined);
      setCaption("");
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/my-club/photos/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => show({ ...box, photos: box.photos.filter((photo) => photo.id !== id) }),
  });
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setProblem(undefined);
    try {
      setPicked(await shrinkPhoto(file));
    } catch (error) {
      setProblem(error instanceof PhotoError ? error.message : "We couldn't read that photo. Try another.");
    } finally {
      setReading(false);
    }
  };
  return (
    <section className="mt-8">
      <h2>Photos</h2>
      <p className="mt-1 max-w-[60ch]">Start with everything laid out together. Each photo after that is a close-up, and gets a post of its own.</p>
      {!first && (
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {box.photos.map((photo, i) => (
            <li key={photo.id}>
              <MyPhoto id={photo.id} alt={photo.caption || (i ? `Close-up ${i}` : "The whole box")} className="aspect-square rounded-sm" />
              <p className="mt-1 break-words">{i ? photo.caption || `Close-up ${i}` : "The whole box"}</p>
              <Button variant="quiet" className="-ml-2 min-h-10" busy={remove.isPending && remove.variables === photo.id} onClick={() => remove.mutate(photo.id)}>
                Remove<span className="sr-only"> photo {i + 1}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <Notice tone="problem" live className="mt-4">{messageOf(remove.error)}</Notice>}
      {box.photos.length >= MOST_PHOTOS ? (
        <p className="mt-4">That&apos;s all {MOST_PHOTOS}. Remove one to add another.</p>
      ) : (
        <div className="mt-6 grid max-w-xl gap-4 rounded-2xl border border-line bg-paper p-5">
          <TextField label={first ? "Photo of the whole box" : "Add a close-up"} type="file" accept="image/*" key={box.photos.length} error={problem} onChange={(event) => void choose(event.target.files?.[0])} />
          {picked && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- a photo still on this device */}
              <img src={picked} alt="The photo you chose" className="block max-h-72 rounded-sm" />
              {!first && <TextField label="What is it?" optional placeholder="Hand-drawn map" maxLength={120} value={caption} onChange={(event) => setCaption(event.target.value)} />}
              {add.isError && <Notice tone="problem" live>{messageOf(add.error)}</Notice>}
              <div><Button busy={add.isPending || reading} onClick={() => add.mutate(picked)}>{add.isPending ? "Adding" : "Add this photo"}</Button></div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
