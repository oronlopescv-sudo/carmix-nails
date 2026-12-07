"use server";

// Publicidade pelo WhatsApp: escrever a novidade, prévia ao número do estúdio
// e envio de uma vez a todas as clientes com marcações (espaçado no servidor
// de envio). Cada campanha fica registada — nada fica por registar.

import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  WA_API_URL,
  WA_API_KEY,
  WA_PAINEL_SESSION,
  WA_LIMITE,
  waAudiencia,
  normTelefone,
} from "@/lib/wa";
import type { ActionResult } from "@/types/actions";

// Chamada ao servidor de envio. Falta de configuração é dita com clareza.
async function waChamar(rota: string, corpo: Record<string, unknown>): Promise<{ status: number; dados: Record<string, unknown> }> {
  if (!WA_API_URL || !WA_API_KEY) {
    return { status: 0, dados: { erro: "O envio por WhatsApp ainda não está ligado no servidor (falta a chave de envio)." } };
  }
  const r = await fetch(`${WA_API_URL}${rota}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${WA_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sessao: WA_PAINEL_SESSION, ...corpo }),
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  let dados: Record<string, unknown> = {};
  try { dados = JSON.parse(await r.text()); } catch {}
  return { status: r.status, dados };
}

export async function estadoWhatsappAction(): Promise<ActionResult<{ estado: string; qr: string | null }>> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  const { status, dados } = await waChamar("/wa/painel/estado", {});
  if (status !== 200) {
    return { ok: false, error: String(dados.erro || `O servidor de envio respondeu ${status}.`) };
  }
  const qr = typeof dados.qr === "string" ? dados.qr : null;
  return { ok: true, estado: String(dados.estado || "desconhecido"), qr };
}

export async function ligarWhatsappAction(): Promise<ActionResult<{ estado: string; qr: string | null }>> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  const { status, dados } = await waChamar("/wa/painel/liga", {});
  if (status !== 200) {
    return { ok: false, error: String(dados.erro || `Não foi possível pedir o QR (${status}).`) };
  }
  const qr = typeof dados.qr === "string" ? dados.qr : null;
  const estado = String(dados.estado || (qr ? "qr_pendente" : "desconhecido"));
  await logAudit({ userId: user.id, action: "whatsapp.ligar", entity: "settings", meta: { estado, comQr: !!qr } });
  return { ok: true, estado, qr };
}

// Prévia: uma mensagem, ao número que o próprio indica (o dele, por norma).
export async function sendWaPreviewAction(input: unknown): Promise<ActionResult<{ para: string }>> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  const { message, numero } = (input ?? {}) as { message?: unknown; numero?: unknown };
  const texto = typeof message === "string" ? message.trim() : "";
  const num = normTelefone(typeof numero === "string" ? numero : "");
  if (texto.length < 10 || texto.length > 1500) return { ok: false, error: "Escreve a mensagem (10 a 1500 caracteres)." };
  if (!num || num.length < 9) return { ok: false, error: "Indica o teu número (ex.: 9xxxxxx ou 2389xxxxxx)." };
  const { dados, status } = await waChamar("/wa/painel/enviar-lote", {
    contatos: [{ nome: "Prévia (estúdio)", whatsapp: num, texto }],
  });
  if (status !== 200) {
    return { ok: false, error: String(dados.erro || `O envio da prévia falhou (${status}).`) };
  }
  await logAudit({ userId: user.id, action: "whatsapp.preview", entity: "wa_campaign", meta: { para: num } });
  return { ok: true, para: num };
}

export async function sendWaCampaignAction(input: unknown): Promise<ActionResult<{ sent: number; failed: number; total: number }>> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };

  const { message } = (input ?? {}) as { message?: unknown };
  const texto = typeof message === "string" ? message.trim() : "";
  if (texto.length < 10 || texto.length > 1500) return { ok: false, error: "Escreve a mensagem (10 a 1500 caracteres)." };

  const alvos = await waAudiencia();
  if (alvos.length === 0) {
    return { ok: false, error: "Nenhuma cliente com marcações e telemóvel registado." };
  }
  if (alvos.length > WA_LIMITE) {
    return { ok: false, error: `Este envio vai por lotes até ${WA_LIMITE} — tens ${alvos.length} clientes. Fala com quem trata do sistema para partir em lotes.` };
  }

  const linha = `${texto}\n\nNão queres mais novidades? Sair: ${process.env.WA_LINK_SAIDA || "https://carmixnails.cv/nao-receber"}`;
  const contatos = alvos.map((a) => ({
    nome: a.nome,
    whatsapp: a.whatsapp,
    texto: `${linha}?token=${a.token}`,
  }));

  // Registo ANTES do envio: se algo falhar a meio, o histórico mostra o que partiu.
  const cam = await db.waCampaign.create({
    data: { message: texto, recipients: alvos.length, sent: 0, failed: 0, sentBy: user.email || "12345" },
  });

  const { dados, status } = await waChamar("/wa/painel/enviar-lote", { contatos });
  const enviados = typeof dados.enviados === "number" ? dados.enviados : 0;
  const falhas = Array.isArray(dados.falhas) ? (dados.falhas as Array<{ c?: string; erro?: string }>) : [];

  if (status !== 200 && !dados.enviados) {
    await db.waCampaign.update({ where: { id: cam.id }, data: { failed: falhas.length, failedPhones: falhas.map((f) => `${String(f.c ?? "")} (${f.erro})`).join("; ") } });
    return { ok: false, error: String(dados.erro || `O servidor de envio respondeu ${status} — nada partiu; a campanha fica no histórico como falhada.`) };
  }

  await db.waCampaign.update({
    where: { id: cam.id },
    data: {
      sent: enviados,
      failed: falhas.length,
      failedPhones: falhas.length ? falhas.map((f) => `${f.c ?? ""} — ${f.erro ?? ""}`).join("; ").slice(0, 4000) : null,
    },
  });
  await logAudit({ userId: user.id, action: "campaign.wa.send", entity: "wa_campaign", entityId: cam.id, meta: { sent: enviados, failed: falhas.length, total: alvos.length } });
  return { ok: true, sent: enviados, failed: falhas.length, total: alvos.length };
}
