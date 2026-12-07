import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** The community skills collected in Awesome GitHub Copilot, under the MIT license unless a skill carries its own. */
export function awesomeCopilotSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "awesome-copilot",
      label: "Awesome GitHub Copilot",
      homepage: "https://github.com/github/awesome-copilot",
      repository: "https://github.com/github/awesome-copilot",
      roots: ["skills"],
    },
    read,
  );
}
