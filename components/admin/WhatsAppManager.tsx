"use client";

// Publicidade por WhatsApp: liga o número do estúdio (QR), prévia ao próprio
// e envio às clientes com marcações — tudo com histórico honesto.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { MessageCircle, QrCode, Send, Eye, CircleDot } from "lucide-react";
import {
  ligarWhatsappAction,
  estadoWhatsappAction,
  sendWaCampaignAction,
  sendWaPreviewAction,
} from "@/lib/actions/whatsapp";

export type WaCampaignRow = {
  id: string;
  message: string;
  createdAtISO: string;
  recipients: number;
  sent: number;
  failed: number;
};

export type EstadoWa = { ok: boolean; estado: string; erro?: string };

const nomes: Record<string, string> = {
  conectada: "Ligado",
  connon: "",
  qr_pendente: "À espera do telemóvel",
  a_conectar: "A ligar…",
  desconectada: "Ligação perdida",
  inexistente: "Nenhum número ligado",
  desconhecido: "Estado desconhecido",
};

function chip(estado: string) {
  const classe =
    estado === "conectada"
      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
      : estado === "qr_pendente" || estado === "a_conectar"
        ? "bg-amber-50 text-amber-800 ring-amber-200"
        : "bg-nude/40 text-tinta-soft ring-nude";
  const rotulo = nomes[estado] ?? estado;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] ring-1 ${classe}`}>
      <CircleDot className={`h-3.5 w-3.5 ${estado === "conectada" ? "text-emerald-600" : ""}`} />
      <strong className="font-medium">{rotulo}</strong>
    </span>
  );
}

export default function WhatsAppManager({
  destinos,
  historico,
  estadoInicial,
}: {
  destinos: number;
  historico: WaCampaignRow[];
  estadoInicial: EstadoWa;
}) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoWa>(estadoInicial);
  const [qr, setQr] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [numPrevia, setNumPrevia] = useState("");
  const [busy, setBusy] = useState<null | "liga" | "previa" | "envio">(null);
  const [aviso, setAviso] = useState<{ bom: boolean; texto: string } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // QR no ecrã → perguntar ao servidor de vez em quando até ligar (ou desistir)
  useEffect(() => {
    if (!qr) return;
    let voltas = 0;
    timerRef.current = setInterval(async () => {
      voltas += 1;
      const r = await estadoWhatsappAction();
      if (r.ok && typeof r.qr === "string" && r.qr.length > 60) {
        pintarQr(r.qr);
      }
      if (r.ok && r.estado === "conectada") {
        setEstado({ ok: true, estado: "conectada" });
        setQr(null);
        setAviso({ bom: true, texto: "Número ligado — já podes enviar novidades pelo WhatsApp do estúdio." });
        router.refresh();
        if (timerRef.current) clearInterval(timerRef.current);
      } else if (voltas > 30) {
        setAviso({ bom: false, texto: "O QR passou dos 4 minutos — volta a pedir um novo." });
        setQr(null);
        if (timerRef.current) clearInterval(timerRef.current);
      }
    }, 8000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [qr, router]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  function pintarQr(cru: string) {
    if (cru.startsWith("data:")) { setQr(cru); return; }
    QRCode.toDataURL(cru, { margin: 1, width: 240, errorCorrectionLevel: "L" })
      .then((url) => setQr(url))
      .catch(() => setQr(null));
  }

  function pedirQr() {
    if (busy) return;
    setBusy("liga");
    setAviso(null);
    ligarWhatsappAction()
      .then((r) => {
        if (!r.ok) {
          setEstado({ ok: false, estado: estado.estado, erro: r.error });
          setAviso({ bom: false, texto: r.error ?? "Não foi possível pedir o QR." });
          return;
        }
        setEstado({ ok: true, estado: r.estado });
        if (r.qr) {
          setAviso({ bom: true, texto: "Lê este QR com o telemóvel do número do Carmix (WhatsApp » Dispositivos ligados » Ligar um dispositivo)." });
          pintarQr(r.qr);
        } else {
          setAviso({ bom: true, texto: "O servidor respondeu sem QR — tenta outra vez dentro de um momento." });
        }
      })
      .finally(() => setBusy(null));
  }

  async function prever() {
    if (busy) return;
    setBusy("previa");
    setAviso(null);
    const res = await sendWaPreviewAction({ message, numero: numPrevia });
    setAviso(res.ok ? { bom: true, texto: `Prévia partiu para ${res.para} — confirma no telemóvel antes de enviar à massa.` } : { bom: false, texto: res.error ?? "Não foi possível." });
    setBusy(null);
  }

  async function enviar() {
    if (busy) return;
    const sim = window.confirm(
      `Enviar por WhatsApp a ${destinos} ${destinos === 1 ? "cliente" : "clientes"}?\n\nAs mensagens partem do número do estúdio, espaçadas pelo servidor, e cada uma leva o link para sair. Não se pode anular.`,
    );
    if (!sim) return;
    setBusy("envio");
    setAviso(null);
    const res = await sendWaCampaignAction({ message });
    if (res.ok) {
      setAviso({
        bom: res.failed === 0,
        texto: res.failed === 0
          ? `Partiu para ${res.sent} de ${res.total} — todas confirmadas pelo servidor.`
          : `Partiu para ${res.sent} de ${res.total}; falharam ${res.failed} — ficam no histórico da campanha.`,
      });
      setMessage("");
      router.refresh();
    } else {
      setAviso({ bom: false, texto: res.error ?? "Não foi possível." });
    }
    setBusy(null);
  }

  const conectado = estado.ok && estado.estado === "conectada";
  const podeEEnviar = message.trim().length >= 10 && destinos > 0 && conectado;
  const podePrevia = message.trim().length >= 10 && /^[\d+ ()-]{9,15}$/.test(numPrevia.trim()) && conectado;

  return (
    <div>
      {aviso && (
        <p role="alert" className={`mb-4 rounded-xl px-4 py-3 text-[13.5px] ring-1 ${aviso.bom ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-rose-50 text-rose-700 ring-rose-200"}`}>
          {aviso.texto}
        </p>
      )}

      {/* 1 — o número do estúdio */}
      <div className="rounded-2xl bg-creme p-5 ring-1 ring-nude">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13.5px] text-tinta">1 — O número que envia</p>
          {chip(estado.estado)}
        </div>
        <p className="mt-2 text-[12.5px] text-tinta-soft">
          Lê o QR uma vez com o WhatsApp do número do estúdio e o servidor fica a mandar por ele. A sessão pode cair
          (mudança de telemóvel, WhatsApp desligado nesse dia) — basta ligar de novo aqui. Com o número ligado, as
          marcações ganham aviso de imediato e <strong className="text-tinta">lembrete automático 20 minutos antes</strong>.
        </p>
        {qr ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <img src={qr} alt="QR do WhatsApp" width={220} height={220} className="rounded-xl ring-1 ring-nude" />
            <p className="text-[12.5px] text-tinta-soft">QR à espera — o painel confirma sozinho quando ligares.</p>
            <button type="button" onClick={() => { setQr(null); setAviso(null); }} className="text-[12.5px] text-malva underline">
              Fechar QR
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={pedirQr}
            disabled={busy !== null}
            className="mt-3 inline-flex items-center gap-2 rounded-xl border border-malva-soft bg-creme px-4 py-2.5 text-[13.5px] font-medium text-malva transition hover:bg-nude disabled:opacity-50"
          >
            {busy === "liga" ? <QrCode className="h-4 w-4 animate-pulse" /> : <QrCode className="h-4 w-4" />}
            {conectado ? "Verificação / novo QR" : "Ligar número (QR)"}
          </button>
        )}
      </div>

      {/* 2 — a mensagem */}
      <div className="mt-4 rounded-2xl bg-creme p-5 ring-1 ring-nude">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13.5px] text-tinta">2 — A novidade</p>
          <p className="text-[12.5px] text-tinta-soft">
            Vai a <strong className="text-bordo">{destinos}</strong> {destinos === 1 ? "cliente com" : "clientes com"} marcações e telemóvel
          </p>
        </div>

        <textarea
          aria-label="Mensagem WhatsApp"
          className="field mt-3 min-h-32"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1500}
          placeholder="Olá! Temos novidades neste mês…"
        />
        <p className="mt-1 text-[12px] text-tinta-soft">
          {message.length}/1500 — texto simples; o link para sair é postado sozinho no fim de cada mensagem.
        </p>

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="wa-previa-num" className="label">O teu número (prévia)</label>
            <input
              id="wa-previa-num"
              className="field w-44"
              value={numPrevia}
              onChange={(e) => setNumPrevia(e.target.value)}
              placeholder="9xxxxxx ou 2389xxxxxx"
              inputMode="tel"
            />
          </div>
          <button
            type="button"
            disabled={!podePrevia || busy !== null}
            onClick={prever}
            className="inline-flex items-center gap-2 rounded-xl border border-malva-soft bg-creme px-4 py-2.5 text-[13.5px] font-medium text-malva transition hover:bg-nude disabled:opacity-50"
          >
            {busy === "previa" ? <Send className="h-4 w-4 animate-pulse" /> : <Eye className="h-4 w-4" />}
            Prévia ao meu número
          </button>
          <button
            type="button"
            disabled={!podeEEnviar || busy !== null}
            onClick={enviar}
            className="inline-flex items-center gap-2 rounded-xl bg-bordo px-4 py-2.5 text-[13.5px] font-medium text-creme transition hover:bg-bordo-dark disabled:opacity-50"
          >
            {busy === "envio" ? <MessageCircle className="h-4 w-4 animate-pulse" /> : <MessageCircle className="h-4 w-4" />}
            {busy === "envio" ? `A enviar a ${destinos}…` : `Enviar a ${destinos} ${destinos === 1 ? "cliente" : "clientes"}`}
          </button>
        </div>
        <p className="mt-3 text-[12px] text-tinta-soft">
          Recomendo a prévia primeiro — chega ao teu WhatsApp e vês como as clientes vêem.
        </p>
      </div>

      {/* 3 — histórico */}
      <h3 className="mt-8 font-display text-lg text-bordo">Historial do WhatsApp</h3>
      {historico.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-creme p-5 text-[14px] text-tinta-soft ring-1 ring-nude">
          Ainda não partiu nenhuma novidade por WhatsApp.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl ring-1 ring-nude">
          <table className="w-full min-w-[640px] bg-creme text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-nude text-[12px] uppercase tracking-wide text-tinta-soft">
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Mensagem</th>
                <th className="px-4 py-3 font-medium">Destinos</th>
                <th className="px-4 py-3 font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((c) => (
                <tr key={c.id} className="border-b border-nude/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-tinta-soft">{c.createdAtISO}</td>
                  <td className="max-w-[280px] truncate px-4 py-3 font-medium text-tinta" title={c.message}>{c.message}</td>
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
