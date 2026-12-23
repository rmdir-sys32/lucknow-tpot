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
      <style>{`
        #chai-flip .word-swap {
          font-family: "Courier New", Courier, monospace !important;
          font-weight: 400; font-size: clamp(26px, 6vw, 63px);
          color: #df8768; letter-spacing: -.055em; gap: .28em;
          line-height: 1.25; margin-top: .14em;
        }
        #chai-flip .word-swap::before {
          content: "✢"; font-family: "Segoe UI Symbol", "Apple Symbols", sans-serif;
          display: inline-grid; place-items: center; width: 1em; flex: none;
          letter-spacing: 0; line-height: 1;
        }
        @media (max-width:680px) {
          #chai-flip .word-swap {font-size: min(10.6vw, 56px)}
        }
        @media (prefers-reduced-motion:no-preference) {
          #chai-flip .word-swap::before { animation: thinking 1.2s steps(1,end) infinite; }
        }
        @keyframes thinking {
          0%,100% {content:"·"} 10%,90% {content:"✢"}
          20%,80% {content:"✳"} 30%,70% {content:"✶"}
          40%,60% {content:"✻"} 50% {content:"✽"}
        }
      `}</style>
      {words[index]}…
    </span>
  </>;
}

const target = document.getElementById("chai-flip");
if (target) createRoot(target).render(<LayoutTextFlipDemo />);
