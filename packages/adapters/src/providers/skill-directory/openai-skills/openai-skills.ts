import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** OpenAI's curated skills catalog. Each folder carries its own license; skills under other terms are left out. */
export function openaiSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "openai-skills",
      label: "OpenAI Skills",
      homepage: "https://github.com/openai/skills",
      repository: "https://github.com/openai/skills",
      roots: ["skills/.curated"],
    },
    read,
  );
}
