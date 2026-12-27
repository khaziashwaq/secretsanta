"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LoadProblem, Loading } from "@/components/site/states";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { kitQuery, type ContentKit, type PlannedPost } from "@/lib/club";
import { draw, sizes, type Shape } from "@/lib/club-art";
import { dayOf, formatDay } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { CopyButton } from "./dashboard";
import { myPhotoQuery } from "./my-photo";

export function ContentKitPage({ id }: { id: string }) {
  const kit = useQuery(kitQuery(id));
  const [shape, setShape] = useState<Shape>("post");
  if (kit.isPending) return <Loading what="your posts" />;
  if (kit.isError) return <LoadProblem error={kit.error} retry={() => void kit.refetch()} />;
  const { box, posts, shots } = kit.data;
  const today = dayOf(new Date());
  const next = posts.find((post) => post.day >= today);
  return (
    <>
      <h1>Posts to share</h1>
      <p className="mt-3 max-w-[60ch] text-lg break-words">
        {posts.length} posts for <strong>{box.title}</strong>, made only from your own photos. Change any words you like, then share them from your phone.
      </p>
      {box.photos.length < 2 && (
        <Notice className="mt-5">
          {box.photos.length ? "Add close-ups and each one gets a post of its own." : "Add photos and they'll fill these pictures."}{" "}
          <Link href={`/club/boxes/${id}`} className="font-semibold underline">Add photos</Link>
        </Notice>
      )}
      <fieldset className="mt-6 flex flex-wrap items-center gap-2">
        <legend className="sr-only">Picture shape</legend>
        {(Object.keys(sizes) as Shape[]).map((key) => (
          <label key={key} className="inline-flex min-h-11 items-center rounded-full border border-field px-5 has-checked:border-forest has-checked:bg-forest has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold">
            <input type="radio" name="shape" className="sr-only" checked={shape === key} onChange={() => setShape(key)} />
            {sizes[key].name}
          </label>
        ))}
      </fieldset>
      <ol className="mt-8 grid gap-12">
        {posts.map((post) => <Post key={post.key} kit={kit.data} post={post} shape={shape} when={post.day === today ? "Today" : post === next ? "Next" : post.day < today ? "Earlier" : ""} />)}
      </ol>
      <section className="mt-16 rounded-2xl bg-forest-soft p-6 sm:p-8">
        <h2>Film these while you pack</h2>
        <p className="mt-2 max-w-[60ch]">Ten seconds each. Put them together in Instagram for a reel, and you don&apos;t need a separate filming day.</p>
        <ul className="mt-4 list-disc pl-6 [&>li]:py-0.5">{shots.map((shot) => <li key={shot} className="break-words">{shot}</li>)}</ul>
      </section>
    </>
  );
}

function Post({ kit, post, shape, when }: { kit: ContentKit; post: PlannedPost; shape: Shape; when: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [caption, setCaption] = useState(post.caption);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const photo = useQuery({ ...myPhotoQuery(post.photo_id ?? ""), enabled: Boolean(post.photo_id) });
  const { club, box } = kit;

  useEffect(() => {
    if (post.photo_id && !photo.data) return;
    let current = true;
    void (async () => {
      const font = getComputedStyle(document.body).fontFamily;
      const [picture] = await Promise.all([
        photo.data ? createImageBitmap(photo.data) : null,
        // A fallback font missing from this device makes load() fail, though the picture can still be drawn.
        Promise.allSettled([500, 600, 700].map((weight) => document.fonts.load(`${weight} 40px ${font}`))),
      ]);
      const pen = canvas.current?.getContext("2d");
      if (current && pen) {
        draw(pen, { kind: post.kind, shape, color: club.color, club: club.name, box: box.title, item: post.title, price: formatPaise(club.price_paise), closes: box.closes_on, photo: picture, font });
        setReady(true);
      }
      picture?.close();
    })().catch(() => current && setProblem("We couldn't draw this picture. Reload the page to try again."));
    return () => {
      current = false;
    };
  }, [photo.data, post, shape, club, box]);

  const file = () =>
    new Promise<File>((resolve, reject) =>
      canvas.current!.toBlob((blob) => (blob ? resolve(new File([blob], `${club.slug}-${post.day}-${shape}.jpg`, { type: "image/jpeg" })) : reject(new Error("empty"))), "image/jpeg", 0.92),
    );
  const save = async () => {
    const made = await file();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(made);
    link.download = made.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
  const share = async () => {
    const files = [await file()];
    if (!navigator.canShare?.({ files })) return save();
    try {
      await navigator.share({ files, text: caption });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) await save();
    }
  };
  const attempt = async (work: "save" | "share") => {
    setProblem(null);
    try {
      await (work === "share" ? share() : save());
    } catch {
      setProblem("That didn't work. Try again.");
    }
  };

  return (
    <li className="grid gap-x-8 gap-y-5 border-t border-line pt-6 sm:grid-cols-[17rem_1fr]">
      <canvas ref={canvas} width={sizes[shape].width} height={sizes[shape].height} role="img" aria-label={`Picture for “${post.title}”`} data-ready={ready} className="block h-auto w-full max-w-72 rounded-sm bg-line shadow-[0_2px_14px_#0002]" />
      <div className="grid min-w-0 content-start gap-4">
        <div>
          <p className="text-lg">{formatDay(post.day)}{when && <span className="ml-2 rounded-full bg-gold-soft px-3 py-0.5 text-base font-medium">{when}</span>}</p>
          <h2 className="break-words">{post.title}</h2>
        </div>
        <TextAreaField label="Caption" rows={7} value={caption} onChange={(event) => setCaption(event.target.value)} />
        {(problem || photo.isError) && <Notice tone="problem" live>{problem ?? "The photo didn't load. Reload the page to try again."}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={!ready} onClick={() => void attempt("share")} className="sm:hidden"><Share2 size={18} aria-hidden />Share</Button>
          <Button disabled={!ready} onClick={() => void attempt("save")} className="max-sm:border-forest max-sm:bg-transparent max-sm:text-forest"><Download size={18} aria-hidden />Save picture</Button>
          <CopyButton text={caption} label="Copy caption" />
        </div>
      </div>
    </li>
  );
}
