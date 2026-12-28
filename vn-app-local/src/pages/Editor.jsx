import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Character } from "@/lib/localdb";
import { saveVrm, deleteVrm } from "@/lib/vrmStore";
import AvatarGenerator from "@/components/vn/AvatarGenerator";
import VoicePicker from "@/components/vn/VoicePicker";
import SceneryPicker, { SCENES } from "@/components/vn/SceneryPicker";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";

const Section = ({ title, hint, children }) => (
  <section className="space-y-4 border-t border-white/10 pt-8">
    <div>
      <h2 className="font-display text-lg tracking-wide">{title}</h2>
      {hint && <p className="mt-1 text-xs text-white/40">{hint}</p>}
    </div>
    {children}
  </section>
);

export default function Editor() {
  const navigate = useNavigate();
  const id = new URLSearchParams(window.location.search).get("id");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    persona: "",
    greeting: "",
    avatar_url: "",
    avatar_face: null,
    voice: "river",
    voice_enabled: false,
    adult: false,
    vrm_id: "",
    vrm_name: "",
    map_vrm_id: "",
    map_vrm_name: "",
    talking_video_enabled: false,
    scene_url: SCENES[0].url,
    scene_name: SCENES[0].name,
  });

  useEffect(() => {
    if (!id) return;
    Character.get(id).then((c) => setForm((f) => ({ ...f, ...c })));
  }, [id]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const uploadVrm = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      set({ vrm_id: await saveVrm(file), vrm_name: file.name });
    } catch {
      window.alert("Não consegui guardar o arquivo VRM no navegador.");
    }
  };

  const uploadMapVrm = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const map_vrm_id = await saveVrm(file);
      if (form.map_vrm_id && form.map_vrm_id !== form.vrm_id) await deleteVrm(form.map_vrm_id).catch(() => {});
      set({ map_vrm_id, map_vrm_name: file.name });
    } catch {
      window.alert("Não consegui guardar o arquivo VRM do mapa no navegador.");
    }
  };

  const removeMapVrm = async () => {
    if (form.map_vrm_id && form.map_vrm_id !== form.vrm_id) await deleteVrm(form.map_vrm_id).catch(() => {});
    set({ map_vrm_id: "", map_vrm_name: "" });
  };

  const save = async () => {
    if (!form.name.trim() || !form.persona.trim()) return;
    setSaving(true);
    const data = {
      name: form.name,
      persona: form.persona,
      greeting: form.greeting,
      avatar_url: form.avatar_url,
      avatar_face: form.avatar_face,
      voice: form.voice,
      voice_enabled: form.voice_enabled,
      adult: form.adult === true,
      vrm_id: form.vrm_id,
      vrm_name: form.vrm_name,
      map_vrm_id: form.map_vrm_id,
      map_vrm_name: form.map_vrm_name,
      talking_video_enabled: form.talking_video_enabled,
      scene_url: form.scene_url,
      scene_name: form.scene_name,
    };
    const saved = id
      ? await Character.update(id, data)
      : await Character.create(data);
    navigate(`/novel?id=${id || saved.id}`);
  };

  const remove = async () => {
    if (form.vrm_id) await deleteVrm(form.vrm_id).catch(() => {});
    if (form.map_vrm_id && form.map_vrm_id !== form.vrm_id) await deleteVrm(form.map_vrm_id).catch(() => {});
    await Character.delete(id);
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-[#080711] text-white">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <button onClick={() => navigate("/")} className="mb-10 inline-flex items-center gap-2 text-sm text-white/50 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </button>

        <h1 className="font-display text-4xl tracking-tight">{id ? "Editar personagem" : "Novo personagem"}</h1>

        <div className="mt-10 space-y-10">
          <div className="space-y-4">
            <Input
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Nome do personagem"
              className="border-white/10 bg-white/5 text-white placeholder:text-white/30"
            />
            <Textarea
              value={form.persona}
              onChange={(e) => set({ persona: e.target.value })}
              placeholder="Personalidade, história e jeito de falar..."
              rows={4}
              className="border-white/10 bg-white/5 text-white placeholder:text-white/30"
            />
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>Personagem adulto (18+): permite romance entre moradores</span>
              <Switch checked={form.adult === true} onCheckedChange={(adult) => set({ adult })} />
            </label>
            <Input
              value={form.greeting}
              onChange={(e) => set({ greeting: e.target.value })}
              placeholder="Primeira fala ao abrir a cena (opcional)"
              className="border-white/10 bg-white/5 text-white placeholder:text-white/30"
            />
          </div>

          <Section title="Rosto" hint="Envie uma imagem e marque olhos e boca: o personagem pisca, fala e muda de expressão.">
            <AvatarGenerator
              value={form.avatar_url}
              face={form.avatar_face}
              onChange={({ url, keepFace }) => set(keepFace ? { avatar_url: url } : { avatar_url: url, avatar_face: null })}
              onFaceChange={(avatar_face) => set({ avatar_face })}
            />
          </Section>

          <Section title="Avatar 3D (opcional)" hint="Arquivo .vrm, que pode ser criado de graça no VRoid Studio. Quando enviado, substitui a imagem na cena.">
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-md bg-white/5 px-4 py-2 text-sm text-white/70 ring-1 ring-white/10 hover:bg-white/10">
                Enviar .vrm
                <input type="file" accept=".vrm" onChange={uploadVrm} className="hidden" />
              </label>
              {form.vrm_id && (
                <>
                  <span className="text-sm text-white/60">{form.vrm_name}</span>
                  <button type="button" onClick={() => set({ vrm_id: "", vrm_name: "" })} className="text-sm text-white/40 hover:text-red-400">
                    Remover
                  </button>
                </>
              )}
            </div>
          </Section>

          <Section title="Modelo 3D do mapa" hint="VRM ou GLB rigado, separado do avatar da visual novel; enviar aqui não altera a imagem nem o modelo usado na cena.">
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-md bg-white/5 px-4 py-2 text-sm text-white/70 ring-1 ring-white/10 hover:bg-white/10">
                Enviar VRM/GLB para o mapa
                <input type="file" accept=".vrm,.glb,model/gltf-binary" onChange={uploadMapVrm} className="hidden" />
              </label>
              {form.map_vrm_id ? (
                <>
                  <span className="text-sm text-white/60">{form.map_vrm_name}</span>
                  <button type="button" onClick={removeMapVrm} className="text-sm text-white/40 hover:text-red-400">Remover</button>
                </>
              ) : <span className="text-sm text-white/40">Usando o avatar 3D existente ou o modelo padrão do mapa.</span>}
            </div>
          </Section>
          <Section title="Voz" hint="Usa Kokoro local com uma voz genérica em português. Os pesos precisam ser baixados uma vez; Edge TTS é uma opção online.">
            <VoicePicker value={form.voice} onChange={(voice) => set({ voice })} />
            <div className="flex items-center gap-3 pt-2">
              <Switch checked={form.voice_enabled} onCheckedChange={(voice_enabled) => set({ voice_enabled })} />
              <span className="text-sm text-white/60">Falar as respostas em voz alta</span>
            </div>
          </Section>

          <Section title="Vídeo falante" hint="Gera um clipe local sincronizando a fala com uma gravação autorizada. Requer MuseTalk e os pesos instalados; em CPU pode levar vários minutos.">
            <div className="flex items-center gap-3">
              <Switch checked={form.talking_video_enabled} onCheckedChange={(talking_video_enabled) => set({ talking_video_enabled })} />
              <span className="text-sm text-white/60">Usar vídeo falante nas respostas</span>
            </div>
          </Section>

          <Section title="Cenário">
            <SceneryPicker
              value={{ url: form.scene_url, name: form.scene_name }}
              onChange={({ url, name }) => set({ scene_url: url, scene_name: name })}
            />
          </Section>

          <div className="flex items-center gap-3 border-t border-white/10 pt-8">
            <Button onClick={save} disabled={saving} className="gap-2 rounded-full bg-white px-8 text-slate-900 hover:bg-white/85">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar e entrar na cena
            </Button>
            {id && (
              <Button onClick={remove} variant="ghost" className="gap-2 text-white/40 hover:text-red-400">
                <Trash2 className="h-4 w-4" /> Excluir
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
