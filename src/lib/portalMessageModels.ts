import type { PortalMessageModel } from "@/contexts/PortalContext";
import { fillTemplate, templatePlaceholders, templateValuesProblem } from "@/lib/templateValues";

/** Nome do campo {{n}} para o cliente (o admin define; sem nome, "Campo n"). */
export const fieldLabel = (m: PortalMessageModel, n: number) => m.labels[n - 1]?.trim() || `Campo ${n}`;

/** Texto do modelo com o que o cliente já preencheu; campo vazio aparece como [Nome do campo]. */
export const modelPreview = (m: PortalMessageModel, values: string[]) =>
  fillTemplate(m.body, values, (n) => `[${fieldLabel(m, n)}]`);

/** Primeiro problema do preenchimento (mesma regra do portal-api), ou null. */
export const modelProblem = (m: PortalMessageModel, values: string[]) =>
  templateValuesProblem(m.body, values, templatePlaceholders(m.body).reduce<string[]>((acc, n) => {
    acc[n - 1] = fieldLabel(m, n);
    return acc;
  }, []));

/** Valores com o mesmo tamanho das variáveis do modelo (para salvar/enviar). */
export const modelValues = (m: PortalMessageModel, values: string[]) => {
  const last = Math.max(0, ...templatePlaceholders(m.body));
  return Array.from({ length: last }, (_, i) => (values[i] ?? "").trim());
};
