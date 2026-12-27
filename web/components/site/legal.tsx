import { brand, clubBrand } from "@/config/brand";

export function LegalPage({ title, sections }: { title: string; sections: [string, React.ReactNode][] }) {
  return (
    <article className="shell max-w-3xl pt-6">
      <h1>{title}</h1>
      <p className="mt-4 text-mute">Version {brand.termsVersion}. This page covers both {clubBrand.name}, for mail clubs, and {brand.name}, our box swap.</p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-9">
          <h2>{heading}</h2>
          <div className="mt-3 grid gap-3">{body}</div>
        </section>
      ))}
    </article>
  );
}
