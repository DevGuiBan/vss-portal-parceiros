// Cópia de biz-blast-manager/supabase/functions/_shared/template-values.ts (mesma regra
// do portal-api). Ao mudar lá, mude aqui também.
// Modelos de mensagem do portal: o cliente preenche só as variáveis {{n}} de
// um texto aprovado pelo admin. Usado no portal (prévia/validação) e no
// portal-api (validação final e montagem do texto) — sem dependências de Deno.

/** Limite do corpo de template do WhatsApp. */
export const TEMPLATE_BODY_MAX = 1024;

/** Números das variáveis do texto, sem repetição e em ordem ({{1}}, {{2}}…). */
export function templatePlaceholders(body: string): number[] {
  const found = new Set<number>();
  const re = /\{\{\s*(\d+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body || ""))) found.add(parseInt(m[1], 10));
  return [...found].sort((a, b) => a - b);
}

/**
 * A Meta recusa variável com quebra de linha, tab ou 4+ espaços seguidos:
 * vira espaço simples enquanto o cliente digita/cola.
 */
export function normalizeTemplateValue(v: unknown): string {
  return String(v ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\r\n\t\u000b\u000c\u2028\u2029]+/g, " ")
    .replace(/ {4,}/g, "   ");
}

/** Texto final com cada {{n}} trocado pelo valor (values[n-1]); vazio usa `fallback(n)`. */
export function fillTemplate(body: string, values: string[], fallback: (n: number) => string = (n) => `{{${n}}}`): string {
  return (body || "").replace(/\{\{\s*(\d+)\s*\}\}/g, (_, d) => {
    const n = parseInt(d, 10);
    const v = (values[n - 1] ?? "").trim();
    return v || fallback(n);
  });
}

/** Primeiro problema no preenchimento (com o nome do campo), ou null. */
export function templateValuesProblem(body: string, values: unknown, labels: string[] = []): string | null {
  const list = Array.isArray(values) ? values.map((v) => normalizeTemplateValue(v).trim()) : [];
  for (const n of templatePlaceholders(body)) {
    if (!list[n - 1]) return `Preencha o campo "${labels[n - 1]?.trim() || `Variável ${n}`}".`;
  }
  const len = fillTemplate(body, list).length;
  if (len > TEMPLATE_BODY_MAX) {
    return `A mensagem ficou com ${len} caracteres; o limite do WhatsApp é ${TEMPLATE_BODY_MAX}. Encurte os campos.`;
  }
  return null;
}
