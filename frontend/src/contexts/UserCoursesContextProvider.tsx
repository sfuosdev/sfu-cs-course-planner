import {
  deleteUserCourse,
  getUserCourses,
  upsertUserCourse,
} from "#api/UserCoursesApi";
import type { Grade, Status, UserCourse } from "#types/UserCourses";
import { useEffect, useState, type ReactNode } from "react";
import { UserCoursesContext } from "./UserCoursesContext";
import type { Course } from "#types/Course";
import { useAuth } from "./AuthContext";

export const UserCoursesContextProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [userCourses, setUserCourses] = useState<UserCourse[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const { currentUser, isLoading: authLoading } = useAuth();

  const completedCredits = userCourses
    .filter((c) => c.status === "completed")
    .reduce((sum, c) => sum + c.course.credits, 0);

  const inProgressCredits = userCourses
    .filter((c) => c.status === "in_progress")
    .reduce((sum, c) => sum + c.course.credits, 0);

  const setCourseStatus = async (
    course: Course,
    status: Status,
    grade: Grade | null = null,
  ): Promise<void> => {
    if (!currentUser) {
      const localEntry: UserCourse = {
        id: course.id,
        course,
        status,
        grade,
      };
      setUserCourses((prev) => {
        const exists = prev.some((c) => {
          return c.course.id === course.id;
        });
        return exists
          ? prev.map((c) => {
              return c.course.id === course.id ? localEntry : c;
            })
          : [...prev, localEntry];
      });
      return;
    }

    const updated = await upsertUserCourse(course.id, { status, grade });
    setUserCourses((prev) => {
      const exists = prev.some((c) => {
        return c.course.id === course.id;
      });
      return exists
        ? prev.map((c) => {
            return c.course.id === course.id ? updated : c;
          })
        : [...prev, updated];
    });
  };

  const removeCourse = async (courseId: number): Promise<void> => {
    if (currentUser) {
      await deleteUserCourse(courseId);
    }
    setUserCourses((prev) => prev.filter((c) => c.course.id !== courseId));
  };

  useEffect(() => {
    const fetchUserCourses = async () => {
      if (authLoading) {
        return;
      }

      if (!currentUser) {
        setUserCourses([]);
        setError(null);
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError(null);
        setUserCourses(await getUserCourses());
      } catch (error) {
        setError("Error with fetching user courses.");
        console.error(error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchUserCourses();
  }, [authLoading, currentUser]);

  return (
    <UserCoursesContext.Provider
      value={{
        userCourses,
        isLoading,
        error,
        completedCredits,
        inProgressCredits,
        setCourseStatus,
        removeCourse,
      }}
    >
      {children}
    </UserCoursesContext.Provider>
  );
};
