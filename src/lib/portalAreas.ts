/**
 * Áreas do portal do cliente que um aviso pode bloquear durante manutenção.
 * As chaves são as mesmas aceitas pela coluna portal_notices.blocked_areas
 * (CHECK na migration 20261118120000) e checadas na portal-api e nas
 * triggers de channel_demands/channel_demand_presets.
 */
export type PortalArea =
  | "whatsapp_new"
  | "whatsapp_presets"
  | "whatsapp_mine"
  | "channel_new"
  | "channel_presets"
  | "channel_mine"
  | "sanitizer"
  | "consolidated"
  | "api";

export interface PortalAreaMeta {
  key: PortalArea;
  label: string;
  group: "WhatsApp" | "SMS & Telefonia" | "Outros";
  /** Área de consulta: bloqueada fica só leitura em vez de sair do ar. */
  readOnlyWhenBlocked?: boolean;
}

export const PORTAL_AREAS: PortalAreaMeta[] = [
  { key: "whatsapp_new", label: "Nova Demanda", group: "WhatsApp" },
  { key: "whatsapp_presets", label: "Modelos de Demanda", group: "WhatsApp" },
  { key: "whatsapp_mine", label: "Minhas Solicitações", group: "WhatsApp", readOnlyWhenBlocked: true },
  { key: "channel_new", label: "Nova Demanda", group: "SMS & Telefonia" },
  { key: "channel_presets", label: "Modelos de Demanda", group: "SMS & Telefonia" },
  { key: "channel_mine", label: "Minhas Solicitações", group: "SMS & Telefonia", readOnlyWhenBlocked: true },
  { key: "consolidated", label: "Consolidado Diário", group: "Outros" },
  { key: "sanitizer", label: "Higienizador", group: "Outros" },
  // Só no servidor: a client-api responde 503 enquanto bloqueada.
  { key: "api", label: "API de analíticos", group: "Outros" },
];

const AREA_KEYS = new Set<string>(PORTAL_AREAS.map((a) => a.key));

/** Atalho "bloquear envio de demandas". */
export const DEMAND_SUBMISSION_AREAS: PortalArea[] = ["whatsapp_new", "channel_new"];

/** Aba do portal (ClientPortal) → área bloqueável. Abas fora daqui nunca bloqueiam. */
export const TAB_AREA: Record<string, PortalArea> = {
  consolidated: "consolidated",
  new: "whatsapp_new",
  presets: "whatsapp_presets",
  mine: "whatsapp_mine",
  "channel-new": "channel_new",
  "channel-presets": "channel_presets",
  "channel-mine": "channel_mine",
  sanitizer: "sanitizer",
};

export function areaLabel(key: string): string {
  const meta = PORTAL_AREAS.find((a) => a.key === key);
  if (!meta) return key;
  return meta.group === "Outros" ? meta.label : `${meta.label} (${meta.group})`;
}

/** Mantém só chaves conhecidas, sem repetição e na ordem de PORTAL_AREAS. */
export function normalizeAreas(areas: readonly string[] | null | undefined): PortalArea[] {
  const set = new Set((areas ?? []).filter((a) => AREA_KEYS.has(a)));
  return PORTAL_AREAS.map((a) => a.key).filter((k) => set.has(k));
}

export interface BlockingNotice {
  id: string;
  title: string;
  body: string;
  blocked_areas: string[] | null;
}

/** Área → primeiro aviso ativo que a bloqueia (a lista já vem na ordem de exibição). */
export function blockedAreaMap<T extends BlockingNotice>(notices: readonly T[]): Map<PortalArea, T> {
  const map = new Map<PortalArea, T>();
  for (const n of notices) {
    for (const a of normalizeAreas(n.blocked_areas)) {
      if (!map.has(a)) map.set(a, n);
    }
  }
  return map;
}
