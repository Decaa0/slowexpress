import { useId } from "react";

/** Drink colours. Milk drinks use the "much richer" creamy tone Yoswat picked on 10 Dec (draft D). */
const LIQUID: Record<string, string> = {
  "thai-milk-tea": "#ca732a", "taiwan-milk-tea": "#ab753e", "matcha-latte": "#829e46",
  "peach-oolong": "#f4a67c", "lychee-green": "#cfe6a8", americano: "#6b4426", "mango-sago": "#f7c948", latte: "#b57c40",
  "brown-sugar-milk-tea": "#a66a35", "taro-milk-tea": "#906c90", "strawberry-green": "#f08aa0", "passion-fruit": "#f2b632",
  cappuccino: "#ac733b", "iced-mocha": "#91522b",
};

const INK = "#5a4a3a";
const OUTLINE = "M26 44 L114 44 L104 200 Q103 209 93 209 L47 209 Q37 209 36 200 Z";

/** Cup picture in the watercolour sketch style Yoswat chose on 10 Dec (draft F): pencil outline, soft paint in the
 *  drink colour, one paint layer per topping. Sweeter = stronger paint. `height` sizes the picture by layout. */
export default function Cup({ drinkKey, toppings, height = 220, sweetness = 100, animate = false, reducedMotion = false }:
  { drinkKey: string; toppings: string[]; height?: number; sweetness?: number; animate?: boolean; reducedMotion?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const has = (k: string) => toppings.includes(k);
  const foam = has("cream-cheese") || has("whipped");
  const surf = foam ? 74 : 60; // where the drink surface starts
  const colour = LIQUID[drinkKey] ?? "#d9b38c";
  const paint = (0.55 + 0.3 * Math.max(0, Math.min(100, sweetness)) / 100).toFixed(2);
  const dot = (x: number, y: number, rx: number, ry: number, fill: string, o = 1, k = 0) => <ellipse key={k} cx={x} cy={y} rx={rx} ry={ry} fill={fill} opacity={o} />;
  return (
    <svg viewBox="0 0 140 220" width={Math.round((height * 140) / 220)} height={height} role="img" aria-label={`cup ${drinkKey} with ${toppings.join(", ") || "no toppings"}`} data-toppings={toppings.join(",")} data-sweetness={sweetness}
      className={animate && !reducedMotion ? "cup cup-animate" : "cup"}>
      <defs>
        {/* soft, uneven paint edge */}
        <filter id={`${uid}-wc`} x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="3" /><feDisplacementMap in="SourceGraphic" scale="6" /></filter>
        {/* slightly wobbly pencil line */}
        <filter id={`${uid}-pen`}><feTurbulence baseFrequency="0.9" numOctaves="1" seed="2" /><feDisplacementMap in="SourceGraphic" scale="1.4" /></filter>
      </defs>
      <g filter={`url(#${uid}-wc)`}>
        <g className="liquid">
          <path d={`M29 ${surf} L111 ${surf - 2} L102 199 Q100 207 92 206 L48 207 Q40 206 38 198 Z`} fill={colour} fillOpacity={paint} data-testid="liquid" />
          <path d="M32 150 L109 148 L102 199 Q100 207 92 206 L48 207 Q40 206 38 198 Z" fill={colour} opacity="0.45" />
          <path d={`M36 ${surf + 6} L46 ${surf + 6} L44 196 L40 196 Z`} fill="#fff" opacity="0.35" />
        </g>
        {has("cream-cheese") && (
          <g className="topping-layer" data-testid="layer-cream-cheese" data-y="46">
            <path d={`M27 46 L113 46 L112 ${surf + 2} Q92 ${surf + 10} 70 ${surf + 2} Q48 ${surf + 10} 28 ${surf + 2} Z`} fill="#fff7e8" opacity="0.95" />
          </g>)}
        {has("whipped") && (
          <g className="topping-layer" data-testid="layer-whipped" data-y="46">
            <path d={`M27 46 L113 46 L112 ${surf} Q96 ${surf + 12} 82 ${surf} Q70 ${surf + 12} 58 ${surf} Q44 ${surf + 12} 28 ${surf} Z`} fill="#ffffff" opacity="0.95" />
            {dot(70, 52, 7, 7, "#d62839", 0.9)}
          </g>)}
        {has("lychee-jelly") && (
          <g className="topping-layer" data-testid="layer-lychee" data-y="98">
            {[[50, 104], [78, 120], [88, 96], [62, 140]].map(([x, y], i) => <rect key={i} x={x} y={y} width="14" height="14" rx="4" fill="#fffaf5" opacity="0.9" />)}
          </g>)}
        {has("strawberry") && (
          <g className="topping-layer" data-testid="layer-strawberry" data-y="110">
            {[[54, 118], [84, 134], [66, 158]].map(([x, y], i) => dot(x, y, 8, 10, "#d8384f", 0.85, i))}
          </g>)}
        {has("aloe") && (
          <g className="topping-layer" data-testid="layer-aloe" data-y="164">
            {[[46, 178], [62, 184], [78, 178], [92, 182], [56, 164], [74, 166]].map(([x, y], i) => <rect key={i} x={x} y={y} width="13" height="13" rx="3" fill="#bfe8b6" opacity="0.9" />)}
          </g>)}
        {has("boba") && (
          <g className="topping-layer" data-testid="layer-boba" data-y="168">
            {[[50, 192], [64, 195], [78, 193], [92, 190], [57, 180], [71, 182], [85, 179]].map(([x, y], i) => dot(x, y, 6.5, 6, "#3a2418", 0.9, i))}
          </g>)}
      </g>
      <g filter={`url(#${uid}-pen)`} fill="none" stroke={INK} strokeLinejoin="round" strokeLinecap="round">
        <path d={OUTLINE} strokeWidth="1.7" />
        <path d="M24 44 L116 43" strokeWidth="1.3" />
        <path d="M90 4 L80 120" strokeWidth="1.6" /><path d="M97 5 L87 120" strokeWidth="1.6" />
        {/* ice */}
        <path d={`M40 ${surf + 8} q8 -6 14 0 q-4 10 -14 0z M74 ${surf + 4} q8 -6 14 0 q-4 10 -14 0z`} strokeWidth="1.2" fill="#fff" fillOpacity="0.7" />
        {has("boba") && <path d="M44 186 q26 -8 52 0" strokeWidth="0.9" opacity="0.6" />}
      </g>
    </svg>
  );
}

/** Small picture of each topping for the topping buttons. */
export function ToppingIcon({ imageKey }: { imageKey: string }) {
  const svg = (children: React.ReactNode) => <svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">{children}</svg>;
  switch (imageKey) {
    case "cream-cheese":
      return svg(<g stroke="#e8d7b4" strokeWidth="1.2"><ellipse cx="20" cy="28" rx="15" ry="8" fill="#fffaf0" /><ellipse cx="20" cy="21" rx="11" ry="7" fill="#fffaf0" /><path d="M13 16 Q20 3 27 16 Q20 20 13 16Z" fill="#fffaf0" /></g>);
    case "boba":
      return svg(<>{[[13, 27], [27, 27], [20, 15]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="7.5" fill="#2b1b17" /><circle cx={x - 2.5} cy={y - 2.8} r="2.2" fill="#fff" fillOpacity="0.5" /></g>)}</>);
    case "strawberry":
      return svg(<g transform="translate(20 23) scale(1.25)"><path d="M0 -10 C8 -14 16 -8 12 2 C10 8 4 14 0 17 C-4 14 -10 8 -12 2 C-16 -8 -8 -14 0 -10 Z" fill="#e0334c" stroke="#b7203a" /><path d="M-5 -11 L0 -17 L5 -11 Q0 -8 -5 -11Z" fill="#3a9a52" />{[[-4, -1], [4, 0], [0, 6], [-2, 10]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="0.9" ry="1.5" fill="#ffd9de" />)}</g>);
    case "lychee-jelly":
      return svg(<g fill="#fff6f3" stroke="#dcc8c0" strokeWidth="1.2"><rect x="6" y="19" width="15" height="15" rx="4" /><rect x="19" y="8" width="15" height="15" rx="4" /><path d="M9 24 Q9 22 12 22M22 13 Q22 11 25 11" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" /></g>);
    case "aloe":
      return svg(<g fill="#bfe8b6" stroke="#86c27c" strokeWidth="1.2"><rect x="6" y="20" width="14" height="14" rx="3" /><rect x="20" y="22" width="14" height="14" rx="3" /><rect x="13" y="7" width="14" height="14" rx="3" /><rect x="16" y="10" width="5" height="5" rx="1.5" fill="#fff" fillOpacity="0.5" stroke="none" /></g>);
    case "whipped":
      return svg(<g stroke="#dfe6e2" strokeWidth="1.2"><ellipse cx="20" cy="29" rx="14" ry="7" fill="#fff" /><ellipse cx="20" cy="22" rx="10" ry="6" fill="#fff" /><path d="M14 17 Q20 8 26 17 Q20 20 14 17Z" fill="#fff" /><circle cx="20" cy="9" r="4.2" fill="#d62839" stroke="none" /></g>);
    default:
      return svg(<circle cx="20" cy="20" r="16" fill="#ddd" stroke="#9aa5a0" strokeWidth="2" />);
  }
}