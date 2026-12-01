import React from "react";
import { useCurrentFrame, useVideoConfig, staticFile, delayRender, continueRender } from "remotion";

// Subtitles: Titan One (the story is English, so the font has every glyph - no fallback needed).
// Fill strictly white (#fff). 50 px (the previous cut used 58). 1-2 words per card, quick pop-in on the word.
export type Word = [number, number, string];
export type Card = { t0: number; t1: number; text: string };
export const groupWords = (words: Word[]): Card[] => {
  const cards: Card[] = [];
  let i = 0;
  while (i < words.length) {
    let text = words[i][2], end = words[i][1];
    const brk = (s: string) => /[.!?,]$/.test(s);
    // pair up: glue a short word onto the next one, never across punctuation, max ~16 chars
    while (!brk(text) && i + 1 < words.length && (text.length + 1 + words[i + 1][2].length) <= 15 && text.split(" ").length < 2) { text += " " + words[i + 1][2]; end = words[i + 1][1]; i++; }
    cards.push({ t0: words[i - (text.split(" ").length - 1)][0], t1: end, text });
    i++;
  }
  for (let k = 0; k < cards.length - 1; k++) cards[k].t1 = Math.min(cards[k + 1].t0, cards[k].t1 + 0.35);
  return cards;
};
let loaded = false;
const ensureFonts = () => {
  if (loaded) return; loaded = true;
  const h = delayRender("fonts");
  const t = new FontFace("TitanOne", `url(${staticFile("fonts/TitanOne.ttf")})`);
  t.load().then((a) => { (document as any).fonts.add(a); continueRender(h); }).catch(() => continueRender(h));
};
export const FONT = "TitanOne, 'Arial Black', sans-serif";
export const Captions: React.FC<{ cards: Card[] }> = ({ cards }) => {
  ensureFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame + 1) / fps;
  const c = cards.find((k) => t >= k.t0 && t < k.t1);
  if (!c) return null;
  const age = (t - c.t0) * fps;
  const s = age < 5 ? 0.82 + 0.18 * Math.sin((age / 5) * Math.PI * 0.5) + (age > 2 ? 0.06 * Math.sin(((age - 2) / 3) * Math.PI) : 0) : 1;
  const rot = age < 5 ? (1 - age / 5) * -2.2 : 0;
  return (
    <div style={{ position: "absolute", left: 40, right: 40, top: 1330, textAlign: "center", fontFamily: FONT, fontWeight: 400, fontSize: 50, color: "#ffffff", WebkitTextStroke: "8px #000", paintOrder: "stroke fill", textShadow: "0 6px 0 #000, 0 9px 8px rgba(0,0,0,0.45)", letterSpacing: 0.6, lineHeight: "66px", transform: `scale(${s}) rotate(${rot}deg)`, transformOrigin: "50% 60%" }}>
      {c.text}
    </div>
  );
};
