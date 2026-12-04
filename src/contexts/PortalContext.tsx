import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { getErrorMessage } from "@/lib/errors";
import { supabase } from "@/integrations/supabase/client";

interface ClientProfile {
  id: string;
  name: string;
  whatsapp_name: string;
  profile_photo_url: string;
  preferred_ddd: string;
  profile_configured: boolean;
  default_copy?: string;
}

interface Submission {
  id: string;
  message_text: string;
  media_url: string;
  offer_link: string;
  contact_list_url: string;
  status: string;
  created_at: string;
  scheduled_time?: string;
  dispatch_date?: string | null;
  dispatch_id?: string | null;
  action_name?: string | null;
  demand_status?: string | null;
  demand_id?: string | null;
}

export interface PortalDispatch {
  id: string;
  date: string;
  scheduled_time: string;
  status: string;
  copy: string;
  quantity: number;
  sale_price: number;
  credit_used: number;
  executed_at: string | null;
  created_at: string;
  contact_list_url: string;
  creative_url: string;
  link: string;
}

export interface PortalReport {
  id: string;
  dispatch_id: string;
  quantity_sent: number;
  delivered: number;
  failures: number;
  delivery_rate: number;
  view_rate: number;
  date: string;
}

export interface PortalManualReport {
  id: string;
  client_id: string | null;
  client_name: string;
  name?: string | null;
  date: string;
  sent: number;
  delivered: number;
  failures?: number;
  delivery_rate?: number;
  demand_id?: string | null;
  unit_price?: number | null;
  saved_at: string;
}

export interface PortalOverview {
  credit_balance: number;
  submissions: Submission[];
  dispatches: PortalDispatch[];
  reports: PortalReport[];
  manual_reports?: PortalManualReport[];
  /** Totais de todos os relatórios somados no banco (portal-api novo). */
  report_totals?: { sent: number; delivered: number; failures: number; reports: number } | null;
}

export interface ResponsibleInfo {
  id: string;
  name: string;
  email: string | null;
}

interface PortalContextValue {
  token: string | null;
  profile: ClientProfile | null;
  responsible: ResponsibleInfo | null;
  submissions: Submission[];
  overview: PortalOverview | null;
  loading: boolean;
  error: string | null;
  switching: boolean;
  updateProfile: (data: { whatsapp_name: string; profile_photo_url: string; preferred_ddd: string }) => Promise<void>;
  submitDispatch: (data: any) => Promise<void>;
  updateSubmission: (id: string, data: any) => Promise<void>;
  loadOverview: () => Promise<void>;
  /** Recarrega o overview só se a última carga tiver mais de maxAgeMs. */
  ensureFreshOverview: (maxAgeMs?: number) => Promise<void>;
  uploadFile: (file: File, prefix: string, onProgress?: (pct: number) => void) => Promise<UploadResult>;
  requestChange: (submissionId: string, message: string) => Promise<void>;
  deleteSubmission: (id: string) => Promise<void>;
  listPresets: () => Promise<DemandPreset[]>;
  savePreset: (data: { id?: string; name: string; description?: string; payload: any }) => Promise<DemandPreset>;
  deletePreset: (id: string) => Promise<void>;
  /** Módulos de horário de uma data, com vagas (portal-api "time-slots"). */
  loadTimeSlots: (date: string) => Promise<PortalTimeSlots>;
  /** Modelos de mensagem ativos no portal (portal-api "message-models"). */
  loadMessageModels: () => Promise<PortalMessageModel[]>;
}

/** Modelo de mensagem do admin: o cliente preenche só as variáveis {{n}} do texto. */
export interface PortalMessageModel {
  id: string;
  name: string;
  description: string;
  body: string;
  /** Nome de cada variável, na ordem ({{1}} = posição 0). */
  labels: string[];
  /** Exemplo de cada campo (dica no portal). */
  examples?: string[];
  mediaType: "TEXT" | "IMAGE" | "VIDEO";
}

/** Módulos de horário de uma data. enabled=false: o portal usa horário livre. */
export interface PortalTimeSlots {
  enabled: boolean;
  leadHours?: number;
  slots: { start: string; end: string; remaining: number; available: boolean; tooSoon: boolean }[];
}

export interface DemandPreset {
  id: string;
  name: string;
  description: string;
  payload: any;
  updated_at: string;
}

export interface UploadResult {
  url: string;
  storagePath: string;
  bucket: string;
  mimeType: string;
  fileName: string;
  driveFileId?: string;
  driveWebViewLink?: string;
}

const PortalContext = createContext<PortalContextValue | null>(null);

/**
 * Versão enxuta de PortalContext.tsx (vss-disparos-manager) para o portal
 * do cliente final white-label: só modo autenticado, um único responsible
 * (sem troca de carteira — cada cliente final tem exatamente um). O
 * `responsible_id_for_user` e o `portal-api` são os mesmos do app admin.
 */
export function PortalProvider({ children }: { children: ReactNode }) {
  const token: string | null = null;
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [responsible, setResponsible] = useState<ResponsibleInfo | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [overview, setOverview] = useState<PortalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const loadedOnceRef = useRef(false);
  const overviewInflightRef = useRef<Promise<void> | null>(null);
  const overviewLoadedAtRef = useRef(0);

  const baseUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/portal-api`;
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  const buildAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { apikey };
    let access: string | undefined;
    const { data } = await supabase.auth.getSession();
    access = data.session?.access_token;
    if (!access) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      access = refreshed.session?.access_token;
    }
    if (access) headers["Authorization"] = `Bearer ${access}`;
    return headers;
  }, [apikey]);

  const callApi = useCallback(async (action: string, body?: any) => {
    const url = `${baseUrl}?${new URLSearchParams({ action })}`;
    let res: Response;
    const authHeaders = await buildAuthHeaders();
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(body || {}),
      });
    } catch {
      throw new Error("Erro de conexão. Verifique sua internet.");
    }
    let json: any;
    try {
      json = await res.json();
    } catch {
      throw new Error("Resposta inválida do servidor.");
    }
    if (!res.ok) {
      // status vai junto: 409 = horário lotado/fora do prazo (o formulário volta à etapa de horário).
      throw Object.assign(new Error(json.error || "Erro desconhecido"), { status: res.status });
    }
    return json;
  }, [baseUrl, buildAuthHeaders]);

  const uploadFile = useCallback(async (file: File, prefix: string, onProgress?: (pct: number) => void): Promise<UploadResult> => {
    const MAX_SIZE = 20 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      throw new Error(`Arquivo muito grande (${(file.size / 1024 / 1024).toFixed(1)}MB). Máximo permitido: 20MB.`);
    }
    const url = `${baseUrl}?${new URLSearchParams({ action: "upload-file" })}`;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("prefix", prefix);
    const authHeaders = await buildAuthHeaders();
    const json: any = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      for (const [k, v] of Object.entries(authHeaders)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        let parsed: any;
        try { parsed = JSON.parse(xhr.responseText); }
        catch { return reject(new Error("O servidor não respondeu corretamente. O arquivo pode ser muito grande — tente um menor.")); }
        if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(parsed.error || "Erro no upload"));
        resolve(parsed);
      };
      xhr.onerror = () => reject(new Error("Erro de conexão. Verifique sua internet e tente novamente."));
      xhr.send(formData);
    });
    return {
      url: json.url,
      storagePath: json.storagePath || "",
      bucket: json.bucket || "client-uploads",
      mimeType: json.mimeType || file.type,
      fileName: json.fileName || file.name,
      driveFileId: json.driveFileId || undefined,
      driveWebViewLink: json.driveWebViewLink || undefined,
    };
  }, [baseUrl, buildAuthHeaders]);

  const loadProfileAndOverview = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    try {
      setError(null);
      if (!loadedOnceRef.current) setLoading(true);
      else setSwitching(true);
      const [profileData, ov] = await Promise.all([
        callApi("get-profile"),
        callApi("get-overview").catch(() => null),
      ]);
      if (reqId !== requestIdRef.current) return;
      loadedOnceRef.current = true;
      overviewLoadedAtRef.current = Date.now();
      setProfile(profileData);
      if (ov) {
        setOverview(ov);
        setSubmissions(Array.isArray(ov.submissions) ? ov.submissions : []);
      } else {
        setOverview(null);
        setSubmissions([]);
      }
    } catch (e: unknown) {
      if (reqId !== requestIdRef.current) return;
      setError(getErrorMessage(e));
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        setSwitching(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callApi]);

  // Uma só requisição em voo por vez: realtime, polling, foco da aba e
  // telas que pedem atualização ao mesmo tempo reaproveitam a mesma chamada.
  const loadOverview = useCallback(async () => {
    if (overviewInflightRef.current) return overviewInflightRef.current;
    const p = (async () => {
      try {
        const data = await callApi("get-overview");
        overviewLoadedAtRef.current = Date.now();
        setOverview(data);
        if (Array.isArray(data?.submissions)) setSubmissions(data.submissions);
      } catch (e) {
        console.error(e);
      } finally {
        overviewInflightRef.current = null;
      }
    })();
    overviewInflightRef.current = p;
    return p;
  }, [callApi]);

  const ensureFreshOverview = useCallback(async (maxAgeMs = 30_000) => {
    if (Date.now() - overviewLoadedAtRef.current < maxAgeMs) return;
    await loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadProfileAndOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime + polling: reflete mudanças de status feitas pela equipe.
  // O realtime é filtrado pelo responsável do cliente — sem filtro, cada
  // alteração em QUALQUER demanda do sistema fazia todos os clientes
  // online recarregarem o overview ao mesmo tempo.
  const responsibleId = responsible?.id;
  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible") return;
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { loadOverview(); }, 1500);
    };
    const channel = responsibleId
      ? supabase
          .channel(`portal-demands-${responsibleId}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "daily_demands", filter: `responsible_id=eq.${responsibleId}` }, scheduleRefresh)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "client_submissions", filter: `responsible_id=eq.${responsibleId}` }, scheduleRefresh)
          .subscribe()
      : null;
    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible") loadOverview();
    }, 300_000);
    let lastHiddenAt = 0;
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        lastHiddenAt = Date.now();
        return;
      }
      if (Date.now() - lastHiddenAt > 30_000) ensureFreshOverview(30_000);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadOverview, ensureFreshOverview, responsibleId]);

  // Carrega o responsável vinculado ao usuário logado.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // getSession é local (não vai ao servidor de auth como getUser).
      const { data: sessData } = await supabase.auth.getSession();
      const uid = sessData.session?.user?.id;
      if (!uid) return;
      const { data: respId } = await supabase.rpc("responsible_id_for_user", { _uid: uid });
      if (cancelled) return;
      if (respId) {
        const { data } = await supabase
          .from("responsibles")
          .select("id, name, email")
          .eq("id", respId as string)
          .maybeSingle();
        if (!cancelled && data) setResponsible(data as ResponsibleInfo);
        return;
      }
      const { data } = await supabase
        .from("responsibles")
        .select("id, name, email")
        .eq("auth_user_id", uid)
        .maybeSingle();
      if (!cancelled && data) setResponsible(data as ResponsibleInfo);
    })();
    return () => { cancelled = true; };
  }, []);

  const updateProfile = async (data: { whatsapp_name: string; profile_photo_url: string; preferred_ddd: string }) => {
    await callApi("update-profile", data);
    await loadProfileAndOverview();
  };

  const submitDispatch = async (data: any) => {
    await callApi("submit", data);
    await loadOverview();
  };

  const updateSubmission = async (id: string, data: any) => {
    await callApi("update-submission", { id, ...data });
    await loadOverview();
  };

  const requestChange = async (submissionId: string, message: string) => {
    await callApi("request-change", { submissionId, message });
    await loadOverview();
  };

  const deleteSubmission = async (id: string) => {
    await callApi("delete-submission", { id });
    await loadOverview();
  };

  const listPresets = useCallback(async (): Promise<DemandPreset[]> => {
    const res = await callApi("list-presets");
    return Array.isArray(res) ? (res as DemandPreset[]) : [];
  }, [callApi]);

  const savePreset = useCallback(
    async (data: { id?: string; name: string; description?: string; payload: any }): Promise<DemandPreset> =>
      (await callApi("save-preset", data)) as DemandPreset,
    [callApi],
  );

  const deletePreset = useCallback(async (id: string) => { await callApi("delete-preset", { id }); }, [callApi]);

  const loadMessageModels = useCallback(async (): Promise<PortalMessageModel[]> => {
    const res = await callApi("message-models");
    return Array.isArray(res) ? (res as PortalMessageModel[]) : [];
  }, [callApi]);

  const loadTimeSlots = useCallback(
    async (date: string): Promise<PortalTimeSlots> => (await callApi("time-slots", { date })) as PortalTimeSlots,
    [callApi],
  );

  const value = useMemo<PortalContextValue>(() => ({
    token, profile, responsible, submissions, overview, loading, error, switching,
    updateProfile, submitDispatch, updateSubmission, loadOverview, ensureFreshOverview, uploadFile,
    requestChange, deleteSubmission,
    listPresets, savePreset, deletePreset, loadTimeSlots, loadMessageModels,
  }), [token, profile, responsible, submissions, overview, loading, error, switching, loadOverview, ensureFreshOverview, uploadFile, listPresets, savePreset, deletePreset, loadTimeSlots, loadMessageModels]);

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortalContext() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortalContext must be used inside PortalProvider");
  return ctx;
}
