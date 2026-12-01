"use client";

// Carrossel da galeria na home — faixa com scroll-snap (deslize nativo no
// telemóvel, sem derramar), setas e pontos, avanço automático com pausa ao
// passar o rato/tocar e respeito por prefers-reduced-motion.

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type FotoCarrossel = { imageUrl: string; alt: string | null; title?: string | null };

export default function GaleriaCarrossel({ fotos }: { fotos: FotoCarrossel[] }) {
  const track = useRef<HTMLDivElement>(null);
  const pausado = useRef(false);
  const [paginas, setPaginas] = useState(1);
  const [atual, setAtual] = useState(0);

  const medir = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const p = Math.max(1, Math.round(el.scrollWidth / el.clientWidth));
    setPaginas(p);
    setAtual(Math.min(Math.round(el.scrollLeft / (el.clientWidth || 1)), p - 1));
  }, []);

  useEffect(() => {
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [medir, fotos.length]);

  const aoScroll = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setAtual(Math.min(Math.round(el.scrollLeft / (el.clientWidth || 1)), Math.max(1, Math.round(el.scrollWidth / el.clientWidth)) - 1));
  }, []);

  const saltar = useCallback((alvo: number) => {
    const el = track.current;
    if (!el) return;
    const p = Math.max(1, Math.round(el.scrollWidth / el.clientWidth));
    const destino = ((alvo % p) + p) % p;
    el.scrollTo({ left: destino * el.clientWidth, behavior: "smooth" });
  }, []);

  // Avanço automático: 4,5 s, só com mais de uma página, fora de hover/foco/
  // toque e se o visitante não pediu menos movimento.
  useEffect(() => {
    if (paginas < 2) return;
    const t = window.setInterval(() => {
      if (pausado.current || document.hidden || document.visibilityState !== "visible") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const el = track.current;
      if (!el) return;
      const p = Math.max(1, Math.round(el.scrollWidth / el.clientWidth));
      saltar(Math.round(el.scrollLeft / (el.clientWidth || 1)) + 1);
      void p;
    }, 4500);
    return () => window.clearInterval(t);
  }, [paginas, saltar, atual]);

  if (fotos.length === 0) return null;

  const haMais = paginas > 1;

  return (
    <div
      role="region"
      aria-roledescription="carrossel"
      aria-label="Galeria de trabalhos"
      onMouseEnter={() => { pausado.current = true; }}
      onMouseLeave={() => { pausado.current = false; }}
      onFocusCapture={() => { pausado.current = true; }}
      onBlurCapture={() => { pausado.current = false; }}
      onTouchStart={() => { pausado.current = true; }}
      onTouchEnd={() => { window.setTimeout(() => { pausado.current = false; }, 6000); }}
    >
      <div
        ref={track}
        onScroll={aoScroll}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-contain px-1 py-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {fotos.map((img) => (
          <div key={img.imageUrl} className="w-1/2 shrink-0 snap-start sm:w-1/4 sm:px-[3px] md:px-1.5">
            <div className="group relative aspect-square overflow-hidden rounded-xl bg-casca ring-1 ring-malva-soft/60 transition hover:ring-dourado/60">
              <Image
                src={img.imageUrl}
                alt={img.alt || img.title || "Trabalho da Carmix Nails"}
                fill
                sizes="(max-width: 640px) 45vw, 14vw"
                className="object-cover transition duration-500 group-hover:scale-[1.04]"
              />
            </div>
          </div>
        ))}
      </div>

      {haMais && (
        <div className="mt-3 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => saltar(atual - 1)}
            aria-label="Foto anterior"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-bordo/90 text-creme shadow-sm transition hover:bg-bordo focus-visible:outline focus-visible:outline-2 focus-visible:outline-dourado"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: paginas }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => saltar(i)}
                aria-label={`Ir para página ${i + 1} da galeria`}
                aria-current={i === atual}
                className={`h-2 rounded-full transition-all ${i === atual ? "w-5 bg-bordo" : "w-2 bg-malva-soft hover:bg-malva"}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => saltar(atual + 1)}
            aria-label="Foto seguinte"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-bordo/90 text-creme shadow-sm transition hover:bg-bordo focus-visible:outline focus-visible:outline-2 focus-visible:outline-dourado"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
