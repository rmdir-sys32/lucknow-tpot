"use client";
import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { createRoot } from "react-dom/client";

const words = ["Café", "Collaborate", "Create", "Coffee", "Coding", "Connect", "Community"];
const marks = ["·", "✢", "✳", "✶", "✻", "✽"];

export default function LayoutTextFlipDemo() {
  const [index, setIndex] = useState(0);
  const [frame, setFrame] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const wordsTimer = window.setInterval(() => setIndex(i => (i + 1) % words.length), 3000);
    const marksTimer = window.setInterval(() => setFrame(i => (i + 1) % marks.length), 200);
    return () => { window.clearInterval(wordsTimer); window.clearInterval(marksTimer); };
  }, [reduced]);

  return <>
    <span>Chai <svg className="inline-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h2a3 3 0 0 1 0 6h-2M7 6V3m5 3V3"/></svg>, Code <svg className="inline-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/></svg> and</span>
    <span className="word-swap" aria-hidden="true">
      <span className="thinking-mark">{marks[frame]}</span>{words[index]}…
    </span>
  </>;
}

const target = document.getElementById("chai-flip");
if (target) createRoot(target).render(<LayoutTextFlipDemo />);