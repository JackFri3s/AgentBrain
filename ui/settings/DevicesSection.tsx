import { useState } from "react";
import type { Device, PairingCode } from "../../schemas/device.ts";
import { createPairingCode, removeDevice } from "../shared/api-client.ts";
import { formatTime } from "../shared/format.ts";
import { useAction } from "../shared/use-action.ts";

interface Props {
  devices: Device[];
  deviceId: string;
  onChanged: () => void;
}

export function DevicesSection({ devices, deviceId, onChanged }: Props) {
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const { busy, error, run } = useAction();

  return (
    <section className="settings-group">
      <h2>Devices</h2>
      <ul className="devices">
        {devices.map((device) => (
          <li key={device.id}>
            <span>
              {device.name}
              <span className="muted">
                {device.id === deviceId
                  ? "This device"
                  : `Last opened ${new Date(device.lastSeenAt).toLocaleDateString()}`}
              </span>
            </span>
            {device.id !== deviceId && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (await run(() => removeDevice(device.id))) onChanged();
                }}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {pairing && (
        <div className="pairing-code">
          <code>{pairing.code}</code>
          <p className="muted">
            Open {window.location.origin} on the other device and enter this code. It works once,
            until {formatTime(pairing.expiresAt)}.
          </p>
        </div>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => run(async () => setPairing(await createPairingCode()))}
      >
        Add a device
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
