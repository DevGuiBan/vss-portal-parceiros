import { Card, CardContent } from "@/components/ui/card";
import { Wrench } from "lucide-react";
import type { BlockingNotice } from "@/lib/portalAreas";

/** Substitui o conteúdo de uma área bloqueada por um aviso de manutenção. */
export function PortalMaintenancePanel({ notice, areaName }: { notice: BlockingNotice; areaName: string }) {
  return (
    <div className="mx-auto max-w-xl pt-6 sm:pt-12">
      <Card className="glass border-amber-500/40 shadow-card">
        <CardContent className="space-y-3 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-500/30">
            <Wrench className="h-6 w-6 text-amber-500" />
          </div>
          <h2 className="text-lg font-semibold">{areaName} está em manutenção</h2>
          {notice.title && <p className="font-medium">{notice.title}</p>}
          {notice.body && (
            <p className="whitespace-pre-wrap text-left text-sm leading-relaxed text-muted-foreground sm:text-center">
              {notice.body}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            A área volta a funcionar sozinha quando a manutenção terminar, sem precisar recarregar a página.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

/** Faixa no topo de uma área de consulta bloqueada: dá para ver, não para alterar. */
export function PortalReadOnlyBanner({ notice }: { notice: BlockingNotice }) {
  return (
    <div className="mx-auto mb-4 flex max-w-6xl items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
      <div className="min-w-0">
        <p className="font-medium">
          Em manutenção{notice.title ? `: ${notice.title}` : ""}
        </p>
        <p className="text-muted-foreground">
          Você pode consultar suas solicitações, mas excluir, enviar arquivos e pedir alterações ficam
          indisponíveis até o fim da manutenção.
        </p>
      </div>
    </div>
  );
}
