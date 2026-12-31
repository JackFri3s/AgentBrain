import { useCallback, useEffect, useState } from "react";
import type { Settings } from "../../schemas/device.ts";
import { fetchSettings } from "../shared/api-client.ts";
import { ApiKeySection } from "./ApiKeySection.tsx";
import { BackupsSection } from "./BackupsSection.tsx";
import { DevicesSection } from "./DevicesSection.tsx";
import "./settings.css";
import { UpdatesSection } from "./UpdatesSection.tsx";

export function SettingsPane({ deviceId }: { deviceId: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(
    () =>
      fetchSettings().then(
        (next) => {
          setSettings(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );
  useEffect(() => void reload(), [reload]);

  return (
    <section className="pane settings" aria-label="Settings">
      <div className="pane-head">
        <h2>Settings</h2>
      </div>
      <div className="settings-body">
        {failed && <p role="alert">Could not load settings.</p>}
        {settings && (
          <>
            <ApiKeySection hasKey={settings.hasKey} onChanged={reload} />
            <DevicesSection devices={settings.devices} deviceId={deviceId} onChanged={reload} />
            <BackupsSection />
            <UpdatesSection />
          </>
        )}
      </div>
    </section>
  );
}
