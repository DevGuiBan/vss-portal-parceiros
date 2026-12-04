import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { blockedAreaMap, type BlockingNotice, type PortalArea } from "@/lib/portalAreas";

const POLL_MS = 60_000;

/**
 * Áreas do portal bloqueadas por avisos ativos. Atualiza a cada minuto e
 * quando a aba volta ao foco, para o bloqueio entrar e sair sem recarregar.
 * Se a consulta falhar, mantém o último estado conhecido — a barreira real
 * está no servidor (portal-api e triggers), então isso só afeta a tela.
 */
export function usePortalBlocks() {
  const [notices, setNotices] = useState<BlockingNotice[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("portal_notices" as never)
      .select("id,title,body,blocked_areas")
      .eq("is_active", true)
      .order("order_index", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) return;
    setNotices((data ?? []) as unknown as BlockingNotice[]);
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", load);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", load);
    };
  }, [load]);

  const blocked = useMemo(() => blockedAreaMap(notices), [notices]);
  const noticeFor = useCallback((area: PortalArea | undefined) => (area ? blocked.get(area) ?? null : null), [blocked]);

  return { blocked, noticeFor, reload: load };
}
