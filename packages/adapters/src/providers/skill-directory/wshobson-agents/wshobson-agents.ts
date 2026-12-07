import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** The skills in wshobson/agents plugins, under the MIT license. */
export function wshobsonAgentsSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "wshobson-agents",
      label: "wshobson/agents",
      homepage: "https://github.com/wshobson/agents",
      repository: "https://github.com/wshobson/agents",
      roots: ["plugins"],
    },
    read,
  );
}
