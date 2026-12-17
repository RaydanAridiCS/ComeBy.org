// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useTurnstile } from "@/components/forms/use-turnstile";

afterEach(() => vi.useRealTimers());

describe("useTurnstile", () => {
  it("hands a token out once and asks for a new check, so a second attempt can pass", async () => {
    const { result } = renderHook(() => useTurnstile("site-key"));
    const firstRound = result.current.widget.round;
    act(() => result.current.widget.onToken("first"));

    let taken: string | null = null;
    await act(async () => {
      taken = await result.current.take();
    });
    expect(taken).toBe("first");
    expect(result.current.widget.round).toBe(firstRound + 1);

    act(() => result.current.widget.onToken("second"));
    await act(async () => {
      taken = await result.current.take();
    });
    expect(taken).toBe("second");
  });

  it("waits for a check that is still running, and gives up after a while", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useTurnstile("site-key"));

    const waiting = result.current.take();
    act(() => result.current.widget.onToken("late"));
    expect(await waiting).toBe("late");

    const blocked = result.current.take();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(await blocked).toBeNull();
  });

  it("does nothing without a site key", async () => {
    const { result } = renderHook(() => useTurnstile(undefined));
    expect(await result.current.take()).toBeNull();
  });
});
