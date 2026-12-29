import { HiArrowTopRightOnSquare, HiCheck, HiPlay } from "react-icons/hi2";
import { SiGithub } from "react-icons/si";
import ExternalLink from "../ExternalLink";
import type { FeaturedProject } from "./projects";
import { PRIMARY_ACTION, SECONDARY_ACTION } from "./styles";

interface ProjectInfoProps {
  project: FeaturedProject;
  // Adds a "Watch demo" button. The demo itself leaves this out.
  onWatchDemo?: () => void;
}

// A project's highlights, technologies and links.
export default function ProjectInfo({
  project,
  onWatchDemo,
}: ProjectInfoProps) {
  const { name, highlights, technologies, liveLink, githubLink } = project;

  return (
    <div className="space-y-6">
      <ul className="space-y-2 text-pretty text-gray-800 dark:text-gray-200">
        {highlights.map((highlight) => (
          <li key={highlight} className="flex gap-2.5">
            <HiCheck
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 flex-none text-deep-green dark:text-accent-green"
            />
            {highlight}
          </li>
        ))}
      </ul>

      <ul aria-label="Technologies" className="flex flex-wrap gap-2">
        {technologies.map(({ name: technology, icon, invertInDark }) => (
          <li
            key={technology}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-600 dark:bg-dark-card"
          >
            <img
              src={icon}
              alt=""
              className={`h-[18px] w-[18px] ${
                invertInDark ? "dark:invert" : ""
              }`}
            />
            {technology}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2 max-xl:[&>:first-child:nth-last-child(3)]:basis-full">
        {liveLink && (
          <ExternalLink href={liveLink} className={PRIMARY_ACTION}>
            Play the game
            <HiArrowTopRightOnSquare aria-hidden="true" className="h-4 w-4" />
          </ExternalLink>
        )}
        {onWatchDemo && (
          <button
            type="button"
            onClick={onWatchDemo}
            aria-label={`Watch demo of ${name}`}
            className={liveLink ? SECONDARY_ACTION : PRIMARY_ACTION}
          >
            <HiPlay aria-hidden="true" className="h-4 w-4" />
            Watch demo
          </button>
        )}
        <ExternalLink
          href={githubLink}
          aria-label={`View code for ${name} on GitHub`}
          className={SECONDARY_ACTION}
        >
          <SiGithub aria-hidden="true" className="h-[18px] w-[18px]" />
          View code
        </ExternalLink>
      </div>
    </div>
  );
}
