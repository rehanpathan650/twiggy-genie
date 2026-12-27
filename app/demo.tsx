"use client";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  Leaf,
  Clock3,
  Sparkles,
  Salad,
  Carrot,
  Wheat,
  Cherry,
  Utensils,
  Check,
} from "lucide-react";
import { Mark } from "./ui";
export default function Demo({
  dish,
  price,
  time,
  kitchen,
}: {
  dish: string;
  price: number;
  time: number;
  kitchen: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        gsap
          .timeline()
          .from("[data-step]", {
            y: 10,
            opacity: 0.55,
            duration: 0.24,
            ease: "power2.out",
            stagger: 0.12,
          });
    },
    { scope: root },
  );
  return (
    <div className="scene" ref={root}>
      <div aria-hidden="true" className="doodles">
        <Salad />
        <Wheat />
        <Cherry />
        <Carrot />
        <Utensils />
        <Leaf />
        <Sparkles />
      </div>
      <div className="demo">
        <div className="between">
          <div className="row">
            <Mark />
            <b>Genie</b>
          </div>
          <span className="demoLabel">Demo</span>
        </div>
        <div data-step className="bubble">
          A spicy veg dosa under ₹400, please.
        </div>
        <div data-step>
          Here’s a match from <b>{kitchen}</b>.
        </div>
        <div className="ticket stack" data-step>
          <div className="between">
            <b>{dish}</b>
            <b>₹{price}</b>
          </div>
          <div className="row flex-wrap">
            <span className="vegMark veg" />
            Vegetarian <Clock3 size={16} />
            {time} min prep
          </div>
          <hr />
          <div className="row">
            <Check size={18} />
            Within your ₹400 limit
          </div>
        </div>
        <div data-step>Ready to place this order?</div>
      </div>
    </div>
  );
}
