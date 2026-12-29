import type { ProjectBase, ProjectImage } from "../../types";
import { imageUrl } from "../../constants";
import { GITHUB_REPO } from "../../profileLinks";

interface Technology {
  name: string;
  icon: string;
  // The logo is black, so dark mode inverts it.
  invertInDark?: boolean;
}

export interface Screenshot extends ProjectImage {
  title: string;
  caption: string;
  // Fills the frame around the image. Must be solid, so that slides don't show
  // through each other as they change.
  background: string;
}

export interface FeaturedProject extends ProjectBase {
  kind: string;
  highlights: string[];
  technologies: Technology[];
  githubLink: string;
  liveLink?: string;
  bgColor: string;
  // The first screenshot is also the project's image on the page.
  screenshots: [Screenshot, ...Screenshot[]];
}

function techIcon(file: string): string {
  return imageUrl(`tech/${file}.svg`);
}

// Behind screenshots of a small form, with room around it.
const FORM_BACKGROUND = "bg-[#dfe5e2] p-4 dark:bg-[#2b2f2d] sm:p-6";
const WINTERHOLD_BACKGROUND = "bg-[#333645]";
const MAZE_BACKGROUND = "bg-[#6b4a2f]";
const ISLAND_BACKGROUND = "bg-[#24402b]";

export const PROJECTS: FeaturedProject[] = [
  {
    name: "Password Manager",
    kind: "Web app",
    description:
      "A private password vault you host yourself. Save logins, generate strong passwords and check who signed in.",
    highlights: [
      "Each user’s passwords are encrypted, and admins can’t view them.",
      "Generates passwords with a custom length and character types.",
      "Starts with a single Docker command.",
    ],
    technologies: [
      { name: "React", icon: techIcon("react") },
      { name: "TypeScript", icon: techIcon("typescript") },
      { name: "Node.js", icon: techIcon("nodejs") },
      { name: "Express", icon: techIcon("express"), invertInDark: true },
      { name: "SQLite", icon: techIcon("sqlite") },
    ],
    githubLink: GITHUB_REPO.PasswordManager,
    bgColor: "bg-dark-green",
    screenshots: [
      {
        title: "Your vault",
        caption: "All your logins in one searchable list.",
        image: imageUrl("password_manager.png"),
        alt: "Password Manager table of saved logins",
        background: "bg-white",
      },
      {
        title: "Add a login",
        caption: "Save a password with its icon and security questions.",
        image: imageUrl("password_manager_add.png"),
        alt: "Password Manager form for adding a password",
        background: FORM_BACKGROUND,
      },
      {
        title: "Set the rules",
        caption: "Pick the length and characters for generated passwords.",
        image: imageUrl("password_manager_rules.png"),
        alt: "Password Manager password generation rules",
        background: FORM_BACKGROUND,
      },
      {
        title: "Check sign-ins",
        caption: "See your last five logins at a glance.",
        image: imageUrl("password_manager_logins.png"),
        alt: "Password Manager login history",
        background: FORM_BACKGROUND,
      },
    ],
  },
  {
    name: "Maze Game",
    kind: "Browser game",
    description:
      "Find your way through three mazes. Grab the key, fight off zombies and rescue Biscuit, a lost dog.",
    highlights: [
      "Mazes are randomly generated.",
      "Three levels, each harder than the last.",
      "Written in Java and playable in the browser.",
    ],
    technologies: [{ name: "Java", icon: techIcon("java") }],
    githubLink: GITHUB_REPO.MazeGame,
    liveLink: "https://finding-biscuit.vercel.app/",
    bgColor: "bg-accent-purple",
    screenshots: [
      {
        title: "Beat the maze",
        caption: "Get the key to pass the level. Boots make you faster.",
        image: imageUrl("maze_game.png"),
        alt: "Maze Game player fighting zombies in a maze",
        background: MAZE_BACKGROUND,
      },
      {
        title: "Start the story",
        caption: "Biscuit the dog is lost, and you set off to find him.",
        image: imageUrl("maze_game_title.png"),
        alt: "Maze Game title screen with the controls",
        background: ISLAND_BACKGROUND,
      },
      {
        title: "Find the cave",
        caption: "Cross the island and climb down into the dark.",
        image: imageUrl("maze_game_cave.png"),
        alt: "Maze Game cave entrance on the island",
        background: ISLAND_BACKGROUND,
      },
    ],
  },
  {
    name: "Winterhold University",
    kind: "Web app",
    description:
      "A college registration website. Students sign up for classes, faculty enter grades, and admins manage courses.",
    highlights: [
      "Four logins: student, faculty, researcher and admin.",
      "Checks open seats, prerequisites and time conflicts.",
      "Built for a System Design and Implementation class.",
    ],
    technologies: [
      { name: "JavaScript", icon: techIcon("javascript") },
      { name: "PHP", icon: techIcon("php") },
      { name: "MySQL", icon: techIcon("mysql") },
    ],
    githubLink: GITHUB_REPO.WinterholdUniversity,
    bgColor: "bg-dark-green",
    screenshots: [
      {
        title: "Pick your role",
        caption: "Each kind of user gets their own way in.",
        image: imageUrl("winterhold.png"),
        alt: "Winterhold University home page",
        background: WINTERHOLD_BACKGROUND,
      },
      {
        title: "Browse courses",
        caption: "Filter the catalog by department and see prerequisites.",
        image: imageUrl("winterhold_catalog.png"),
        alt: "Winterhold University course catalog",
        background: WINTERHOLD_BACKGROUND,
      },
      {
        title: "Plan a semester",
        caption: "Search every class by time, room and professor.",
        image: imageUrl("winterhold_schedule.png"),
        alt: "Winterhold University master schedule",
        background: WINTERHOLD_BACKGROUND,
      },
      {
        title: "Know the dates",
        caption: "Registration, holidays and finals in one calendar.",
        image: imageUrl("winterhold_calendar.png"),
        alt: "Winterhold University academic calendar",
        background: WINTERHOLD_BACKGROUND,
      },
    ],
  },
];
