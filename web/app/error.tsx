"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  return (
    <main id="main" className="shell flex-1 pt-16">
      <h1>Something broke on this page</h1>
      <p className="mt-4 text-lg">Reloading usually fixes it. Anything you saved is safe.</p>
      <Button className="mt-6" onClick={() => window.location.reload()}>Reload the page</Button>
    </main>
  );
}
