import { useContext, createContext } from "react";
import type { Grade, Status, UserCourse } from "#types/UserCourses";
import type { Course } from "#types/Course";

interface UserCoursesContext {
  userCourses: UserCourse[];
  isLoading: boolean;
  error: string | null;
  completedCredits: number;
  inProgressCredits: number;
  setCourseStatus: (
    course: Course,
    status: Status,
    grade?: Grade | null,
  ) => Promise<void>;
  removeCourse: (courseId: number) => Promise<void>;
}

export const UserCoursesContext = createContext<UserCoursesContext | undefined>(
  undefined,
);

export const useUserCourses = () => {
  const context = useContext(UserCoursesContext);
  if (!context) {
    throw new Error("Error with useUserCourses hook.");
  }
  return context;
};
