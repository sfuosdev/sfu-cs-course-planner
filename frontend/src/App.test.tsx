import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as UserCoursesApi from "#api/UserCoursesApi";
import { useAuth } from "#contexts/AuthContext";
import { UserCoursesContextProvider } from "#contexts/UserCoursesContextProvider";
import { usePlan } from "#services/hooks/usePlan";
import { checkPrerequisites } from "#services/prerequisites";
import App from "./App";
import { termKey } from "./components/planner/plannerUtils";

vi.mock("#api/UserCoursesApi", () => ({
  getUserCourses: vi.fn(),
  upsertUserCourse: vi.fn(),
  deleteUserCourse: vi.fn(),
}));
vi.mock("#contexts/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("#services/hooks/usePlan", () => ({ usePlan: vi.fn() }));
vi.mock("#services/prerequisites", () => ({ checkPrerequisites: vi.fn() }));
vi.mock("./components/SearchPanel", () => ({ SearchPanel: () => null }));

const cmpt125 = { id: 1, courseCode: "CMPT 125", title: "CMPT 125", credits: 3 };
const cmpt225 = { id: 2, courseCode: "CMPT 225", title: "CMPT 225", credits: 3 };

const renderApp = ({ signedIn }: { signedIn: boolean }) => {
  // One object for every render, like the real context: a new user would refetch
  const auth = {
    currentUser: signedIn
      ? { id: 1, email: "user@example.com", username: "user" }
      : null,
    isLoading: false,
    clearCurrentUser: vi.fn(),
  } as unknown as ReturnType<typeof useAuth>;
  vi.mocked(useAuth).mockReturnValue(auth);

  render(
    <MemoryRouter>
      <UserCoursesContextProvider>
        <App />
      </UserCoursesContextProvider>
    </MemoryRouter>,
  );
};

describe("prerequisite badges and completed courses", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    // Both courses are in the same term, so CMPT 225 comes too early
    vi.mocked(usePlan).mockReturnValue({
      planCourses: [
        { id: 11, course: cmpt125, year: 1, season: "fall" },
        { id: 12, course: cmpt225, year: 1, season: "fall" },
      ],
      plannedCourses: { [termKey(1, "Fall")]: [cmpt125, cmpt225] },
      isCoursePlanned: () => true,
      addCourse: vi.fn(),
      removeCourse: vi.fn(),
      moveCourse: vi.fn(),
      status: "Saved",
    } as unknown as ReturnType<typeof usePlan>);

    // Answers like the server: CMPT 225 needs CMPT 125
    vi.mocked(checkPrerequisites).mockImplementation(
      async (_courses, completedCourseIds) => {
        const met = completedCourseIds.includes(cmpt125.id);
        return {
          courses: [
            {
              course: cmpt225,
              year: 1,
              season: "fall",
              status: met ? "met" : "out_of_order",
              unmetGroups: met ? [] : [[cmpt125]],
              hasUnsupportedPrerequisites: false,
            },
          ],
        };
      },
    );
  });

  it("updates the badge when a prerequisite is ticked and unticked", async () => {
    renderApp({ signedIn: false });
    expect(await screen.findByText("Prereq too late")).toBeInTheDocument();
    const checkbox = screen.getByRole("checkbox", {
      name: "Mark CMPT 125 as completed",
    });

    await userEvent.click(checkbox);
    await waitFor(() =>
      expect(screen.queryByText("Prereq too late")).not.toBeInTheDocument(),
    );

    await userEvent.click(checkbox);
    expect(await screen.findByText("Prereq too late")).toBeInTheDocument();
  });

  it("sends a signed-in user's completed courses, not the ones in progress", async () => {
    vi.mocked(UserCoursesApi.getUserCourses).mockResolvedValue([
      { id: 1, course: cmpt125, status: "completed", grade: null },
      { id: 2, course: cmpt225, status: "in_progress", grade: null },
    ]);

    renderApp({ signedIn: true });

    await waitFor(() =>
      expect(checkPrerequisites).toHaveBeenLastCalledWith(
        [
          { courseId: 1, year: 1, season: "fall" },
          { courseId: 2, year: 1, season: "fall" },
        ],
        [1],
        expect.any(AbortSignal),
      ),
    );
  });
});
