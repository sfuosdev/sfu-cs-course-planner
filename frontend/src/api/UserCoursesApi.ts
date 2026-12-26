import type { UserCourse, UserCourseUpdate } from "#types/UserCourses";
import { apiRequest } from "#services/apiClient";

export const getUserCourses = async (): Promise<UserCourse[]> => {
  return apiRequest<UserCourse[]>("/user-courses", {
    credentials: "include",
  });
};

export const upsertUserCourse = async (
  course_id: number,
  request_body: UserCourseUpdate,
): Promise<UserCourse> => {
  return apiRequest<UserCourse>(`/user-courses/${course_id}`, {
    method: "PUT",
    credentials: "include",
    body: JSON.stringify(request_body),
  });
};

export const deleteUserCourse = async (course_id: number): Promise<void> => {
  return apiRequest<void>(`/user-courses/${course_id}`, {
    method: "DELETE",
    credentials: "include",
  });
};
