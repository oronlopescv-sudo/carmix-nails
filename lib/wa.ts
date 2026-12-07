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
