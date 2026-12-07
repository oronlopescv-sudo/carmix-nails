import { db } from "@/lib/db";

// Canal WhatsApp: envio pelo número do estúdio, ligado uma vez no painel
// (QR) — o servidor de envio é o mesmo da CVShop (promo-api.cvshopshop.com).
// Recipientes: clientes com pelo menos uma marcação, telemóvel registado
// e que não pediram para sair (link no fim de cada mensagem).

export const WA_API_URL = process.env.WA_API_URL || "";
export const WA_API_KEY = process.env.WA_API_KEY || "";
export const WA_PAINEL_SESSION = process.env.WA_PAINEL_SESSION || "painel-carmixnails";
export const WA_LIMITE = 150; // o servidor de envio também corta no mesmo número

export function normTelefone(raw: string): string {
  let num = String(raw || "").replace(/\D/g, "");
  if (num.startsWith("00")) num = num.slice(2);
  if (num.length <= 8) num = "238" + num;
  return num;
}

export async function waNaoReceberToken(id: string, phone: string): Promise<string> {
  const { createHash } = await import("crypto");
  return createHash("sha256").update(`${id}:${normTelefone(phone)}:carmix-wa`).digest("hex").slice(0, 16);
}

export type AlvoWa = { nome: string; whatsapp: string; token: string };

export async function waAudiencia(): Promise<AlvoWa[]> {
  const rows = await db.customer.findMany({
    where: { appointments: { some: {} }, waOptOutAt: null, phone: { not: "" } },
    select: { id: true, name: true, phone: true },
  });
  const vistosNum = new Set<string>();
  const vistosToken = new Set<string>();
  const alvos: AlvoWa[] = [];
  for (const r of rows) {
    const num = normTelefone(r.phone);
    if (!num) continue;
    const chave = num.replace(/^238/, ""); // mesma pessoa pode estar com 9xxxxx ou 2389xxxxx
    if (vistosNum.has(chave)) continue;
    const token = await waNaoReceberToken(r.id, r.phone);
    if (vistosToken.has(token)) continue;
    vistosNum.add(chave);
    vistosToken.add(token);
    alvos.push({ nome: r.name || num, whatsapp: r.phone, token });
  }
  return alvos;
}

export async function countWaDestinos(): Promise<number> {
  return (await waAudiencia()).length;
}

// ── Aviso no momento da marcação ─────────────────────────────────────────────
// Sobre a resposta do servidor de envio: 200 + enviados>0 = partiu; qualquer
// outra coisa é falha honesta (não derruba a marcação — os e-mails continuam).

type SessaoInfo = { ligado: boolean };

export async function waSessaoLigada(): Promise<SessaoInfo> {
  try {
    const r = await fetch(`${WA_API_URL}/wa/painel/estado`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WA_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sessao: WA_PAINEL_SESSION }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (r.status !== 200) return { ligado: false };
    const j = (await r.json()) as Record<string, unknown>;
    return { ligado: j.estado === "conectada" };
  } catch {
    return { ligado: false };
  }
}

async function waEnviarUm(nome: string, phone: string, texto: string): Promise<boolean> {
  const r = await fetch(`${WA_API_URL}/wa/painel/enviar-lote`, {
    method: "POST",
    headers: { Authorization: `Bearer ${WA_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sessao: WA_PAINEL_SESSION, contatos: [{ nome, whatsapp: phone, texto }] }),
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (r.status !== 200) return false;
  const j = (await r.json()) as Record<string, unknown>;
  return typeof j.enviados === "number" && j.enviados > 0;
}

export async function waAvisoMarcao(
  ap: {
    reference: string;
    professional?: { name?: string } | null;
    service?: { name?: string } | null;
    startAt: Date;
    customer?: { id?: string | null; name?: string; phone: string } | null;
  },
): Promise<{ tentou: boolean; enviado: boolean; motivo?: string }> {
  if (!WA_API_URL || !WA_API_KEY) return { tentou: false, enviado: false, motivo: "sem-configuracao" };
  const phone = ap.customer?.phone || "";
  if (!phone) return { tentou: false, enviado: false, motivo: "sem-telefone" };
  const sessao = await waSessaoLigada();
  if (!sessao.ligado) return { tentou: false, enviado: false, motivo: "numer-nao-ligado" };
  const hora = new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Atlantic/Cape_Verde",
    day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
  }).format(ap.startAt);
  const texto =
    `Olá${ap.customer?.name ? ` ${ap.customer.name}` : ""}! Marcação feita na Carmix ✅\n` +
    `${ap.service?.name ?? ""}${ap.professional?.name ? ` com ${ap.professional.name}` : ""} — ${hora}\n` +
    `Reserva ${ap.reference}. Avisamos-te aqui 20 minutos antes.\n\n` +
    `Não queres mais novidades? Sair: ${process.env.WA_LINK_SAIDA || "https://carmixnails.cv/nao-receber"}${ap.customer?.id ? `?token=${await waNaoReceberToken(ap.customer.id, phone)}` : ""}`;
  const enviado = await waEnviarUm(ap.customer?.name || "Cliente", phone, texto);
  return { tentou: true, enviado, motivo: enviado ? undefined : "falha-envio" };
}

