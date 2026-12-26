import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as UserCoursesApi from "#api/UserCoursesApi";
import { useAuth } from "#contexts/AuthContext";
import { UserCoursesContextProvider } from "#contexts/UserCoursesContextProvider";
import type { UserCourse } from "#types/UserCourses";
import { CompletedCheckbox } from "./CompletedCheckbox";

vi.mock("#api/UserCoursesApi", () => ({
  getUserCourses: vi.fn(),
  upsertUserCourse: vi.fn(),
  deleteUserCourse: vi.fn(),
}));

vi.mock("#contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const course = {
  id: 12,
  courseCode: "CMPT 225",
  title: "Data Structures",
  credits: 3,
};

const completedCourse: UserCourse = {
  id: 1,
  course,
  status: "completed",
  grade: null,
};

const signedInUser = { id: 1, email: "user@example.com", username: "user" };

const renderCheckbox = async ({ signedIn }: { signedIn: boolean }) => {
  // One object for every render, like the real context: a new user would refetch
  const auth = {
    currentUser: signedIn ? signedInUser : null,
    isLoading: false,
  } as unknown as ReturnType<typeof useAuth>;
  vi.mocked(useAuth).mockReturnValue(auth);

  render(
    <UserCoursesContextProvider>
      <CompletedCheckbox course={course} />
    </UserCoursesContextProvider>,
  );

  const checkbox = screen.getByRole("checkbox", {
    name: "Mark CMPT 225 as completed",
  });
  await waitFor(() => expect(checkbox).toBeEnabled());
  return checkbox;
};

describe("CompletedCheckbox", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(UserCoursesApi.getUserCourses).mockResolvedValue([]);
  });

  it("is ticked for a course already saved as completed", async () => {
    vi.mocked(UserCoursesApi.getUserCourses).mockResolvedValue([
      completedCourse,
    ]);

    expect(await renderCheckbox({ signedIn: true })).toBeChecked();
  });

  it("is not ticked for a course in progress", async () => {
    vi.mocked(UserCoursesApi.getUserCourses).mockResolvedValue([
      { ...completedCourse, status: "in_progress" },
    ]);

    expect(await renderCheckbox({ signedIn: true })).not.toBeChecked();
  });

  it("saves the course as completed when ticked", async () => {
    vi.mocked(UserCoursesApi.upsertUserCourse).mockResolvedValue(
      completedCourse,
    );
    const checkbox = await renderCheckbox({ signedIn: true });

    await userEvent.click(checkbox);

    await waitFor(() => expect(checkbox).toBeChecked());
    expect(UserCoursesApi.upsertUserCourse).toHaveBeenCalledExactlyOnceWith(
      12,
      { status: "completed", grade: null },
    );
  });

  it("removes the saved course when unticked", async () => {
    vi.mocked(UserCoursesApi.getUserCourses).mockResolvedValue([
      completedCourse,
    ]);
    vi.mocked(UserCoursesApi.deleteUserCourse).mockResolvedValue(undefined);
    const checkbox = await renderCheckbox({ signedIn: true });

    await userEvent.click(checkbox);

    await waitFor(() => expect(checkbox).not.toBeChecked());
    expect(UserCoursesApi.deleteUserCourse).toHaveBeenCalledExactlyOnceWith(12);
  });

  it("shows an error and stays unticked when saving fails", async () => {
    vi.mocked(UserCoursesApi.upsertUserCourse).mockRejectedValue(
      new Error("Request failed"),
    );
    const checkbox = await renderCheckbox({ signedIn: true });

    await userEvent.click(checkbox);

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save");
    expect(checkbox).not.toBeChecked();
  });

  it("works for guests without calling the API", async () => {
    const checkbox = await renderCheckbox({ signedIn: false });

    await userEvent.click(checkbox);
    await waitFor(() => expect(checkbox).toBeChecked());

    await userEvent.click(checkbox);
    await waitFor(() => expect(checkbox).not.toBeChecked());

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(UserCoursesApi.getUserCourses).not.toHaveBeenCalled();
    expect(UserCoursesApi.upsertUserCourse).not.toHaveBeenCalled();
    expect(UserCoursesApi.deleteUserCourse).not.toHaveBeenCalled();
  });
});
