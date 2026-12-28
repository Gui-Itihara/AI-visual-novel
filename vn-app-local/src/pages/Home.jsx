import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Character } from "@/lib/localdb";
import CharacterCard from "@/components/vn/CharacterCard";
import { Plus, Loader2 } from "lucide-react";

export default function Home() {
  const [characters, setCharacters] = useState(null);

  useEffect(() => {
    Character.list("-created_date").then(setCharacters);
  }, []);

  return (
    <div className="min-h-screen bg-[#080711] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(99,102,241,0.25),transparent_55%),radial-gradient(circle_at_80%_100%,rgba(217,70,239,0.18),transparent_50%)]" />
      <div className="relative mx-auto max-w-6xl px-6 py-16 sm:py-24">
        <header className="flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-display text-xs uppercase tracking-[0.4em] text-white/40">Visual Novel</p>
            <h1 className="mt-4 font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl">
              Suas histórias,
              <br />
              <span className="text-white/40">com quem você criar.</span>
            </h1>
          </div>
          <Link
            to="/editor"
            className="inline-flex items-center gap-2 self-start rounded-full bg-white px-6 py-3 text-sm font-medium text-slate-900 transition hover:bg-white/85"
          >
            <Plus className="h-4 w-4" /> Novo personagem
          </Link>
        </header>

        <Link to="/mapa" className="mt-10 block max-w-xl rounded-3xl border border-fuchsia-300/20 bg-white/[0.04] p-5 transition hover:bg-white/[0.08]">
          <span className="block text-xs uppercase tracking-[0.25em] text-fuchsia-200/60">Explorar</span>
          <span className="mt-1 block text-xl font-medium">Mapa 3D</span>
          <span className="mt-1 block text-sm text-white/45">Ande pela escola e converse com os personagens</span>
        </Link>

        <Link to="/laboratorio" className="mt-4 block max-w-xl rounded-3xl border border-teal-200/20 bg-white/[0.04] p-5 transition hover:bg-white/[0.08]">
          <span className="block text-xl font-medium">Laboratório de Simulação</span>
          <span className="mt-1 block text-sm text-white/45">Teste movimentação, necessidades e autonomia sem afetar o mapa</span>
        </Link>

        <Link to="/personalizar" className="mt-4 block max-w-xl rounded-3xl border border-rose-200/20 bg-white/[0.04] p-5 transition hover:bg-white/[0.08]">
          <span className="block text-xs uppercase tracking-[0.25em] text-rose-100/60">Estúdio</span>
          <span className="mt-1 block text-xl font-medium">Personalizar personagens</span>
          <span className="mt-1 block text-sm text-white/45">Ajuste e salve a aparência do jogador e dos NPCs</span>
        </Link>

        <Link to="/test-3d" className="mt-4 flex max-w-xl items-center gap-5 overflow-hidden rounded-3xl border border-indigo-300/20 bg-white/[0.04] p-3 transition hover:bg-white/[0.08]">
          <img src="/avatars/test-3d-cutout.png" alt="Prévia do avatar Teste 3D" className="h-24 w-20 rounded-2xl bg-black/20 object-cover object-top" />
          <span>
            <span className="block text-xs uppercase tracking-[0.25em] text-indigo-200/60">Experimento</span>
            <span className="mt-1 block text-xl font-medium">Teste 3D</span>
            <span className="mt-1 block text-sm text-white/45">Abrir avatar e testar movimentos</span>
          </span>
        </Link>

        <div className="mt-16">
          {characters === null ? (
            <div className="flex justify-center py-24">
              <Loader2 className="h-6 w-6 animate-spin text-white/40" />
            </div>
          ) : characters.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/15 py-24 text-center">
              <p className="text-white/50">Nenhum personagem ainda.</p>
              <Link to="/editor" className="mt-3 inline-block text-sm text-white underline underline-offset-4">
                Criar o primeiro
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {characters.map((c) => (
                <CharacterCard key={c.id} character={c} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
