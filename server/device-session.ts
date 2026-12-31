import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { Device } from "../schemas/device.ts";
import type { DeviceStore } from "../storage/device-store.ts";

export type DeviceEnv = { Variables: { device: Device } };

const COOKIE = "agentbrain_device";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // the longest browsers allow

export function currentDevice(c: Context, devices: DeviceStore): Device | null {
  const token = getCookie(c, COOKIE);
  return token ? devices.findByToken(token) : null;
}

export function setDeviceCookie(c: Context, token: string, secure: boolean): void {
  const options = { httpOnly: true, sameSite: "Strict", path: "/", secure } as const;
  setCookie(c, COOKIE, token, { ...options, maxAge: MAX_AGE_SECONDS });
}

/** Called on each app start, so a device in regular use never has to pair again. */
export function renewDeviceCookie(c: Context, secure: boolean): void {
  const token = getCookie(c, COOKIE);
  if (token) setDeviceCookie(c, token, secure);
}

export function requireDevice(devices: DeviceStore): MiddlewareHandler<DeviceEnv> {
  return async (c, next) => {
    const device = currentDevice(c, devices);
    if (!device) return c.json({ error: "This device is not paired." }, 401);
    c.set("device", device);
    await next();
  };
}

/** Stops other websites open in the same browser from sending requests here. */
export const sameOriginOnly: MiddlewareHandler = async (c, next) => {
  const site = c.req.header("sec-fetch-site");
  if (c.req.method !== "GET" && site !== undefined && site !== "same-origin") {
    return c.json({ error: "Request came from another site." }, 403);
  }
  await next();
};
