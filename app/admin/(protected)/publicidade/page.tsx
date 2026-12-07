// Publicidade: novidades por e-mail e por WhatsApp às clientes com marcações.

import { db } from "@/lib/db";
import PublicidadeAbas from "@/components/admin/PublicidadeAbas";
import { countPublicidadeDestinos } from "@/lib/actions/marketing";
import { countWaDestinos } from "@/lib/wa";
import { estadoWhatsappAction } from "@/lib/actions/whatsapp";

const fmtData = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Atlantic/Cape_Verde",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function PublicidadePage() {
  const [destinosEmail, historicoEmail, waAudiencia, historicoWa, estadoWa] = await Promise.all([
    countPublicidadeDestinos(),
    db.campaign.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    countWaDestinos(),
    db.waCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    estadoWhatsappAction(),
  ]);

  // Estado de referência quando o servidor de envio não responde — a aba de
  // WhatsApp mostra sempre um cartão, nunca um buraco.
  const estado: { ok: boolean; estado: string; erro?: string } = estadoWa.ok
    ? { ok: true, estado: estadoWa.estado }
    : { ok: false, estado: "desconhecido", erro: estadoWa.error };

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl text-bordo">Publicidade</h1>
      <p className="mt-1 text-[14px] text-tinta-soft">
        Novidades por e-mail e por WhatsApp a quem já marcou na Carmix. Cada campanha fica registada — o que partiu, chegou e falhou.
      </p>

      <div className="mt-6">
        <PublicidadeAbas
          destinoEmails={destinosEmail}
          destinoWhats={waAudiencia}
          historicoEmailNode={
            <div>
              <h2 className="font-display text-xl text-bordo">Histórico dos e-mails</h2>
              {historicoEmail.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-creme p-5 text-[14px] text-tinta-soft ring-1 ring-nude">
                  Ainda não foram enviadas novidades por e-mail.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-2xl ring-1 ring-nude">
                  <table className="w-full min-w-[640px] bg-creme text-left text-[13.5px]">
                    <thead>
                      <tr className="border-b border-nude text-[12px] uppercase tracking-wide text-tinta-soft">
                        <th className="px-4 py-3 font-medium">Data</th>
                        <th className="px-4 py-3 font-medium">Assunto</th>
                        <th className="px-4 py-3 font-medium">Destinos</th>
                        <th className="px-4 py-3 font-medium">Resultado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historicoEmail.map((c) => (
                        <tr key={c.id} className="border-b border-nude/60 last:border-0">
                          <td className="whitespace-nowrap px-4 py-3 text-tinta-soft">{fmtData.format(c.createdAt)}</td>
                          <td className="max-w-[280px] truncate px-4 py-3 font-medium text-tinta" title={c.subject}>{c.subject}</td>
                          <td className="px-4 py-3 text-tinta-soft">{c.recipients}</td>
                          <td className={`px-4 py-3 ${c.failed > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                            {c.sent} enviadas{c.failed > 0 ? ` · ${c.failed} falhadas` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          }
          historicoWa={historicoWa.map((c) => ({
            id: c.id,
            message: c.message,
            createdAtISO: fmtData.format(c.createdAt),
            recipients: c.recipients,
            sent: c.sent,
            failed: c.failed,
          }))}
          estadoWa={estado}
        />
      </div>

      {(estadoWa.ok ? estadoWa.estado === "email" : true) && (
        <h2 className="mt-8 font-display text-xl text-bordo">Histórico dos e-mails</h2>
      )}
      {historicoEmail.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-creme p-5 text-[14px] text-tinta-soft ring-1 ring-nude">
          Ainda não foram enviadas novidades por e-mail.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl ring-1 ring-nude">
          <table className="w-full min-w-[640px] bg-creme text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-nude text-[12px] uppercase tracking-wide text-tinta-soft">
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Assunto</th>
                <th className="px-4 py-3 font-medium">Destinos</th>
                <th className="px-4 py-3 font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {historicoEmail.map((c) => (
                <tr key={c.id} className="border-b border-nude/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-tinta-soft">{fmtData.format(c.createdAt)}</td>
                  <td className="max-w-[280px] truncate px-4 py-3 font-medium text-tinta" title={c.subject}>{c.subject}</td>
                  <td className="px-4 py-3 text-tinta-soft">{c.recipients}</td>
                  <td className={`px-4 py-3 ${c.failed > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                    {c.sent} enviadas{c.failed > 0 ? ` · ${c.failed} falhadas` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
