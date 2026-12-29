import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { IconType } from "react-icons";
import {
  HiChevronLeft,
  HiChevronRight,
  HiPause,
  HiPlay,
} from "react-icons/hi2";
import { MEDIA_QUERY } from "../../constants";
import useMediaQuery from "../../hooks/useMediaQuery";
import type { Screenshot } from "./projects";
import { FOCUS_RING } from "./styles";

interface RoundButtonProps {
  icon: IconType;
  label: string;
  onClick: () => void;
  className: string;
}

// Slide direction for each key that steps through the screenshots.
const STEP_KEYS: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

// A shorter horizontal drag, in pixels, does not count as a swipe.
const MIN_SWIPE_PX = 40;

const ARROW_BUTTON =
  "border border-gray-400 bg-white text-gray-900 hover:border-accent-green dark:border-gray-500 dark:bg-dark-card dark:text-white dark:hover:border-accent-green";

function RoundButton({
  icon: Icon,
  label,
  onClick,
  className,
}: RoundButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex h-11 w-11 flex-none items-center justify-center rounded-full transition-colors ${FOCUS_RING} ${className}`}
    >
      <Icon aria-hidden="true" className="h-5 w-5" />
    </button>
  );
}

export default function Slideshow({
  screenshots,
}: {
  screenshots: Screenshot[];
}) {
  const reducedMotion = useMediaQuery(MEDIA_QUERY.ReducedMotion);
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(!reducedMotion);
  const swipeStartX = useRef<number | null>(null);
  const { length } = screenshots;
  const current = screenshots[index];

  const step = (direction: number) =>
    setIndex((shown) => (shown + direction + length) % length);

  // Choosing a screenshot by hand stops the slideshow from moving on.
  const stepByHand = (direction: number) => {
    setIsPlaying(false);
    step(direction);
  };
  const pick = (picked: number) => {
    setIsPlaying(false);
    setIndex(picked);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const direction = STEP_KEYS[event.key];
      if (direction) stepByHand(direction);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  const handleSwipeEnd = (event: PointerEvent) => {
    if (swipeStartX.current === null) return;
    const distance = event.clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (Math.abs(distance) >= MIN_SWIPE_PX) stepByHand(distance > 0 ? -1 : 1);
  };

  const segmentFill = (segment: number): string => {
    if (segment > index) return "w-0";
    if (segment === index && isPlaying) return "animate-slide-progress";
    return "w-full";
  };

  return (
    <div className="min-w-0 animate-fade-in bg-white dark:bg-dark-bg">
      <div
        onPointerDown={(event) => (swipeStartX.current = event.clientX)}
        onPointerUp={handleSwipeEnd}
        onPointerCancel={() => (swipeStartX.current = null)}
        className="relative isolate aspect-[16/10] max-h-[60vh] w-full touch-pan-y select-none"
      >
        {screenshots.map(({ image, alt, background }, slide) => (
          // The new slide fades in over the old one, which then disappears.
          // The 2x density keeps small screenshots from stretching past sharp.
          <img
            key={image}
            src={image}
            srcSet={`${image} 2x`}
            alt={alt}
            aria-hidden={slide !== index}
            draggable={false}
            className={`absolute inset-0 h-full w-full object-scale-down transition-opacity ${background} ${
              slide === index
                ? "z-10 opacity-100 duration-[250ms]"
                : "opacity-0 delay-[250ms] duration-0"
            }`}
          />
        ))}
      </div>

      <div className="flex items-center gap-3 px-5 pt-3 sm:gap-4">
        <RoundButton
          icon={isPlaying ? HiPause : HiPlay}
          label={isPlaying ? "Pause demo" : "Play demo"}
          onClick={() => setIsPlaying(!isPlaying)}
          className="bg-gray-900 text-white hover:bg-gray-700 dark:bg-white dark:text-dark-bg dark:hover:bg-gray-200"
        />
        <RoundButton
          icon={HiChevronLeft}
          label="Previous screenshot"
          onClick={() => stepByHand(-1)}
          className={ARROW_BUTTON}
        />
        <div className="flex min-w-0 flex-1 gap-1.5">
          {screenshots.map(({ title }, segment) => (
            <button
              key={title}
              type="button"
              aria-label={title}
              aria-current={segment === index}
              onClick={() => pick(segment)}
              className={`flex h-11 flex-1 items-center rounded ${FOCUS_RING}`}
            >
              <span className="h-[5px] w-full overflow-hidden rounded-full bg-gray-300 dark:bg-gray-600">
                <span
                  onAnimationEnd={() => step(1)}
                  className={`block h-full bg-deep-green dark:bg-accent-green ${segmentFill(
                    segment
                  )}`}
                />
              </span>
            </button>
          ))}
        </div>
        <RoundButton
          icon={HiChevronRight}
          label="Next screenshot"
          onClick={() => stepByHand(1)}
          className={ARROW_BUTTON}
        />
      </div>

      <p
        aria-live={isPlaying ? "off" : "polite"}
        className="min-h-[4.75rem] text-pretty px-5 pt-2 text-gray-600 dark:text-gray-300 sm:min-h-[3rem]"
      >
        <strong className="text-black dark:text-white">{current.title}.</strong>{" "}
        {current.caption}
      </p>

      <div className="hidden h-[7.5rem] auto-cols-fr grid-flow-col gap-2.5 px-5 pb-5 sm:grid">
        {screenshots.map(({ title, image }, thumbnail) => (
          <button
            key={image}
            type="button"
            aria-label={title}
            aria-current={thumbnail === index}
            onClick={() => pick(thumbnail)}
            className={`overflow-hidden rounded-lg border-2 ${FOCUS_RING} ${
              thumbnail === index
                ? "border-deep-green dark:border-accent-green"
                : "border-gray-300 dark:border-gray-600"
            }`}
          >
            <img
              src={image}
              alt=""
              className="h-full w-full object-cover object-top"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
