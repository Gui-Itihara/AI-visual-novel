import * as React from "react"
import { cn } from "@/lib/utils"

// Versão simplificada do componente de imagem: o original tinha lógica
// específica pra redimensionar imagens hospedadas no CDN do Base44
// (media.base44.com / static.wixstatic.com), que não existe mais aqui —
// agora as imagens são data URLs (upload local) ou URLs externas comuns
// (ex: Unsplash), então só precisamos de um <img> com fallback de erro.

const FALLBACK_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='100%' height='100%' fill='#1e1b2e'/><text x='50%' y='50%' fill='#6b6480' font-size='20' text-anchor='middle' dy='.3em'>sem imagem</text></svg>`
  );

const Image = React.forwardRef(
  ({ src, fittingType = "fill", className, style, ...props }, ref) => {
    const [imgSrc, setImgSrc] = React.useState(src);

    React.useEffect(() => {
      setImgSrc(src);
    }, [src]);

    return (
      <img
        ref={ref}
        src={imgSrc || FALLBACK_IMAGE}
        onError={() => setImgSrc(FALLBACK_IMAGE)}
        className={cn(
          "w-full h-full",
          fittingType === "fit" ? "object-contain" : "object-cover",
          className
        )}
        style={style}
        {...props}
      />
    );
  }
);
Image.displayName = "Image";

export { Image };
