"use client";
import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { createRoot } from "react-dom/client";

const words = ["Café", "Collaborate", "Create", "Coffee", "Coding", "Connect", "Community"];

export default function LayoutTextFlipDemo() {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % words.length), 3000);
    return () => window.clearInterval(timer);
  }, [reduced]);

  return <>
    <span>Chai and Code,</span>
    <span className="word-swap" aria-hidden="true">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h2a3 3 0 0 1 0 6h-2M7 6V3m5 3V3" />
      </svg>
      {words[index]}…
    </span>
  </>;
}

const target = document.getElementById("chai-flip");
if (target) createRoot(target).render(<LayoutTextFlipDemo />);
