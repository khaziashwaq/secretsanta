import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="flex-1 pb-20">{children}</main>
      <Footer />
    </>
  );
}
