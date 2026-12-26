import { useCallback, useEffect, useRef, useState } from "react";
import type { ProjectBase, ThemeProps } from "../types";
import { SECTION_ID, imageUrl } from "../constants";
import { GITHUB_REPO } from "../profileLinks";
import { oppositeTheme, type Theme } from "../theme";
import ExternalLink from "./ExternalLink";
import SectionHeading from "./SectionHeading";

interface FeaturedProject extends ProjectBase {
  githubLink: string;
  liveLink?: string;
  bgColor: string;
}

interface ProjectImageProps {
  project: FeaturedProject;
  onOpen: (project: FeaturedProject) => void;
}

interface ImageModalProps {
  project: FeaturedProject | null;
  isOpen: boolean;
  onClose: () => void;
}

interface ProjectLinkProps {
  href: string;
  iconSrc: string;
  alt: string;
}

interface ProjectProps {
  project: FeaturedProject;
  theme: Theme;
  onImageOpen: (project: FeaturedProject) => void;
}

const PROJECTS: FeaturedProject[] = [
  {
    name: "Password Manager",
    description:
      "A full stack application for securely managing passwords. Built with React, TypeScript, Node.js, and Express.js. Uses Drizzle ORM with SQLite for data persistence, featuring user authentication, encrypted password storage, and a modern UI with Tailwind CSS.",
    technologies: ["React", "TypeScript", "Nodejs", "Express-js", "SQLite"],
    githubLink: GITHUB_REPO.PasswordManager,
    image: imageUrl("password_manager.png"),
    alt: "Password Manager screenshot",
    bgColor: "bg-accent-purple",
  },
  {
    name: "Maze Game",
    description:
      "The Maze Game is a 2D Java game that includes randomly generated mazes. Each level presents players with progressively complex and challenging obstacles.",
    technologies: ["Java"],
    githubLink: GITHUB_REPO.MazeGame,
    liveLink: "https://finding-biscuit.vercel.app/",
    image: imageUrl("maze_game.png"),
    alt: "Finding Biscuit maze game screenshot",
    bgColor: "bg-dark-green",
  },
  {
    name: "Winterhold University",
    description:
      "This is a full stack website built for a System Design and Implementation class. The goal was to create a college registration system. There are 4 different logins: student, faculty, researcher, and admin.",
    technologies: ["JavaScript", "MySQL", "PHP"],
    githubLink: GITHUB_REPO.WinterholdUniversity,
    image: imageUrl("winterhold.png"),
    alt: "Winterhold University website screenshot",
    bgColor: "bg-accent-purple",
  },
];

// Technologies whose icon is an SVG. Every other icon is a PNG logo.
const SVG_TECH_ICONS = [
  "java",
  "react",
  "nodejs",
  "express-js",
  "typescript",
  "sqlite",
];

function getTechIcon(tech: string): string {
  const techLower = tech.toLowerCase();
  if (SVG_TECH_ICONS.includes(techLower))
    return imageUrl(`icons8-${techLower}.svg`);
  return imageUrl(`logos_${techLower}.png`);
}

function ProjectImage({ project, onOpen }: ProjectImageProps) {
  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        onClick={() => onOpen(project)}
        aria-label={`View larger image of ${project.name}`}
        className="cursor-zoom-in overflow-hidden rounded focus:outline-none focus-visible:ring-4 focus-visible:ring-accent-green"
      >
        <img
          src={project.image}
          alt={project.alt}
          className="transition-transform duration-300 ease-out hover:scale-[1.02]"
        />
      </button>
    </div>
  );
}

function ImageModal({ project, isOpen, onClose }: ImageModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousActiveElement = document.activeElement as HTMLElement | null;
    const previousBodyOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousActiveElement?.focus();
    };
  }, [isOpen, onClose]);

  if (!project) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${project.name} image preview`}
      aria-hidden={!isOpen}
      onClick={onClose}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm transition-opacity duration-300 ease-out ${
        isOpen ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={`relative transition duration-300 ease-out ${
          isOpen ? "translate-y-0 scale-100" : "translate-y-4 scale-95"
        }`}
      >
        <img
          src={project.image}
          alt={project.alt}
          className="max-h-[85vh] max-w-[92vw] rounded-lg object-contain shadow-2xl sm:max-w-[85vw]"
        />
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          tabIndex={isOpen ? 0 : -1}
          aria-label="Close image preview"
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-2xl text-white transition hover:bg-black focus:outline-none focus-visible:ring-4 focus-visible:ring-accent-green"
        >
          &times;
        </button>
      </div>
    </div>
  );
}

function ProjectLink({ href, iconSrc, alt }: ProjectLinkProps) {
  return (
    <ExternalLink
      href={href}
      className="mr-2 inline-block transition duration-200 ease-in-out hover:scale-110"
    >
      <img className="w-8 md:w-9" src={iconSrc} alt={alt} />
    </ExternalLink>
  );
}

function Project({ project, theme, onImageOpen }: ProjectProps) {
  // Icons contrast with the page, so they use the other theme's artwork.
  const iconVariant = oppositeTheme(theme);

  return (
    <div className="md:pb-16 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
      <ProjectImage project={project} onOpen={onImageOpen} />

      <div>
        <h2 className="pb-4 text-2xl">{project.name}</h2>
        <p className={`${project.bgColor} p-6 text-white`}>{project.description}</p>
        <div className="flex flex-row py-4">
          {project.technologies.map((tech) => (
            <img key={tech} src={getTechIcon(tech)} alt={tech} className="mr-4" />
          ))}
        </div>
        <div>
          <ProjectLink
            href={project.githubLink}
            iconSrc={imageUrl(`logos_github_${iconVariant}.png`)}
            alt="github"
          />
          {project.liveLink && (
            <ProjectLink
              href={project.liveLink}
              iconSrc={imageUrl(`logos_live_site_${iconVariant}.png`)}
              alt="live site"
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function Projects({ theme }: ThemeProps) {
  const [selectedProject, setSelectedProject] =
    useState<FeaturedProject | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const closeModal = useCallback(() => setIsModalOpen(false), []);

  const openModal = (project: FeaturedProject) => {
    setSelectedProject(project);
    requestAnimationFrame(() => setIsModalOpen(true));
  };

  return (
    <section id={SECTION_ID.Projects} className="mx-auto max-w-6xl p-4">
      <SectionHeading>Projects</SectionHeading>
      <div className="space-y-16">
        {PROJECTS.map((project) => (
          <Project
            key={project.name}
            project={project}
            theme={theme}
            onImageOpen={openModal}
          />
        ))}
      </div>
      <ImageModal
        project={selectedProject}
        isOpen={isModalOpen}
        onClose={closeModal}
      />
    </section>
  );
}
