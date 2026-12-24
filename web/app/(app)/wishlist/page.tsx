import type { Metadata } from "next";
import { WishlistEditor } from "@/components/wishlist/wishlist-editor";

export const metadata: Metadata = { title: "Your wishlist" };

export default function Page() {
  return <WishlistEditor />;
}
