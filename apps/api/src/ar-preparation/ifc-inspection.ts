import { Worker } from "node:worker_threads";
import type { IfcImportMetadata } from "@smartsite/shared";

/** WASM parsing is isolated from the HTTP event loop. No client-supplied metadata is trusted. */
export function inspectIfcInWorker(bytes: Uint8Array): Promise<IfcImportMetadata> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      `
      const { parentPort, workerData } = require('node:worker_threads');
      import('@smartsite/shared/ifc').then(async ({ inspectIfc }) => {
        parentPort.postMessage(await inspectIfc(new Uint8Array(workerData)));
      }).catch(error => { throw error; });
    `,
      { eval: true, workerData: bytes, resourceLimits: { maxOldGenerationSizeMb: 512 } },
    );
    const timeout = setTimeout(() => {
      void worker.terminate();
      reject(new Error("Le délai d’analyse IFC a été dépassé."));
    }, 120_000);
    worker.once("message", (metadata: IfcImportMetadata) => {
      clearTimeout(timeout);
      resolve(metadata);
      void worker.terminate();
    });
    worker.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    worker.once("exit", (code) => {
      clearTimeout(timeout);
      // Rejection after resolve is harmless; exit without any message must never hang.
      reject(new Error(`Analyse IFC interrompue (code ${String(code)}).`));
    });
  });
}
