import React, { useEffect, useState } from "react";
import { motion, useAnimation } from "framer-motion";
import LiveAvatar from "@/components/vn/LiveAvatar";
import { isValidFace } from "@/lib/faceRig";

// Com `face` calibrada usa o avatar animado em WebGL (boca sincronizada com
// a voz, piscadas, emoções). Sem calibração (ou sem WebGL), cai no efeito
// simples de antes: imagem balançando enquanto fala.
export default function AnimatedCharacter({
  idleMotion = 1,
  avatarUrl,
  name,
  isTalking,
  face,
  emotion = "neutro",
  talkMode = "off",
  thinking = false,
  talkText = "",
}) {
  const [blink, setBlink] = useState(false);
  const [glFailed, setGlFailed] = useState(false);
  const controls = useAnimation();
  const live = isValidFace(face) && !glFailed;

  // Piscada simulada (só no modo simples)
  useEffect(() => {
    if (live) return undefined;
    let t;
    const scheduleBlink = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 120);
        scheduleBlink();
      }, 2000 + Math.random() * 3000);
    };
    scheduleBlink();
    return () => clearTimeout(t);
  }, [live]);

  // Balanço (só no modo simples — o avatar animado tem movimento próprio)
  useEffect(() => {
    if (live) return;
    if (isTalking) {
      controls.start({
        y: [0, -4, 2, -3, 1, -2, 0],
        transition: { duration: 0.45, repeat: Infinity, ease: "easeInOut" },
      });
    } else {
      controls.start({
        y: [0, -5, 0],
        transition: { duration: 3.5, repeat: Infinity, ease: "easeInOut" },
      });
    }
  }, [isTalking, controls, live]);

  if (!avatarUrl) return null;

  return (
    <div
      className="absolute bottom-[18%] left-1/2 -translate-x-1/2 pointer-events-none select-none"
      style={{ width: "min(46vh, 340px)", height: "min(72vh, 560px)" }}
    >
      <motion.div animate={live ? undefined : controls} className="relative h-full w-full">
        <motion.div
          className="absolute inset-0 rounded-full"
          animate={{ opacity: isTalking ? [0.15, 0.35, 0.15] : 0 }}
          transition={{ duration: 0.5, repeat: Infinity }}
          style={{
            background: "radial-gradient(circle at 50% 60%, rgba(200,180,255,0.6), transparent 70%)",
            filter: "blur(24px)",
          }}
        />

        {live ? (
          <LiveAvatar
            src={avatarUrl}
            face={face}
            emotion={emotion}
            talkMode={talkMode}
            thinking={thinking}
            idle={idleMotion}
            talkText={talkText}
            onUnsupported={() => setGlFailed(true)}
            style={{ filter: "drop-shadow(0 8px 32px rgba(0,0,0,0.6))" }}
          />
        ) : (
          <>
            <img
              src={avatarUrl}
              alt={name}
              className="h-full w-full object-contain drop-shadow-2xl"
              style={{
                filter: isTalking
                  ? "drop-shadow(0 0 24px rgba(180,160,255,0.5))"
                  : "drop-shadow(0 8px 32px rgba(0,0,0,0.6))",
                transition: "filter 0.3s",
              }}
            />
            {blink && (
              <div
                className="absolute inset-0"
                style={{
                  background: "linear-gradient(to bottom, transparent 28%, rgba(0,0,0,0.55) 33%, transparent 40%)",
                }}
              />
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}
