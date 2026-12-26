"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiBlob } from "@/lib/api";
import { cn } from "@/lib/utils";

/** A photo that only its packer and administrators may see, so it needs the login that <img> can't send. */
export function PrivatePhoto({ id, version = "", alt, className }: { id: string; version?: string; alt: string; className?: string }) {
  const photo = useQuery({ queryKey: ["photo", id, version], queryFn: () => apiBlob(`/boxes/${id}/photo`), staleTime: Infinity });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!photo.data) return;
    const made = URL.createObjectURL(photo.data);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be made and released together
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo.data]);
  const box = cn("block w-full rounded-sm bg-kraft", className);
  if (!url) return <div className={cn(box, "grid min-h-32 place-content-center px-4 text-center")}>{photo.isError ? "The photo didn't load." : "Loading the photo"}</div>;
  // eslint-disable-next-line @next/next/no-img-element -- made in this browser, so there is nothing to optimise
  return <img src={url} alt={alt} className={box} />;
}
