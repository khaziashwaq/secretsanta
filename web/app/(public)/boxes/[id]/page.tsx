import type { Metadata } from "next";
import { Suspense } from "react";
import { OneBox } from "@/components/box/wall";
import { Loading } from "@/components/site/states";

const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function generateMetadata({ params }: PageProps<"/boxes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const title = "Where is this box from?";
  const description = "A stranger packed a box of their city. Look inside and guess.";
  // The photo is what people see when the link is shared.
  const images = isId(id) ? [`/api/v1/boxes/${id}/photo`] : undefined;
  return { title, description, openGraph: { title, description, images }, twitter: { card: "summary_large_image", title, description, images } };
}

export default function BoxPage({ params }: PageProps<"/boxes/[id]">) {
  return (
    <div className="shell max-w-3xl pt-6">
      <Suspense fallback={<Loading what="this box" />}>{params.then(({ id }) => <OneBox key={id} id={id} />)}</Suspense>
    </div>
  );
}
