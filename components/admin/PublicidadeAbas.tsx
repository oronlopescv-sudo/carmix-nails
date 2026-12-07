"use client";

// As duas formas de falar com as clientes no sítio certo: E-mail e WhatsApp.

import { useState } from "react";
import { Mail, MessageCircle } from "lucide-react";
import PublicidadeManager from "@/components/admin/PublicidadeManager";
import WhatsAppManager from "@/components/admin/WhatsAppManager";
import type { EstadoWa } from "@/components/admin/WhatsAppManager";

type WaRow = { id: string; message: string; createdAtISO: string; recipients: number; sent: number; failed: number };

export default function PublicidadeAbas({
  destinoEmails,
  destinoWhats,
  historicoWa,
  estadoWa,
  historicoEmailNode,
}: {
  destinoEmails: number;
  destinoWhats: number;
  historicoWa: WaRow[];
  estadoWa: EstadoWa;
  historicoEmailNode: React.ReactNode;
}) {
  const [aba, setAba] = useState<"email" | "whats">("email");

  return (
    <div>
      <div role="tablist" aria-label="Canal da publicidade" className="inline-flex rounded-xl bg-nude/40 p-1 ring-1 ring-nude">
        <button
          type="button"
          role="tab"
          aria-selected={aba === "email"}
          onClick={() => setAba("email")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13.5px] font-medium transition ${aba === "email" ? "bg-creme text-bordo shadow-sm" : "text-tinta-soft hover:text-tinta"}`}
        >
          <Mail className="h-4 w-4" />
          Por e-mail
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "whats"}
          onClick={() => setAba("whats")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13.5px] font-medium transition ${aba === "whats" ? "bg-creme text-bordo shadow-sm" : "text-tinta-soft hover:text-tinta"}`}
        >
          <MessageCircle className="h-4 w-4" />
          Por WhatsApp
        </button>
      </div>

      <div className="mt-5">
        {aba === "email" && (
          <>
            <PublicidadeManager destinos={destinoEmails} />
            <div className="mt-8">{historicoEmailNode}</div>
          </>
        )}
        {aba === "whats" && (
          <WhatsAppManager destinos={destinoWhats} historico={historicoWa} estadoInicial={estadoWa} />
        )}
      </div>
    </div>
  );
}
