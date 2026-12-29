import { useEffect, useRef, useState } from "react";
import { HiArrowRight, HiXMark } from "react-icons/hi2";
import type { FeaturedProject } from "./projects";
import ProjectInfo from "./ProjectInfo";
import Slideshow from "./Slideshow";
import { FOCUS_RING } from "./styles";

interface DemoDialogProps {
  project: FeaturedProject;
  nextProject: FeaturedProject;
  onNext: () => void;
  onClose: () => void;
}

export default function DemoDialog({
  project,
  nextProject,
  onNext,
  onClose,
}: DemoDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The dialog fades out before it closes.
  const [isClosing, setIsClosing] = useState(false);
  const { name, kind, description, bgColor, screenshots } = project;

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
  }, []);

  const startClosing = () => setIsClosing(true);

  const showNext = () => {
    dialog.current!.scrollTo({ top: 0 });
    onNext();
  };

  return (
    <dialog
      ref={dialog}
      aria-label={`${name} demo`}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        startClosing();
      }}
      onAnimationEnd={(event) => {
        if (isClosing && event.target === event.currentTarget) {
          dialog.current!.close();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) startClosing();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[1160px] overflow-y-auto rounded-2xl border border-gray-300 bg-white p-0 text-black shadow-2xl outline-none backdrop:bg-black/80 dark:border-gray-700 dark:bg-dark-card dark:text-white ${
        isClosing
          ? "animate-fade-out backdrop:animate-fade-out"
          : "animate-dialog-in backdrop:animate-fade-in motion-reduce:animate-fade-in"
      }`}
    >
      <div className="relative lg:grid lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-white py-3 pl-5 pr-3 dark:bg-dark-card lg:absolute lg:right-0 lg:bg-transparent lg:p-4 lg:dark:bg-transparent">
          <span className="text-lg font-bold lg:hidden">{name}</span>
          <button
            type="button"
            aria-label="Close demo"
            onClick={startClosing}
            className={`flex h-11 w-11 items-center justify-center rounded-full bg-dark-bg text-white transition-colors hover:bg-black ${FOCUS_RING}`}
          >
            <HiXMark aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <Slideshow key={name} screenshots={screenshots} />

        <div className="flex flex-col">
          <div className={`${bgColor} p-6 text-white transition-colors`}>
            <div key={name} className="animate-fade-in">
              <p className="text-sm font-semibold lg:leading-7">{kind}</p>
              <h2 className="mb-2 mt-1 text-3xl font-bold">{name}</h2>
              <p className="text-pretty">{description}</p>
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-6 px-6 pb-3 pt-6">
            <div key={name} className="animate-fade-in">
              <ProjectInfo project={project} />
            </div>
            <button
              type="button"
              onClick={showNext}
              className={`flex min-h-[52px] items-center justify-between border-t border-gray-300 text-left hover:text-deep-green dark:border-gray-600 dark:hover:text-accent-green ${FOCUS_RING}`}
            >
              Next: {nextProject.name}
              <HiArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
