import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** Anthropic's example skills. Each folder carries its own license, so only the permissively licensed ones are read. */
export function anthropicSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "anthropic-skills",
      label: "Anthropic Skills",
      homepage: "https://github.com/anthropics/skills",
      repository: "https://github.com/anthropics/skills",
      roots: ["skills"],
    },
    read,
  );
}
