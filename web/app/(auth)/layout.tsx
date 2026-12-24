import { HiddenName, LabelLine, Parcel } from "@/components/brand/parcel";
import { Header } from "@/components/site/header";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="shell grid flex-1 items-start gap-16 pt-6 pb-20 lg:grid-cols-[1fr_1fr] lg:pt-12">
        <div className="w-full max-w-md">{children}</div>
        <aside aria-hidden className="hidden rotate-1 lg:block">
          <Parcel>
            <dl className="grid gap-4">
              <LabelLine name="To">You</LabelLine>
              <LabelLine name="From"><HiddenName /></LabelLine>
              <LabelLine name="Handle with">Curiosity</LabelLine>
            </dl>
          </Parcel>
        </aside>
      </main>
    </>
  );
}
