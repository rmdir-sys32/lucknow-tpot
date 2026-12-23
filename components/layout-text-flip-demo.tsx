"use client";
import { LayoutTextFlip } from "./ui/layout-text-flip";
import { motion, useReducedMotion } from "motion/react";
import { createRoot } from "react-dom/client";

const words = ["Café", "Code", "Coding", "Collaborate", "Coffee", "Create"];

export default function LayoutTextFlipDemo() {
  const reduced = useReducedMotion();
  return (
    <motion.div className="relative mx-4 my-4 flex flex-col items-center justify-center gap-4 text-center sm:mx-0 sm:mb-0 sm:flex-row">
      {reduced ? (
        <>
          <span className="text-2xl font-bold tracking-tight drop-shadow-lg md:text-4xl">Chai &amp; </span>
          <span className="relative w-fit overflow-hidden rounded-md border border-transparent bg-white px-4 py-2 font-sans text-2xl font-bold tracking-tight text-black shadow-sm ring shadow-black/10 ring-black/10 drop-shadow-lg md:text-4xl dark:bg-neutral-900 dark:text-white dark:shadow-sm dark:ring-1 dark:shadow-white/10 dark:ring-white/10">Café</span>
        </>
      ) : <LayoutTextFlip text="Chai & " words={words} />}
    </motion.div>
  );
}

const target = document.getElementById("chai-flip");
if (target) createRoot(target).render(<LayoutTextFlipDemo />);
