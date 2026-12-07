/**
 * Licenses that let anyone copy, change and share a skill, provided its notice goes with it. Each
 * is recognized by sentences only its own text has; anything else, including one of these with
 * added terms, is not recognized.
 */
const PERMISSIVE: Array<{ id: string; phrases: string[] }> = [
  {
    id: "MIT",
    phrases: [
      "permission is hereby granted, free of charge, to any person obtaining a copy",
      "the above copyright notice and this permission notice shall be included",
    ],
  },
  {
    id: "Apache-2.0",
    phrases: [
      "apache license version 2.0",
      "terms and conditions for use, reproduction, and distribution",
    ],
  },
  { id: "Apache-2.0", phrases: ['licensed under the apache license, version 2.0 (the "license")'] },
  {
    id: "BSD-3-Clause",
    phrases: [
      "redistribution and use in source and binary forms, with or without modification, are permitted",
      "neither the name of",
    ],
  },
  {
    id: "BSD-2-Clause",
    phrases: [
      "redistribution and use in source and binary forms, with or without modification, are permitted",
    ],
  },
  {
    id: "ISC",
    phrases: [
      "permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted",
    ],
  },
  { id: "CC0-1.0", phrases: ["cc0 1.0 universal"] },
];

/** Terms a permissive license does not have. */
const RESTRICTIONS = ["commons clause", "non-commercial", "noncommercial"];

function normalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** The SPDX identifier of a license file's text, when it is one that permits sharing. */
export function permissiveLicense(text: string): string | null {
  const body = normalized(text);
  if (RESTRICTIONS.some((words) => body.includes(words))) return null;
  return (
    PERMISSIVE.find(({ phrases }) => phrases.every((phrase) => body.includes(phrase)))?.id ?? null
  );
}
