import { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';
import { resolveDishPhoto } from '../lib/dishPhotos';

interface DishPhotoProps {
  dishName: string;
  staticSrc?: string;
  className?: string;
  aspectClass?: string;
  alt?: string;
  fetchRemote?: boolean;
}

export default function DishPhoto({
  dishName,
  staticSrc,
  className = '',
  aspectClass = 'aspect-[4/3]',
  alt,
  fetchRemote = true,
}: DishPhotoProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(staticSrc ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (staticSrc) {
      setResolvedUrl(staticSrc);
      return;
    }
    if (!fetchRemote) {
      setResolvedUrl(null);
      return;
    }
    let active = true;
    resolveDishPhoto(dishName).then((url) => {
      if (active) setResolvedUrl(url);
    });
    return () => {
      active = false;
    };
  }, [dishName, staticSrc, fetchRemote]);

  if (!resolvedUrl || failed) {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#2B211A] via-[#3A281D] to-[#1A1512] dark:from-[#211A15] dark:via-[#2C2017] dark:to-[#13100E] flex flex-col items-center justify-center p-6 text-center ${aspectClass} ${className}`}
        role="img"
        aria-label={alt || dishName}
      >
        <div className="w-10 h-10 rounded-full border border-[#D98A2B]/40 flex items-center justify-center mb-2.5 text-[#E8A559]">
          <Utensils className="w-4 h-4" />
        </div>
        <span className="font-display text-lg text-[#F4EFE6]/90 leading-snug max-w-[16ch]">
          {dishName}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#1A1715] ${aspectClass} ${className}`}>
      <img
        src={resolvedUrl}
        alt={alt || dishName}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );
}
