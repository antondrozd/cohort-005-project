// PROTOTYPE — throwaway floating variant switcher (see prototype skill, UI.md).
import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, Zap } from "lucide-react";

export function PrototypeSwitcher({
  variants,
  names,
  current,
  onSimulate,
  stateLine,
}: {
  variants: readonly string[];
  names: Record<string, string>;
  current: string;
  onSimulate?: () => void;
  stateLine?: string;
}) {
  const [params, setParams] = useSearchParams();

  function go(delta: number) {
    const i = variants.indexOf(current);
    const next = variants[(i + delta + variants.length) % variants.length];
    const p = new URLSearchParams(params);
    p.set("variant", next);
    setParams(p, { replace: true, preventScrollReset: true });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (process.env.NODE_ENV === "production") return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-1 rounded-full bg-zinc-900 px-2 py-1.5 text-sm text-white shadow-2xl ring-2 ring-fuchsia-500">
      <button onClick={() => go(-1)} className="rounded-full p-1 hover:bg-white/15"><ChevronLeft className="size-4" /></button>
      <span className="min-w-44 text-center font-medium">
        {current} <span className="text-white/60">({names[current]})</span>
      </span>
      <button onClick={() => go(1)} className="rounded-full p-1 hover:bg-white/15"><ChevronRight className="size-4" /></button>
      {onSimulate && (
        <button onClick={onSimulate} className="ml-1 flex items-center gap-1 rounded-full bg-fuchsia-600 px-3 py-1 text-xs font-semibold hover:bg-fuchsia-500">
          <Zap className="size-3" /> Simulate arrival
        </button>
      )}
      {stateLine && <span className="ml-2 pr-2 font-mono text-[11px] text-white/70">{stateLine}</span>}
    </div>
  );
}
