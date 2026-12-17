import { app, dialog, shell } from "electron";

const LOGIN_ITEMS_SETTINGS = "x-apple.systempreferences:com.apple.LoginItems-Settings.extension";

/**
 * Whether macOS opens the app at login. `undefined` when that can't be offered: a copy run from
 * source or from the mounted installer would leave macOS with a login item that soon breaks.
 */
export function opensAtLogin(): boolean | undefined {
  return app.isInApplicationsFolder() ? app.getLoginItemSettings().openAtLogin : undefined;
}

export function setOpensAtLogin(open: boolean): void {
  app.setLoginItemSettings({ openAtLogin: open });
  const { openAtLogin, status } = app.getLoginItemSettings();
  if (openAtLogin === open) return;
  if (status === "requires-approval") {
    void shell.openExternal(LOGIN_ITEMS_SETTINGS); // switched off there before, so only the user can allow it
    return;
  }
  dialog.showErrorBox("Open at login was not changed", "Change it in System Settings > General > Login Items & Extensions.");
}
