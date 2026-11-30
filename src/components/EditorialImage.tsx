import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface EditorialImageProps {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
  aspectClassName?: string;
}

export function EditorialImage({
  src,
  alt,
  title,
  className = '',
  aspectClassName = 'aspect-[4/3]',
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${aspectClassName} w-full bg-[#EFECE5] border border-[#E4E0D8] flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={alt || title || 'Ilustração editorial'}
      >
        <ImageOff className="w-5 h-5 text-[#71717A] mb-2" aria-hidden="true" />
        <span className="font-serif text-sm text-[#52525B] max-w-[24ch] line-clamp-2">
          {title || alt || 'Imagem editorial'}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClassName} w-full overflow-hidden bg-[#EFECE5] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      />
    </div>
  );
}
