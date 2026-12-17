import { contextBridge, ipcRenderer } from "electron";
export interface HostWidget { id: string; name: string; width: number; url: string }
export interface HostState {
  widgets: HostWidget[];
  errors: { dir: string; error: string }[];
  latest: Record<string, unknown>;
}
contextBridge.exposeInMainWorld("hud", {
  getState: (): Promise<HostState> => ipcRenderer.invoke("hud:state"),
  onData: (cb: (id: string, msg: unknown) => void): void => {
    ipcRenderer.on("hud:data", (_e, id: string, msg: unknown) => cb(id, msg));
  },
});
