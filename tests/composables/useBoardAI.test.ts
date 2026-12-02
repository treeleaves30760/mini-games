import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardAI, type BoardAIWorkerMessage } from "~/composables/useBoardAI";

class SearchWorker {
  onmessage?: (event: { data: BoardAIWorkerMessage<string> }) => void;
  onerror?: () => void;
  postMessage = vi.fn<(request: { id: number }) => void>();
  terminate = vi.fn();

  result(info: string) {
    const [{ id }] = this.postMessage.mock.lastCall!;
    this.onmessage?.({ data: { id, type: "result", info } });
  }
}

describe("board AI lifecycle across restarts and mode switches", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("onBeforeUnmount", vi.fn()); // Nuxt's auto-import
    vi.stubGlobal("Worker", SearchWorker);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("ignores late results and errors from the worker for the previous game", () => {
    const workers: SearchWorker[] = [];
    const compute = vi.fn(() => "fallback");
    const ai = useBoardAI({
      createWorker: () => {
        const worker = new SearchWorker();
        workers.push(worker);
        return worker as unknown as Worker;
      },
      compute,
    });
    const onResult = vi.fn();
    ai.request({ fen: "old position" }, { onResult });
    ai.cancel();
    ai.request({ fen: "new position" }, { onResult });
    workers[0].result("stale");
    workers[0].onerror!();
    vi.runAllTimers();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    expect(workers[1].terminate).not.toHaveBeenCalled();
    expect(compute).not.toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
    workers[1].result("current");
    expect(onResult).toHaveBeenCalledExactlyOnceWith("current");
  });

  it("cancels fallback computation before switching to two humans", () => {
    vi.stubGlobal("Worker", undefined);
    const compute = vi.fn(() => "move");
    const onResult = vi.fn();
    const ai = useBoardAI({ createWorker: () => { throw Error("unavailable"); }, compute });
    ai.request({}, { onResult });
    ai.cancel();
    vi.runAllTimers();
    expect(compute).not.toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });
});
