/**
 * @file FAQSection.tsx
 * @description Frequently Asked Questions section for the pricing page.
 * Renders accordion-based FAQ items grouped by category. Data is sourced
 * from {@link FAQ_CATEGORIES} in `PricingData.ts`.
 *
 * Exported: {@link FAQSection}
 *
 * @module components/pricing
 */
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { Link } from "react-router";
import { FAQ_CATEGORIES } from "./PricingData";

/**
 * FAQ accordion section rendered at the bottom of the pricing page.
 *
 * Groups questions by category heading and renders each item inside an
 * accessible `Accordion`. A "Contact Support" link is shown beneath the
 * heading text.
 */
export const FAQSection = () => {
    return (
        <section className="bg-white dark:bg-gray-900 border-t dark:border-gray-800">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
                <h3 className="text-2xl sm:text-3xl font-bold text-center text-gray-900 dark:text-white mb-4">
                    Frequently Asked Questions
                </h3>
                <p className="text-center text-gray-500 dark:text-gray-400 mb-10">
                    Can't find the answer you're looking for?{" "}
                    <Link to="/help" className="text-blue-600 hover:underline">
                        Contact our Support team
                    </Link>
                    .
                </p>

                <div className="space-y-8">
                    {FAQ_CATEGORIES.map((category) => (
                        <div key={category.title}>
                            <h4 className="text-sm font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-3 px-1">
                                {category.title}
                            </h4>
                            <Accordion type="multiple" className="space-y-2">
                                {category.items.map((item, idx) => (
                                    <AccordionItem
                                        key={`${category.title}-${idx}`}
                                        value={`${category.title}-${idx}`}
                                        className="bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 px-5"
                                    >
                                        <AccordionTrigger className="text-left text-sm font-semibold text-gray-900 dark:text-white hover:no-underline py-4">
                                            {item.q}
                                        </AccordionTrigger>
                                        <AccordionContent className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed pb-4">
                                            {item.a}
                                        </AccordionContent>
                                    </AccordionItem>
                                ))}
                            </Accordion>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};
