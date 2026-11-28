/**
 * @file FAQ.tsx
 * @description FAQ accordion section for the beginner guide page.
 * Renders questions and answers from the `faqs` array in `@/lib/guideContent`.
 * Each FAQ item is an `AccordionItem` inside a collapsible `Accordion`.
 * Includes a footer with links to GitHub Issues and the About page.
 *
 * Exported: {@link FAQ}
 *
 * @module components/guide
 */
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { faqs } from "@/lib/guideContent";
import { HelpCircle } from "lucide-react";

/**
 * FAQ accordion section for the beginner guide.
 *
 * Renders all FAQ items from `@/lib/guideContent#faqs` as a collapsible
 * single-open accordion. Appended with a support footer.
 */
export const FAQ = () => {
  return (
    <section id="faq" className="scroll-mt-20">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-3">
          <HelpCircle className="w-8 h-8 text-primary" />
          <h2 className="text-3xl font-bold">❓ FAQ (Pertanyaan Umum)</h2>
        </div>
        <p className="text-foreground/70 dark:text-foreground/80">
          Jawaban untuk pertanyaan yang sering ditanyakan tentang Satset Note-Taking.
        </p>
      </div>

      <Accordion type="single" collapsible className="w-full space-y-4">
        {faqs.map((faq, index) => (
          <AccordionItem
            key={index}
            value={`item-${index}`}
            className="border rounded-lg px-6 bg-card"
          >
            <AccordionTrigger className="text-left hover:no-underline py-4">
              <span className="font-semibold pr-4">{faq.question}</span>
            </AccordionTrigger>
            <AccordionContent className="text-foreground/70 dark:text-foreground/80 pb-4">
              {faq.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <div className="mt-8 p-6 rounded-lg bg-muted border">
        <h3 className="font-semibold mb-2">Masih Ada Pertanyaan?</h3>
        <p className="text-sm text-foreground/70 dark:text-foreground/80 mb-4">
          Jika pertanyaan Anda belum terjawab di sini, jangan ragu untuk menghubungi
          kami atau memberikan feedback.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href="https://github.com/belajarcarabelajar/satset/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm font-medium"
          >
            Report Issue di GitHub
          </a>
          <a
            href="/about"
            className="inline-flex items-center justify-center px-4 py-2 rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground transition-colors text-sm font-medium"
          >
            Tentang Creator
          </a>
        </div>
      </div>
    </section>
  );
};
