import { Notice } from "@/components/ui/notice";
import { brand } from "@/config/brand";

export function LegalPage({ title, sections }: { title: string; sections: [string, React.ReactNode][] }) {
  return (
    <article className="shell max-w-3xl pt-6">
      <h1>{title}</h1>
      <Notice className="mt-6">
        <strong>Draft.</strong> This is written in good faith but hasn&apos;t been reviewed by a lawyer yet. It will be
        before any real exchange opens. Version {brand.termsVersion}.
      </Notice>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-9">
          <h2>{heading}</h2>
          <div className="mt-3 grid gap-3">{body}</div>
        </section>
      ))}
    </article>
  );
}
