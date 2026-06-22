import { describe, expect, it } from "vitest";
import { errorMessage } from "../src/errorMessage.js";

describe("error message formatting", () => {
  it("uses nested aggregate error messages when the top-level message is blank", () => {
    const error = new AggregateError(
      [
        Object.assign(new Error("connect ECONNREFUSED ::1:5432"), { code: "ECONNREFUSED" }),
        Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" })
      ],
      ""
    );

    expect(errorMessage(error)).toBe(
      "ECONNREFUSED: connect ECONNREFUSED ::1:5432; ECONNREFUSED: connect ECONNREFUSED 127.0.0.1:5432"
    );
  });

  it("keeps normal error messages unchanged", () => {
    expect(errorMessage(new Error("DATABASE_URL is required"))).toBe("DATABASE_URL is required");
  });
});
