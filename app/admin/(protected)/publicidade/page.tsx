// Publicidade: novidades escritas no painel para todas as clientes com marcações.

import { db } from "@/lib/db";
import PublicidadeManager from "@/components/admin/PublicidadeManager";
import { countPublicidadeDestinos } from "@/lib/actions/marketing";

export type { CampaignRow } from "@/components/admin/PublicidadeManager";

const fmtData = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Atlantic/Cape_Verde",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function PublicidadePage() {
  const [destinos, historico] = await Promise.all([
    countPublicidadeDestinos(),
    db.campaign.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl text-bordo">Publicidade</h1>
      <p className="mt-1 text-[14px] text-tinta-soft">
        Novidades por e-mail a quem já marcou na Carmix. Cada campanha fica registada — assunto, nº de e-mails e falhas.
      </p>

      <div className="mt-6">
        <PublicidadeManager destinos={destinos} />
      </div>

      <h2 className="mt-8 font-display text-xl text-bordo">Histórico</h2>
      {historico.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-creme p-5 text-[14px] text-tinta-soft ring-1 ring-nude">
          Ainda não foram enviadas novidades.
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
              {historico.map((c) => (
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
