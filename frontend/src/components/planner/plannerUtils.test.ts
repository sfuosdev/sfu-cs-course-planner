import { describe, expect, it } from "vitest";
import type { Course } from "#types/Course";
import {
  getUpperDivisionCsUnits,
  getUpperDivisionUnits,
  isUpperDivision,
  parseCourseCode,
} from "./plannerUtils";

const course = (courseCode: string, credits = 3): Course => ({
  id: Math.floor(Math.random() * 1e6),
  courseCode,
  title: courseCode,
  credits,
});

describe("credit calculation", () => {
  it("parses the department and level from a course code", () => {
    expect(parseCourseCode("CMPT 105W")).toEqual({ dept: "CMPT", level: 105 });
    expect(parseCourseCode("macm 401")).toEqual({ dept: "MACM", level: 401 });
    expect(parseCourseCode("???")).toEqual({ dept: "???", level: 0 });
  });

  it("treats 300 level and up as upper division", () => {
    expect(isUpperDivision(course("CMPT 225"))).toBe(false);
    expect(isUpperDivision(course("CMPT 300"))).toBe(true);
    expect(isUpperDivision(course("CMPT 413"))).toBe(true);
  });

  it("adds up upper division units", () => {
    const courses = [course("CMPT 225"), course("CMPT 310"), course("BUS 343", 4), course("CMPT 413")];

    expect(getUpperDivisionUnits(courses)).toBe(10);
  });

  it("only counts CMPT, MACM and MATH toward upper division CS units", () => {
    const courses = [
      course("CMPT 310"),
      course("MATH 340", 4),
      course("MACM 401"),
      course("BUS 343", 4),
      course("CMPT 125"),
    ];

    expect(getUpperDivisionCsUnits(courses)).toBe(10);
  });

  it("is zero for an empty plan", () => {
    expect(getUpperDivisionUnits([])).toBe(0);
    expect(getUpperDivisionCsUnits([])).toBe(0);
  });
});
