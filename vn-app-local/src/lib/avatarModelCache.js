import { generateAra3DAvatar } from "@/lib/avatarCustomization";

/** Generates and owns a disposable Ara instance for one character. */
export async function createCachedAvatarInstance(modelId, appearance = null, name = "Character") {
  if (modelId !== "ara3d-male" && modelId !== "ara3d-female") throw new Error(`Unsupported avatar creator: ${modelId}`);
  const generated = await generateAra3DAvatar({ ...appearance, modelId }, name, undefined, { lod: 0 });
  let released = false;
  return {
    scene: generated.scene,
    animations: generated.animations,
    update: (delta) => generated.update(delta),
    release() { if (released) return; released = true; generated.dispose(); },
  };
}
