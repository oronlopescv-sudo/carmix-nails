// «Não receber novidades»: link que vive no fim de cada mensagem de
// WhatsApp. Grava o opt-out no cliente (todas as pessoas com o mesmo número
// de telemóvel) e fica a valer na hora, sem registo novo de conta.

import { db } from "@/lib/db";
import { normTelefone, waNaoReceberToken } from "@/lib/wa";

export const metadata = {
  title: "Não receber novidades — Carmix",
  robots: { index: false, follow: false },
};

export default async function NaoReceberPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;

  let resultado: "ok" | "link-invalido" | "erro" = "link-invalido";
  if (token && /^[a-z0-9]{8,32}$/.test(token)) {
    try {
      const candidatos = await db.customer.findMany({
        where: { waOptOutAt: null, phone: { not: "" }, appointments: { some: {} } },
        select: { id: true, phone: true },
      });
      let numero: string | null = null;
      for (const c of candidatos) {
        if ((await waNaoReceberToken(c.id, c.phone)) === token) {
          numero = normTelefone(c.phone);
          break;
        }
      }
      if (numero) {
        // o mesmo número pode estar em mais de um registo de cliente — sair em todos
        const todos = await db.customer.findMany({ where: { waOptOutAt: null, phone: { not: "" } }, select: { id: true, phone: true } });
        const alvos = todos.filter((c) => normTelefone(c.phone) === numero).map((c) => c.id);
        await db.customer.updateMany({ where: { id: { in: alvos } }, data: { waOptOutAt: new Date() } });
        resultado = "ok";
      }
    } catch {
      resultado = "erro";
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-casca px-4">
      <div className="w-full max-w-md rounded-2xl bg-creme p-8 text-center shadow-sm ring-1 ring-nude">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-bordo text-creme shadow ring-2 ring-dourado/40">
          <span className="font-display font-semibold text-xl">CN</span>
        </span>
        {resultado === "ok" && (
          <>
            <h1 className="mt-4 font-display text-2xl text-bordo">Feito</h1>
            <p className="mt-2 text-[14.5px] text-tinta">
              Este número deixa de receber novidades pelo WhatsApp da Carmix. As marcações continuam normais — só a publicidade para.
            </p>
          </>
        )}
        {resultado === "link-invalido" && (
          <>
            <h1 className="mt-4 font-display text-2xl text-bordo">Link não reconhecido</h1>
            <p className="mt-2 text-[14.5px] text-tinta">
              Este link de saio não corresponde a nenhum número. Verifica se abriste mesmo o link da mensagem.
            </p>
          </>
        )}
        {resultado === "erro" && (
          <>
            <h1 className="mt-4 font-display text-2xl text-bordo">Não foi agora</h1>
            <p className="mt-2 text-[14.5px] text-tinta">
              Houve um problema no sistema. Tenta outra vez dentro de um momento.
            </p>
          </>
        )}
        <p className="mt-6 text-[12.5px] text-tinta-soft">
          <a href="/" className="hover:text-malva underline">← Voltar ao site</a>
        </p>
      </div>
    </main>
  );
}
