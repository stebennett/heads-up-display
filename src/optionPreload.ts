import { contextBridge, ipcRenderer } from "electron";

export interface OptionDescription {
  widgetName: string;
  label: string;
  help?: string;
  secret: boolean;
  value: string;
}

contextBridge.exposeInMainWorld("option", {
  describe: (): Promise<OptionDescription | null> => ipcRenderer.invoke("option:describe"),
  /** Resolves to an error message, or "" once saved. */
  save: (value: string): Promise<string> => ipcRenderer.invoke("option:save", value),
  cancel: (): void => ipcRenderer.send("option:cancel"),
});
