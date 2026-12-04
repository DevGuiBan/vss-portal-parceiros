import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortal } from "@/hooks/usePortal";
import { cn } from "@/lib/utils";
import type { PortalTimeSlots } from "@/contexts/PortalContext";

type SlotInfo = PortalTimeSlots["slots"][number];

const slotStatus = (s: SlotInfo) => {
  if (s.tooSoon) return "prazo encerrado";
  if (s.remaining === 0) return "lotado";
  return `${s.remaining} ${s.remaining === 1 ? "vaga" : "vagas"}`;
};

/**
 * Horário do disparo. Com os módulos ligados no admin, o cliente escolhe um
 * módulo com vaga (a vaga é garantida no banco ao enviar); desligados, segue o
 * campo de horário livre. `refreshKey` recarrega as vagas (ex.: após "lotado").
 */
export function PortalTimeSlotPicker({
  token,
  date,
  value,
  onChange,
  onModeChange,
  refreshKey = 0,
}: {
  token: string | null;
  date: Date | undefined;
  value: string;
  onChange: (v: string) => void;
  onModeChange?: (slotsEnabled: boolean) => void;
  refreshKey?: number;
}) {
  const { loadTimeSlots } = usePortal(token);
  // As vagas ficam presas à data que as trouxe: ao trocar de data (ou se a busca
  // falhar) nunca se mostram cartões de outro dia.
  const [loaded, setLoaded] = useState<{ day: string; res: PortalTimeSlots } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const day = date ? format(date, "yyyy-MM-dd") : "";
  const data = loaded && loaded.day === day ? loaded.res : null;

  useEffect(() => {
    if (!day) return;
    let alive = true;
    setLoading(true);
    setFailed(false);
    loadTimeSlots(day)
      .then((res) => alive && setLoaded({ day, res }))
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [day, refreshKey, retry, loadTimeSlots]);

  const enabled = !!data?.enabled;
  useEffect(() => onModeChange?.(enabled), [enabled, onModeChange]);

  // Trocou a data (ou a vaga acabou): horário que não é mais um módulo livre sai.
  useEffect(() => {
    if (data?.enabled && value && !data.slots.some((s) => s.start === value && s.available)) onChange("");
  }, [data, value, onChange]);

  if (!date) {
    return <p className="text-sm text-muted-foreground">Escolha a data para ver os horários.</p>;
  }
  if (!data) {
    // Sem as vagas desta data não dá para saber se vale módulo ou horário livre.
    return failed ? (
      <div className="space-y-2">
        <p className="text-sm text-destructive">Não foi possível carregar os horários desta data.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setRetry((k) => k + 1)}>
          <RotateCw className="h-3.5 w-3.5 mr-1" /> Tentar de novo
        </Button>
      </div>
    ) : (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando horários…
      </p>
    );
  }
  const failedMsg = failed && (
    <p className="text-xs text-destructive">Não foi possível atualizar as vagas. Elas podem estar desatualizadas.</p>
  );
  if (!enabled) {
    return (
      <div className="space-y-1">
        <Input type="time" aria-label="Horário" value={value} onChange={(e) => onChange(e.target.value)} />
        {failedMsg}
      </div>
    );
  }
  const slots = data.slots;
  return (
    <div className="space-y-2">
      {loading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Atualizando vagas…
        </p>
      )}
      {slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem horários nesse dia. Escolha outra data.</p>
      ) : (
        <div role="radiogroup" aria-label="Horário" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {slots.map((s) => {
            const selected = value === s.start;
            return (
              <button
                key={s.start}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!s.available}
                onClick={() => onChange(s.start)}
                className={cn(
                  "rounded-md border px-3 py-2 text-left transition-colors",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                  selected
                    ? "border-primary bg-primary/15 ring-1 ring-primary"
                    : "border-border bg-muted/20 hover:border-primary/60 hover:bg-primary/5",
                )}
              >
                <span className="block text-sm font-semibold">
                  {s.start} às {s.end}
                </span>
                <span className={cn("block text-xs", s.available ? "text-primary" : "text-muted-foreground")}>
                  {slotStatus(s)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {failedMsg}
      {!loading && slots.length > 0 && !slots.some((s) => s.available) && (
        <p className="text-xs text-muted-foreground">Todos os horários desse dia estão ocupados. Escolha outra data.</p>
      )}
      {typeof data.leadHours === "number" && data.leadHours > 0 && (
        <p className="text-xs text-muted-foreground">
          Os horários fecham {data.leadHours}h antes do início, para nossa equipe preparar o disparo.
        </p>
      )}
    </div>
  );
}
