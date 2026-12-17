import { githubProfileUrl, linkedInProfileUrl } from "../../profileLinks";

export interface Job {
  title: string;
  stack: string;
  // Project link. Jobs without one are skills, not projects.
  href?: string;
  // First frame of the job in the take.
  start: number;
  // Overrides href for the QR code dialog link.
  labelHref?: string;
}

// The GLB is one 30 fps take. Each showcase starts seven seconds into its job.
export const jobs: readonly Job[] = [
  {
    title: "Password Manager",
    stack: "React · TypeScript · Node.js",
    href: githubProfileUrl + "/password-manager",
    start: 0,
  },
  {
    title: "Maze Game",
    stack: "Java",
    href: githubProfileUrl + "/java-2d-game",
    start: 600,
  },
  {
    title: "Winterhold University",
    stack: "JavaScript · PHP · MySQL",
    href: githubProfileUrl + "/Winterhold-University",
    start: 1080,
  },
  {
    title: "Cloud & AWS",
    stack: "Docker · AWS Lambda · Amazon S3",
    start: 1680,
    labelHref: linkedInProfileUrl,
  },
];

export function wrap(index: number): number {
  return (index + jobs.length) % jobs.length;
}
