import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** Hugging Face's skills for machine learning work, under the Apache 2.0 license. */
export function huggingfaceSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "huggingface-skills",
      label: "Hugging Face Skills",
      homepage: "https://github.com/huggingface/skills",
      repository: "https://github.com/huggingface/skills",
      roots: ["skills"],
    },
    read,
  );
}
