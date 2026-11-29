// PROTOTYPE — throwaway glue between the app layout and the variants.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { PrototypeSwitcher } from "~/components/prototype-switcher";
import { useNotifications, VARIANTS, VARIANT_NAMES, type Variant } from "./mock-store";
import { VariantASidebarEntry, VariantBHeader, VariantCSidebarEntry } from "./variants";

// The variant survives in-app navigation (links drop ?variant=) via localStorage.
export function useVariant(): Variant {
  const [params] = useSearchParams();
  const fromUrl = params.get("variant") as Variant | null;
  const [v, setV] = useState<Variant>("A");
  useEffect(() => {
    let next: Variant | null = fromUrl && VARIANTS.includes(fromUrl) ? fromUrl : null;
    try {
      if (next) localStorage.setItem("notif-proto-variant", next);
      else next = (localStorage.getItem("notif-proto-variant") as Variant) ?? "A";
    } catch {}
    setV(next ?? "A");
  }, [fromUrl]);
  return v;
}

export function SidebarSlot({ variant }: { variant: Variant }) {
  if (variant === "A") return <VariantASidebarEntry />;
  if (variant === "C") return <VariantCSidebarEntry />;
  return null;
}

export function HeaderSlot({ variant }: { variant: Variant }) {
  return variant === "B" ? <VariantBHeader /> : null;
}

export function Switcher({ variant }: { variant: Variant }) {
  const { simulateArrival, unread, unseen, items } = useNotifications();
  return (
    <PrototypeSwitcher
      variants={VARIANTS}
      names={VARIANT_NAMES}
      current={variant}
      onSimulate={simulateArrival}
      stateLine={`unread ${unread} · unseen ${unseen} · total ${items.length}`}
    />
  );
}
