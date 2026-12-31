import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDegreeProgress } from "./useDegreeProgress";

const progressBody = {
  planId: 1,
  programCode: "CMPT_MAJOR",
  requirements: [{ requirementId: 2, name: "Writing", status: "planned" }],
};

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

describe("useDegreeProgress", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does not request anything for a guest", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDegreeProgress(null, [1, 2]));

    expect(result.current.requirements).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads the requirement progress of a saved plan", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(progressBody));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDegreeProgress(1, [5]));

    await waitFor(() => expect(result.current.requirements).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/plans/1/progress?program=CMPT_MAJOR",
      expect.anything(),
    );
  });

  it("reloads when the courses in the plan change, but not when only their order does", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(progressBody));
    vi.stubGlobal("fetch", fetchMock);

    const { result, rerender } = renderHook(
      ({ ids }) => useDegreeProgress(1, ids),
      { initialProps: { ids: [1, 2] } },
    );
    await waitFor(() => expect(result.current.requirements).toBeDefined());

    rerender({ ids: [2, 1] });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender({ ids: [1, 2, 3] });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("reloads when a course is marked completed, even though the plan did not change", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(progressBody));
    vi.stubGlobal("fetch", fetchMock);

    const { result, rerender } = renderHook(
      ({ done }) => useDegreeProgress(1, [1, 2], done),
      { initialProps: { done: [] as number[] } },
    );
    await waitFor(() => expect(result.current.requirements).toBeDefined());

    rerender({ done: [1] });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    rerender({ done: [] });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  });

  it("reports an error and keeps going", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: "Program not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })),
    );

    const { result } = renderHook(() => useDegreeProgress(1, []));

    await waitFor(() => expect(result.current.error).toBe("Program not found"));
  });
});
