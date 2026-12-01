"use server";

// Publicidade: envio de novidades por e-mail a todas as clientes que já
// fizeram marcação (e-mail registado na base de clientes do painel).
//
// - deduplicação por e-mail (a mesma pessoa pode ter mais de uma marcação,
//   e até mais de um registo de cliente por telefone);
// - envio espaçado (Resend não aceita rajada);
// - cada campanha fica registada (o que foi escrito e quantos e-mails partiram);
// - prévia ao e-mail do próprio estúdio antes do envio na massa.

import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { parseForm, campaignSchema } from "@/lib/validators";
import { logAudit } from "@/lib/audit";
import { mailPublicidade, mailPublicidadePreview, adminRecipient } from "@/lib/mail";
import type { ActionResult } from "@/types/actions";

const MAX_RECIPIENTS = 500; // guarda-barreira: acima disto, contatar o desenvolvedor
const PAUSA_MS = 250; // espaçamento entre e-mails (Resend não aceita rajada)

async function destinosComMarcacao(): Promise<string[]> {
  const rows = await db.customer.findMany({
    where: { email: { not: null }, appointments: { some: {} } },
    select: { email: true },
  });
  const vistos = new Set<string>();
  const destinos: string[] = [];
  for (const r of rows) {
    const email = r.email!;
    const chave = email.trim().toLowerCase();
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    destinos.push(email.trim());
  }
  return destinos;
}

export async function countPublicidadeDestinos(): Promise<number> {
  return (await destinosComMarcacao()).length;
}

export async function sendCampaignPreviewAction(input: unknown): Promise<ActionResult<{ to: string }>> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };

  const parsed = parseForm(campaignSchema, input);
  if (!parsed.ok) return { ok: false, error: "Verifique a mensagem.", fieldErrors: parsed.fieldErrors };

  const to = await adminRecipient();
  if (!to) {
    return { ok: false, error: "Sem e-mail de destino para a prévia — define o e-mail de contacto nas Configurações." };
  }
  const res = await mailPublicidadePreview(to, parsed.data.subject, parsed.data.message);
  if (!res.sent) {
    const motivo =
      res.reason === "nao-configurado"
        ? "O envio de e-mail não está configurado."
        : "O envio falhou — tenta outra vez ou verifica a configuração de e-mail.";
    return { ok: false, error: `Prévia não chegou: ${motivo}` };
  }
  await logAudit({ userId: user.id, action: "campaign.preview", entity: "campaign", meta: { to } });
  return { ok: true, to };
}

export async function sendCampaignAction(input: unknown): Promise<ActionResult<{ sent: number; failed: number; total: number }>> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };

  const parsed = parseForm(campaignSchema, input);
  if (!parsed.ok) return { ok: false, error: "Verifique a mensagem.", fieldErrors: parsed.fieldErrors };

  const destinos = await destinosComMarcacao();
  if (destinos.length === 0) {
    return { ok: false, error: "Não há clientes com e-mail registado — a prévia só pode ir ao teu e-mail." };
  }
  if (destinos.length > MAX_RECIPIENTS) {
    return { ok: false, error: `Este envio vai por lotes até ${MAX_RECIPIENTS} destinatários ${destinos.length} — fala com quem trata do sistema para enviar por lotes.` };
  }

  // Registo primeiro: se o envio cair a meio, o que partiu fica conhecido.
  const campaign = await db.campaign.create({
    data: {
      subject: parsed.data.subject,
      body: parsed.data.message,
      recipients: destinos.length,
      sent: 0,
      failed: 0,
      sentBy: user.name,
    },
  });

  let sent = 0;
  let failed = 0;
  const falhaEmails: string[] = [];
  for (const to of destinos) {
    const res = await mailPublicidade(to, parsed.data.subject, parsed.data.message);
    if (res.sent) sent++;
    else {
      failed++;
      falhaEmails.push(`${to} (${res.reason})`);
    }
    await new Promise((r) => setTimeout(r, PAUSA_MS));
  }

  await db.campaign.update({
    where: { id: campaign.id },
    data: { sent, failed, failedEmails: falhaEmails.length ? falhaEmails.join("; ").slice(0, 2000) : null },
  });
  await logAudit({
    userId: user.id,
    action: "campaign.send",
    entity: "campaign",
    entityId: campaign.id,
    meta: { recipients: destinos.length, sent, failed },
  });

  return { ok: true, sent, failed, total: destinos.length };
}
