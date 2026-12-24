"use client";

import { Plus } from "lucide-react";
import { Accordion as Primitive } from "radix-ui";

export function Accordion({ items }: { items: { question: string; answer: React.ReactNode }[] }) {
  return (
    <Primitive.Root type="single" collapsible className="border-t border-line">
      {items.map(({ question, answer }) => (
        <Primitive.Item key={question} value={question} className="border-b border-line">
          <Primitive.Header>
            <Primitive.Trigger className="group flex w-full items-center justify-between gap-4 py-4 text-left">
              {question}
              <Plus className="shrink-0 text-forest transition-transform group-data-[state=open]:rotate-45" aria-hidden />
            </Primitive.Trigger>
          </Primitive.Header>
          <Primitive.Content className="max-w-[65ch] pb-5">{answer}</Primitive.Content>
        </Primitive.Item>
      ))}
    </Primitive.Root>
  );
}
