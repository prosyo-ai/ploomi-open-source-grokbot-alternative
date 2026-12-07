import { describe, expect, it } from "vitest";
import { permissiveLicense } from "./skill-license.js";

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software. The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.`;

describe("permissiveLicense", () => {
  it("names a license by its own text, including Apache's short notice", () => {
    expect(permissiveLicense(MIT)).toBe("MIT");
    expect(
      permissiveLicense(
        'Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file',
      ),
    ).toBe("Apache-2.0");
  });

  it("refuses a permissive license with added terms, and terms it does not know", () => {
    expect(permissiveLicense(`${MIT}\n\n"Commons Clause" License Condition v1.0`)).toBeNull();
    expect(
      permissiveLicense("Use of these Materials is governed by the Developer Terms."),
    ).toBeNull();
  });
});
