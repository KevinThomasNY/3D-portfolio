import { useState } from "react";
import { SECTION_ID } from "../../constants";
import SectionHeading from "../SectionHeading";
import DemoDialog from "./DemoDialog";
import ProjectInfo from "./ProjectInfo";
import { PROJECTS, type FeaturedProject } from "./projects";
import { FOCUS_RING } from "./styles";

interface ProjectProps {
  project: FeaturedProject;
  onWatchDemo: () => void;
}

function Project({ project, onWatchDemo }: ProjectProps) {
  const { name, kind, description, bgColor, screenshots } = project;
  const [cover] = screenshots;

  return (
    <article className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 md:gap-8 lg:grid-cols-[1.05fr_1fr]">
      <button
        type="button"
        onClick={onWatchDemo}
        aria-label={`Open the ${name} demo`}
        className={`aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-lg border border-gray-300 dark:border-transparent ${cover.background} ${FOCUS_RING}`}
      >
        <img
          src={cover.image}
          alt={cover.alt}
          className="h-full w-full object-contain transition-transform duration-300 ease-out hover:scale-[1.02]"
        />
      </button>

      <div>
        <p className="pb-1 text-sm text-deep-green dark:text-accent-green">
          {kind}
        </p>
        <h2 className="text-3xl font-bold">{name}</h2>
        <p
          className={`${bgColor} mb-6 mt-4 text-pretty rounded-lg p-6 text-lg text-white`}
        >
          {description}
        </p>
        <ProjectInfo project={project} onWatchDemo={onWatchDemo} />
      </div>
    </article>
  );
}

export default function Projects() {
  // Index of the project whose demo is open.
  const [demoIndex, setDemoIndex] = useState<number | null>(null);
  const nextIndex = ((demoIndex ?? 0) + 1) % PROJECTS.length;

  return (
    <section id={SECTION_ID.Projects} className="mx-auto max-w-6xl p-4">
      <SectionHeading>Projects</SectionHeading>
      <div className="space-y-16 pt-8 md:space-y-24 md:pt-0">
        {PROJECTS.map((project, index) => (
          <Project
            key={project.name}
            project={project}
            onWatchDemo={() => setDemoIndex(index)}
          />
        ))}
      </div>
      {demoIndex !== null && (
        <DemoDialog
          project={PROJECTS[demoIndex]}
          nextProject={PROJECTS[nextIndex]}
          onNext={() => setDemoIndex(nextIndex)}
          onClose={() => setDemoIndex(null)}
        />
      )}
    </section>
  );
}
