"use client";

// Publicidade: escrever a novidade, ver a prévia no próprio e-mail e enviar
// a todas as clientes que já fizeram marcação. Histórico do que já partiu.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MailCheck, Send, Eye } from "lucide-react";
import { sendCampaignAction, sendCampaignPreviewAction } from "@/lib/actions/marketing";

export type CampaignRow = {
  id: string;
  subject: string;
  createdAtISO: string;
  recipients: number;
  sent: number;
  failed: number;
};

export default function PublicidadeManager({ destinos }: { destinos: number }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<null | "previa" | "envio">(null);
  const [aviso, setAviso] = useState<{ bom: boolean; texto: string } | null>(null);

  function correr(fn: () => Promise<void>, tipo: "previa" | "envio") {
    setBusy(tipo);
    setAviso(null);
    void fn().finally(() => setBusy(null));
  }

  async function enviarPrevia() {
    const res = await sendCampaignPreviewAction({ subject, message });
    setAviso(res.ok ? { bom: true, texto: `Prévia chegou a ${res.to} — confere se te agrada antes de enviar à massa.` } : { bom: false, texto: res.error ?? "Não foi possível." });
  }

  async function enviarMassa() {
    const sim = window.confirm(
      `Enviar a ${destinos} ${destinos === 1 ? "cliente" : "clientes"}?\n\nA campanha fica no histórico e não se pode anular.`,
    );
    if (!sim) return;
    const res = await sendCampaignAction({ subject, message });
    if (res.ok) {
      setAviso({
        bom: res.failed === 0,
        texto: res.failed === 0
          ? `Enviadas ${res.sent} de ${res.total} — todas chegaram.`
          : `Enviadas ${res.sent} de ${res.total}. Falharam ${res.failed} — os endereços com falha ficam no histórico da campanha.`,
      });
      setSubject("");
      setMessage("");
      router.refresh();
    } else {
      setAviso({ bom: false, texto: res.error ?? "Não foi possível." });
    }
  }

  const podeEnviar = subject.trim().length >= 3 && message.trim().length >= 10;

  return (
    <div>
      {aviso && (
        <p role="alert" className={`mb-4 rounded-xl px-4 py-3 text-[13.5px] ring-1 ${aviso.bom ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-rose-50 text-rose-700 ring-rose-200"}`}>
          {aviso.texto}
        </p>
      )}

      <div className="rounded-2xl bg-creme p-5 ring-1 ring-nude">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13.5px] text-tinta">Nova novidade</p>
          <p className="text-[12.5px] text-tinta-soft">
            Vai a <strong className="text-bordo">{destinos}</strong> {destinos === 1 ? "cliente com" : "clientes com"} marcações e e-mail registado
          </p>
        </div>

        <div className="mt-3 max-w-xl space-y-3">
          <div>
            <label htmlFor="cam-assunto" className="label">Assunto</label>
            <input
              id="cam-assunto"
              className="field"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ex.: Dezembro — novo tratamento "
              maxLength={120}
            />
          </div>
          <div>
            <label htmlFor="cam-mensagem" className="label">Mensagem</label>
            <textarea
              id="cam-mensagem"
              className="field min-h-40"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Olá! Temos novidades neste mês…"
              maxLength={3000}
            />
            <p className="mt-1 text-[12px] text-tinta-soft">{message.length}/3000 — quebras de linha mantêm-se; vai com os teus cumprimentos e o link para marcar.</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!podeEnviar || busy !== null}
            onClick={() => correr(() => enviarPrevia(), "previa")}
            className="inline-flex items-center gap-2 rounded-xl border border-malva-soft bg-creme px-4 py-2.5 text-[13.5px] font-medium text-malva transition hover:bg-nude disabled:opacity-50"
          >
            {busy === "previa" ? <Send className="h-4 w-4 animate-pulse" /> : <Eye className="h-4 w-4" />}
            {busy === "previa" ? "A enviar prévia…" : "Prévia no meu e-mail"}
          </button>
          <button
            type="button"
            disabled={!podeEnviar || busy !== null || destinos === 0}
            onClick={() => correr(() => enviarMassa(), "envio")}
            className="inline-flex items-center gap-2 rounded-xl bg-bordo px-4 py-2.5 text-[13.5px] font-medium text-creme transition hover:bg-bordo-dark disabled:opacity-50"
          >
            {busy === "envio" ? <MailCheck className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
            {busy === "envio" ? `A enviar a ${destinos}…` : `Enviar a ${destinos} ${destinos === 1 ? "cliente" : "clientes"}`}
          </button>
        </div>
        <p className="mt-3 text-[12px] text-tinta-soft">
          Recomendo primeiro a prévia: chega ao e-mail do estúdio e deixa ver como fica antes de partir para as clientes.
        </p>
      </div>
    </div>
  );
}
