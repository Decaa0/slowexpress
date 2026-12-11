import { useState } from "react";
import Cup, { ToppingIcon } from "./Cup";
import { baht, type Drink, type Topping } from "./api";

export const MAX_TOPPINGS = 3;
/** F-19 (BR-28): the only sweetness levels the server accepts. */
export const SWEETNESS = [0, 25, 50, 75, 100] as const;
export type Config = { drink: Drink; quantity: number; toppingIds: string[]; note: string; sweetness: number };
export const prefersReducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A line with a knob that snaps to 0/25/50/75/100 %. Drag, tap a point, or use the arrow / Home / End keys. */
export function SweetnessSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const i = SWEETNESS.indexOf(value as (typeof SWEETNESS)[number]);
  const step = (d: number) => onChange(SWEETNESS[Math.max(0, Math.min(SWEETNESS.length - 1, i + d))]);
  const fromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(); if (!r.width) return;
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    onChange(SWEETNESS[Math.round(f * (SWEETNESS.length - 1))]);
  };
  return (<div className="sweet">
    <div className="sweet-head"><b>Sweetness</b> <span data-testid="sweet-value">{value}%</span></div>
    <div className="sweet-track" role="slider" tabIndex={0} aria-label="sweetness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={`${value}% sweet`}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); step(-1); }
        else if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); step(1); }
        else if (e.key === "Home") { e.preventDefault(); onChange(0); }
        else if (e.key === "End") { e.preventDefault(); onChange(100); }
      }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); fromPointer(e); }}
      onPointerMove={(e) => { if (e.buttons) fromPointer(e); }}>
      <div className="sweet-line" />
      <div className="sweet-fill" style={{ width: `${value}%` }} />
      <div className="sweet-knob" style={{ left: `${value}%` }} />
    </div>
    <div className="sweet-points">{SWEETNESS.map((s) => (
      <button key={s} type="button" aria-label={`sweetness ${s}%`} className={s === value ? "on" : ""} onClick={() => onChange(s)}>{s}%</button>))}</div>
  </div>);
}

/** Drag a topping picture onto the cup to add it; tapping a topping also adds it, tapping an added one removes it. */
export default function Customizer({ drink, toppings, initial, onAdd, onClose, saveLabel = "Add to cart" }: { drink: Drink; toppings: Topping[]; initial?: Config; onAdd: (c: Config) => void; onClose: () => void; saveLabel?: string }) {
  const [ids, setIds] = useState<string[]>(initial?.toppingIds ?? []);
  const [qty, setQty] = useState(initial?.quantity ?? 1);
  const [note, setNote] = useState(initial?.note ?? "");
  const [msg, setMsg] = useState("");
  const [sweetness, setSweetness] = useState(initial?.sweetness ?? 100);
  const [reduced] = useState(prefersReducedMotion);
  const chosen = toppings.filter((t) => ids.includes(t.id));
  const unit = drink.priceCents + chosen.reduce((s, t) => s + t.priceCents, 0);

  function add(id: string) {
    if (ids.includes(id)) return;
    if (ids.length >= MAX_TOPPINGS) { setMsg(`Maximum ${MAX_TOPPINGS} toppings per drink`); return; }
    setMsg(""); setIds([...ids, id]);
  }
  const remove = (id: string) => { setMsg(""); setIds(ids.filter((x) => x !== id)); };
  const toggle = (id: string) => (ids.includes(id) ? remove(id) : add(id));

  return (
    <div role="dialog" aria-label={`Customize ${drink.name}`} className="customizer">
      <h3 className="cz-title">{drink.name} — {baht(drink.priceCents)}</h3>
      <div className="cz-body">
        <div data-testid="cup-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); if (id) add(id); }}
          className="cup-drop">
          <Cup drinkKey={drink.imageKey} toppings={chosen.map((t) => t.imageKey)} sweetness={sweetness} animate reducedMotion={reduced} />
          <div className="cup-hint">Drag a topping here</div>
        </div>
        <div className="cz-side">
          <b>Toppings</b>
          <div className="topping-list">
            {toppings.map((t) => (
              <button key={t.id} type="button" draggable aria-pressed={ids.includes(t.id)} aria-label={`topping ${t.name}`}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)} onClick={() => toggle(t.id)}
                className={ids.includes(t.id) ? "topping on" : "topping"}>
                <ToppingIcon imageKey={t.imageKey} /><span className="t-name">{t.name}</span><span className="t-price">+{baht(t.priceCents)}</span>
              </button>))}
          </div>
          {msg && <p role="alert" className="cz-alert">{msg}</p>}
          <SweetnessSlider value={sweetness} onChange={setSweetness} />
          <label>Qty <input aria-label="quantity" type="number" min={1} max={10} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="qty" /></label>{" "}
          <label>Note <input aria-label="note" maxLength={100} value={note} onChange={(e) => setNote(e.target.value)} placeholder="less ice…" /></label>
          <p>Estimated: <b data-testid="estimate">{baht(unit * qty)}</b> <small>(the server computes the final price)</small></p>
          <button className="btn" onClick={() => onAdd({ drink, quantity: qty, toppingIds: ids, note, sweetness })}>{saveLabel}</button>{" "}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}