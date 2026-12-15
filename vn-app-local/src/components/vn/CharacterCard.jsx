import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Image } from "@/components/ui/image";
import { Pencil } from "lucide-react";

export default function CharacterCard({ character }) {
  return (
    <motion.div whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300 }} className="group relative">
      <Link to={`/novel?id=${character.id}`} className="block overflow-hidden rounded-3xl bg-white/5 ring-1 ring-white/10">
        <div className="aspect-[3/4] overflow-hidden">
          {character.avatar_url ? (
            <Image src={character.avatar_url} alt={character.name} fittingType="fill" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-indigo-500/30 to-fuchsia-500/20" />
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-5 pt-14">
          <p className="font-display text-xl tracking-wide text-white">{character.name}</p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/60">{character.persona}</p>
        </div>
      </Link>
      <Link
        to={`/editor?id=${character.id}`}
        className="absolute right-3 top-3 rounded-full bg-black/50 p-2 text-white/80 opacity-0 backdrop-blur transition group-hover:opacity-100 hover:text-white"
      >
        <Pencil className="h-4 w-4" />
      </Link>
    </motion.div>
  );
}
