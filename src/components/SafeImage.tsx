import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = 'w-full h-full object-cover', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 flex flex-col items-center justify-center p-6 text-center text-white">
        <BookOpen className="w-8 h-8 text-gold-300 mb-3" strokeWidth={1.5} />
        {fallbackTitle && (
          <p className="font-display text-lg text-white/95 leading-snug max-w-xs">{fallbackTitle}</p>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
