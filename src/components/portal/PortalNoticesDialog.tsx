import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Info, AlertTriangle, Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { areaLabel, normalizeAreas } from "@/lib/portalAreas";

export interface PortalNotice {
  id: string;
  title: string;
  body: string;
  variant: string;
  blocked_areas?: string[] | null;
  updated_at: string;
}

const VARIANTS: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; ring: string; text: string }> = {
  info: { label: "Informação", icon: Info, ring: "bg-primary/15 ring-primary/30", text: "text-primary" },
  warning: { label: "Atenção", icon: AlertTriangle, ring: "bg-amber-500/15 ring-amber-500/30", text: "text-amber-500" },
  urgent: { label: "Urgente", icon: Megaphone, ring: "bg-destructive/15 ring-destructive/30", text: "text-destructive" },
};

/** Marca por sessão para não repetir o popup a cada troca de aba. */
const seenKey = (n: PortalNotice) => `portal_notice_seen:${n.id}:${n.updated_at}`;

export function PortalNoticesDialog() {
  const [notices, setNotices] = useState<PortalNotice[]>([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("portal_notices" as never)
        .select("id,title,body,variant,blocked_areas,updated_at")
        .eq("is_active", true)
        .order("order_index", { ascending: true })
        .order("created_at", { ascending: true });
      if (cancelled || error) return;
      const rows = ((data ?? []) as unknown as PortalNotice[]).filter((n) => {
        try {
          return sessionStorage.getItem(seenKey(n)) !== "1";
        } catch {
          return true;
        }
      });
      if (!rows.length) return;
      setNotices(rows);
      setIndex(0);
      setOpen(true);
    })();
    return () => { cancelled = true; };
  }, []);

  const current = notices[index];
  if (!current) return null;

  const meta = VARIANTS[current.variant] ?? VARIANTS.info;
  const Icon = meta.icon;
  const isLast = index >= notices.length - 1;

  const advance = () => {
    try { sessionStorage.setItem(seenKey(current), "1"); } catch { /* ignore */ }
    if (isLast) setOpen(false);
    else setIndex((i) => i + 1);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) advance(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1", meta.ring)}>
              <Icon className={cn("h-5 w-5", meta.text)} />
            </div>
            <div className="min-w-0 space-y-1">
              <Badge variant="outline" className="text-[10px] uppercase tracking-wide">{meta.label}</Badge>
              <DialogTitle className="text-lg leading-snug break-words">{current.title || "Aviso"}</DialogTitle>
            </div>
          </div>
        </DialogHeader>

        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{current.body}</p>
        {normalizeAreas(current.blocked_areas).length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="font-medium">Indisponível durante a manutenção</p>
            <p className="text-muted-foreground">{normalizeAreas(current.blocked_areas).map(areaLabel).join(", ")}</p>
          </div>
        )}

        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {notices.length > 1 ? `Aviso ${index + 1} de ${notices.length}` : ""}
          </span>
          <Button onClick={advance}>{isLast ? "Entendi" : "Próximo"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
