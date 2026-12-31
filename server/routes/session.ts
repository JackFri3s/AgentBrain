import { Hono } from "hono";
import { PairRequest, type Session } from "../../schemas/device.ts";
import type { AppDeps } from "../app.ts";
import { currentDevice, renewDeviceCookie, setDeviceCookie } from "../device-session.ts";

/** The only routes that work without a paired device. */
export function sessionRoutes({ devices, pairing, secureCookies }: AppDeps): Hono {
  const routes = new Hono();

  routes.get("/session", (c) => {
    const device = currentDevice(c, devices);
    if (device) {
      devices.markSeen(device.id);
      renewDeviceCookie(c, secureCookies);
    }
    const session: Session = { deviceId: device?.id ?? null };
    return c.json(session);
  });

  routes.post("/pair", async (c) => {
    const body = PairRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Enter the code and a device name." }, 400);
    const outcome = pairing.redeem(body.data.code);
    if (outcome === "paused") {
      return c.json({ error: "Too many wrong codes. Wait 15 minutes and try again." }, 429);
    }
    if (outcome === "wrong") {
      return c.json({ error: "That code is wrong, already used or expired." }, 403);
    }
    const { device, token } = devices.add(body.data.name);
    setDeviceCookie(c, token, secureCookies);
    const session: Session = { deviceId: device.id };
    return c.json(session);
  });

  return routes;
}
