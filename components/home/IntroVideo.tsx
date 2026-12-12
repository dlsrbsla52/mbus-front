'use client';

import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { HOME_VIDEO_ID } from '@/constants/site';
import { youtubeEmbedUrl, youtubeThumbnailUrl } from '@/lib/site/home';

const VIDEO_TITLE = '미디어버스 소개 영상';

/**
 * 소개 영상. 처음에는 썸네일과 재생 버튼만 두고, 누르면 그때 youtube-nocookie iframe을 넣어 바로 재생한다.
 * 썸네일 양옆에는 가격 문구가 들어 있어 가운데 버스 장면만 잘라 흐리게 깐다(홈 가격 비노출 원칙).
 */
export default function IntroVideo() {
  const [playing, setPlaying] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // 버튼이 iframe으로 바뀌면 포커스가 사라지지 않게 iframe으로 옮긴다.
  useEffect(() => {
    if (playing) frameRef.current?.focus();
  }, [playing]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-site-ink shadow-[0_30px_60px_-30px_rgba(11,26,48,0.55)]">
      {playing ? (
        <iframe
          ref={frameRef}
          src={youtubeEmbedUrl(HOME_VIDEO_ID, true)}
          title={VIDEO_TITLE}
          className="absolute inset-0 h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={`${VIDEO_TITLE} 재생`}
          className="site-focus group absolute inset-0 grid place-items-center text-white [--site-focus:var(--color-site-sky)] focus-visible:outline-offset-[-6px]"
        >
          {!thumbnailFailed && (
            // eslint-disable-next-line @next/next/no-img-element -- 정적 export 대상, 외부 썸네일
            <img
              src={youtubeThumbnailUrl(HOME_VIDEO_ID)}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setThumbnailFailed(true)}
              className="absolute left-[-50%] top-[-50%] h-[200%] w-[200%] max-w-none scale-105 object-cover blur-[8px] transition-transform duration-700 group-hover:scale-110 motion-reduce:transition-none"
            />
          )}
          <span className="absolute inset-0 bg-linear-to-t from-site-ink/90 via-site-ink/45 to-site-ink/30" />
          <span className="relative -mt-6 grid size-14 place-items-center rounded-full bg-site-pink shadow-[0_12px_32px_-8px_rgba(228,0,127,0.6)] transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none sm:mt-0 sm:size-20 md:size-24">
            <Play aria-hidden className="ml-1 size-6 fill-current sm:size-8 md:size-9" />
          </span>
          <span className="absolute bottom-4 left-5 text-left sm:bottom-5 sm:left-6 md:bottom-7 md:left-8">
            <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-site-sky sm:text-[12px]">Seoul Bus Stop AD</span>
            <span className="mt-1 block text-[16px] font-bold sm:text-[18px] md:text-[22px]">{VIDEO_TITLE}</span>
          </span>
        </button>
      )}
    </div>
  );
}
