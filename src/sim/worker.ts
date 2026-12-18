// The simulation worker: the simulator runs here, so the page stays responsive however long a simulation takes, and a
// simulation can be cancelled by ending the worker.

import { Engine } from './engine';
import { createHandler } from './handler';
import type { WorkerRequest, WorkerResponse } from './protocol';

const scope = self as unknown as {
  postMessage(message: WorkerResponse): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

const load = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  // From the bytes rather than streaming, so that a static host with the wrong MIME type for .wasm still works.
  return Engine.load(await response.arrayBuffer());
};

const handle = createHandler(load, (message) => scope.postMessage(message));
scope.onmessage = (event) => void handle(event.data);
