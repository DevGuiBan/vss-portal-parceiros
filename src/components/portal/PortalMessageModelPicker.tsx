import { Fragment } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PortalMessageModel } from "@/contexts/PortalContext";
import { fieldLabel } from "@/lib/portalMessageModels";
import {
  TEMPLATE_BODY_MAX,
  fillTemplate,
  normalizeTemplateValue,
  templatePlaceholders,
} from "@/lib/templateValues";

/** Texto fixo do modelo com cada variável destacada pelo nome do campo. */
function ModelBody({ model }: { model: PortalMessageModel }) {
  const parts = model.body.split(/(\{\{\s*\d+\s*\}\})/g);
  return (
    <div className="rounded-md border bg-muted/30 p-3 text-sm whitespace-pre-wrap leading-relaxed">
      {parts.map((p, i) => {
        const m = p.match(/^\{\{\s*(\d+)\s*\}\}$/);
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        return (
          <span key={i} className="rounded bg-primary/15 text-primary px-1 font-medium">
            {fieldLabel(model, Number(m[1]))}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Mensagem a partir dos modelos do admin: o cliente escolhe o modelo e
 * preenche só os campos — o texto fixo (já aprovado) não muda.
 */
export function PortalMessageModelPicker({
  models,
  modelId,
  values,
  onChange,
}: {
  models: PortalMessageModel[];
  modelId: string;
  values: string[];
  onChange: (modelId: string, values: string[]) => void;
}) {
  const model = models.find((m) => m.id === modelId) ?? null;
  const vars = model ? templatePlaceholders(model.body) : [];
  const length = model ? fillTemplate(model.body, values, () => "").length : 0;

  return (
    <div className="space-y-3">
      <Select value={modelId} onValueChange={(id) => onChange(id, [])}>
        <SelectTrigger>
          <SelectValue placeholder="Escolha um modelo de mensagem" />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {model && (
        <>
          {model.description && <p className="text-xs text-muted-foreground">{model.description}</p>}
          <ModelBody model={model} />
          {vars.map((n) => (
            <div key={n} className="space-y-1.5">
              <Label htmlFor={`model-field-${n}`}>{fieldLabel(model, n)} *</Label>
              <Textarea
                id={`model-field-${n}`}
                rows={2}
                value={values[n - 1] ?? ""}
                placeholder={model.examples?.[n - 1]?.trim() ? `Ex.: ${model.examples[n - 1].trim()}` : `Escreva aqui: ${fieldLabel(model, n).toLowerCase()}`}
                onKeyDown={(e) => {
                  // Variável de template não aceita quebra de linha.
                  if (e.key === "Enter") e.preventDefault();
                }}
                onChange={(e) => {
                  const next = [...values];
                  next[n - 1] = normalizeTemplateValue(e.target.value);
                  onChange(model.id, next);
                }}
              />
            </div>
          ))}
          <p className={`text-xs text-right ${length > TEMPLATE_BODY_MAX ? "text-destructive" : "text-muted-foreground"}`}>
            {length}/{TEMPLATE_BODY_MAX} caracteres
          </p>
        </>
      )}
    </div>
  );
}
