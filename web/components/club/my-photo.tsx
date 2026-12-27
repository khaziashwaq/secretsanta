"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiBlob } from "@/lib/api";
import { cn } from "@/lib/utils";

export const myPhotoQuery = (id: string) =>
  queryOptions({ queryKey: ["club-photo", id], queryFn: () => apiBlob(`/my-club/photos/${id}`), staleTime: Infinity });

/** An owner's photo, which may belong to a box nobody else can see yet. */
export function MyPhoto({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const photo = useQuery(myPhotoQuery(id));
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!photo.data) return;
    const made = URL.createObjectURL(photo.data);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be made and released together
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo.data]);
  if (!url) return <div className={cn("grid place-content-center bg-line px-2 text-center text-base", className)}>{photo.isError ? "Didn't load" : ""}</div>;
  // eslint-disable-next-line @next/next/no-img-element -- made in this browser, so there is nothing to optimise
  return <img src={url} alt={alt} className={cn("block w-full object-cover", className)} />;
}
