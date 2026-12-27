import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClubPage } from "@/components/club/club-page";
import { Loading } from "@/components/site/states";
import { publicClub } from "@/lib/public-club";

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const club = await publicClub((await params).slug).catch(() => null);
  if (!club) return { title: { absolute: "Mail club" }, robots: { index: false } };
  const box = club.current ?? club.past[0];
  const title = club.name;
  const description = club.tagline || (club.current ? `This month: ${club.current.title}.` : "A mail club.");
  const images = box?.photos[0] ? [`/api/v1/clubs/${club.slug}/photos/${box.photos[0].id}`] : undefined;
  return { title: { absolute: title }, description, openGraph: { title, description, siteName: club.name, images }, twitter: { card: "summary_large_image", title, description, images } };
}

async function Club({ params }: { params: Promise<{ slug: string }> }) {
  const club = await publicClub((await params).slug);
  if (!club) notFound();
  return <ClubPage club={club} />;
}

export default function Page({ params }: PageProps<"/c/[slug]">) {
  return (
    <Suspense fallback={<main id="main" className="shell pt-12"><Loading what="this club" /></main>}>
      <Club params={params} />
    </Suspense>
  );
}
