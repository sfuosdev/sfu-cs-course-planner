import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Course } from "#types/Course";
import type { RequirementProgress } from "#types/Progress";
import { ProgressRail } from "./ProgressRail";
import { describeRequirement, describeStatus } from "./requirementText";

const course = (id: number, courseCode: string, credits = 3): Course => ({
  id,
  courseCode,
  title: courseCode,
  credits,
});

const requirement = (overrides: Partial<RequirementProgress>): RequirementProgress => ({
  requirementId: 1,
  name: "Depth",
  status: "missing",
  minCourses: 4,
  minCredits: null,
  completedCount: 0,
  plannedCount: 1,
  coursesRemaining: 3,
  completedCredits: 0,
  plannedCredits: 3,
  creditsRemaining: 0,
  usesPermissionCourse: false,
  countedCourses: [],
  ...overrides,
});

describe("ProgressRail", () => {
  it("shows total, upper division and upper division CS units against the degree goals", () => {
    const courses = [course(1, "CMPT 225"), course(2, "CMPT 310"), course(3, "MATH 340", 4)];

    render(<ProgressRail plannedCourses={courses} isGuest={false} />);

    expect(screen.getByRole("progressbar", { name: "Total units" })).toHaveAttribute("aria-valuenow", "10");
    expect(screen.getByRole("progressbar", { name: "Total units" })).toHaveAttribute("aria-valuemax", "120");
    expect(screen.getByRole("progressbar", { name: "Upper division" })).toHaveAttribute("aria-valuenow", "7");
    expect(screen.getByRole("progressbar", { name: "Upper division" })).toHaveAttribute("aria-valuemax", "45");
    expect(
      screen.getByRole("progressbar", { name: "Upper division CMPT, MACM, MATH" }),
    ).toHaveAttribute("aria-valuemax", "39");
  });

  it("caps the meter at the goal", () => {
    const courses = Array.from({ length: 45 }, (_, i) => course(i, `CMPT ${100 + i}`));

    render(<ProgressRail plannedCourses={courses} isGuest={false} />);

    expect(screen.getByRole("progressbar", { name: "Total units" })).toHaveAttribute("aria-valuenow", "120");
  });

  it("asks guests to log in instead of listing requirements", () => {
    render(<ProgressRail plannedCourses={[]} isGuest />);

    expect(screen.getByText(/log in to see which degree requirements/i)).toBeInTheDocument();
  });

  it("lists each requirement with its status", () => {
    const requirements = [
      requirement({ requirementId: 1, name: "Writing", status: "planned", minCourses: 1, coursesRemaining: 0, plannedCount: 1 }),
      requirement({ requirementId: 2, name: "Depth" }),
    ];

    render(<ProgressRail plannedCourses={[]} requirements={requirements} isGuest={false} />);

    const writing = screen.getByText("Writing").closest(".requirement-row") as HTMLElement;
    expect(within(writing).getByText("Planned")).toBeInTheDocument();
    expect(within(writing).getByText("1 of 1 course")).toBeInTheDocument();
    const depth = screen.getByText("Depth").closest(".requirement-row") as HTMLElement;
    expect(within(depth).getByText("3 to go")).toBeInTheDocument();
    expect(within(depth).getByText("1 of 4 courses")).toBeInTheDocument();
  });

  it("shows when a requirement uses a course that needs permission", () => {
    const requirements = [requirement({ status: "planned", usesPermissionCourse: true, coursesRemaining: 0 })];

    render(<ProgressRail plannedCourses={[]} requirements={requirements} isGuest={false} />);

    expect(screen.getByText(/needs permission/i)).toBeInTheDocument();
  });

  it("shows an error when the requirements could not be loaded", () => {
    render(<ProgressRail plannedCourses={[]} isGuest={false} error="Program not found" />);

    expect(screen.getByRole("alert")).toHaveTextContent("Program not found");
  });
});

describe("requirement text", () => {
  it("describes credit based requirements in units", () => {
    const text = describeRequirement(
      requirement({ minCourses: null, minCredits: 6, completedCredits: 0, plannedCredits: 4 }),
    );

    expect(text).toBe("4 of 6 units");
  });

  it("does not count past the requirement", () => {
    expect(describeRequirement(requirement({ plannedCount: 6 }))).toBe("4 of 4 courses");
  });

  it("says how much is left for a missing requirement", () => {
    expect(describeStatus(requirement({ minCourses: null, minCredits: 6, creditsRemaining: 2 }))).toBe("2 units to go");
    expect(describeStatus(requirement({ status: "met" }))).toBe("Met");
  });
});
