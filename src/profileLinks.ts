export const githubProfileUrl = "https://github.com/KevinThomasNY";
export const linkedInProfileUrl = "https://www.linkedin.com/in/kevin-thomas-ny/";

export function githubRepoUrl(repository: string): string {
  return `${githubProfileUrl}/${repository}`;
}

// Repositories linked from more than one section.
export const GITHUB_REPO = {
  PasswordManager: githubRepoUrl("password-manager"),
  MazeGame: githubRepoUrl("java-2d-game"),
  WinterholdUniversity: githubRepoUrl("Winterhold-University"),
} as const;
