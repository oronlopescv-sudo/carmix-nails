// Corredor de lembretes: chamado por cron (a cada 5 minutos) com o cabeçalho
// Chave. Manda o aviso de 20-minutos antes a quem tem marcação a começar
// dentro da janela e ainda não levou o aviso. Falhas ficam honestas na resposta.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { WA_API_URL, WA_API_KEY, WA_PAINEL_SESSION, normTelefone, waNaoReceberToken } from "@/lib/wa";

const JANELA_MIN = 30; // começo entre agora+10min e agora+30min → pega-se uma única vez
const FOLGA_MIN = 10;

export async function GET(req: NextRequest) {
  const chave = req.headers.get("chave") || new URL(req.url).searchParams.get("chave") || "";
  if (!process.env.WA_CRON_KEY || chave !== process.env.WA_CRON_KEY) {
    return NextResponse.json({ ok: false, erro: "Chave inválida." }, { status: 403 });
  }
  if (!WA_API_URL || !WA_API_KEY) {
    return NextResponse.json({ ok: false, erro: "Envio WhatsApp não configurado." }, { status: 200 });
  }

  const agora = new Date();
  const de = new Date(agora.getTime() + FOLGA_MIN * 60_000);
  const ate = new Date(agora.getTime() + JANELA_MIN * 60_000);

  let estado = "inexistente";
  try {
    const r = await fetch(`${WA_API_URL}/wa/painel/estado`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WA_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sessao: WA_PAINEL_SESSION }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (r.status === 200) estado = String(((await r.json()) as Record<string, unknown>).estado || "desconhecido");
  } catch {
    estado = "servidor-inalcançável";
  }
  if (estado !== "conectada") {
    return NextResponse.json({ ok: true, estado, enviados: 0, nota: "Número não ligado — nada partiu." });
  }

  const alvos = await db.appointment.findMany({
    where: { startAt: { gte: de, lte: ate }, waLembreteEm: null, status: { in: ["PENDING", "CONFIRMED"] } },
    include: { customer: { select: { id: true, name: true, phone: true } }, service: { select: { name: true } } },
  });

  const contatos = [];
  for (const a of alvos) {
    const phone = a.customer?.phone || "";
    if (!phone)continue;
    const hora = new Intl.DateTimeFormat("pt-PT", {
      timeZone: "Atlantic/Cape_Verde", hour: "2-digit", minute: "2-digit",
    }).format(a.startAt);
    const texto =
      `A tua marcação na Carmix é às ${hora} (em pouco mais de 20 minutos) ⏰\n` +
      `${a.service?.name ?? ""} — Reserva ${a.reference}.\n\n` +
      `Não queres mais novidades? Sair: ${process.env.WA_LINK_SAIDA || "https://carmixnails.cv/nao-receber"}?token=${await waNaoReceberToken(a.customer.id, phone)}`;
    contatos.push({ nome: a.customer?.name || a.reference, whatsapp: phone, texto, ref: a.reference });
  }

  let enviados = 0;
  if (contatos.length > 0) {
    const r = await fetch(`${WA_API_URL}/wa/painel/enviar-lote`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WA_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sessao: WA_PAINEL_SESSION, contatos: contatos.map(({ ref: _ref, ...resto }) => resto) }),
      signal: AbortSignal.timeout(30_000 + contatos.length * 2300),
      cache: "no-store",
    });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (r.status === 200 && typeof j.enviados === "number") {
      enviados = j.enviados;
    }
  }

  // marca TODOS os achados (partiu ou falhou de vez — o cron não repete a janela)
  if (alvos.length > 0) {
    await db.appointment.updateMany({
      where: { id: { in: alvos.map((a) => a.id) } },
      data: { waLembreteEm: new Date() },
    });
  }

  return NextResponse.json({
    ok: true,
    estado,
    achados: alvos.length,
    enviados,
    falhados: contatos.length - enviados,
  });
}
