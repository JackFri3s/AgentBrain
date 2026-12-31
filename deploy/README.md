# Setting up the server from a phone

You need a small VPS, a Tailscale account and an Anthropic API key.

1. **Tailscale.** Install the app on your phone and sign in. In the
   [admin console](https://login.tailscale.com/admin/dns), turn on **MagicDNS** and
   **HTTPS Certificates**. Then create an auth key under Settings, Keys. Leave
   "Reusable" off and choose the shortest expiry.
2. **Setup code.** Make up a code of 12 or more characters. Use only letters and digits.
   You need it once, to pair your phone.
3. **Server.** Create one with **Ubuntu 24.04**, 2 CPU cores, 4 GB of memory and 40 GB of
   disk. Paste this into the field called "User data", "Cloud-init" or "Startup script",
   with your own two values:

   ```sh
   #!/bin/bash
   export TAILSCALE_KEY="tskey-auth-..."
   export SETUP_CODE="your-setup-code"
   curl -fsSL https://raw.githubusercontent.com/JackFri3s/AgentBrain/claude/fervent-goodall-8xnp6i/deploy/setup.sh | bash
   ```

4. **Open it.** Once `agentbrain` appears in the Tailscale app, wait a few more minutes.
   Then open `https://agentbrain.<your-tailnet>.ts.net` with Tailscale on, enter the
   setup code, and use your browser's "Add to Home Screen". If the installed app asks for
   a code again, create one in Settings, Devices.
5. **Connect Claude.** Save your API key in AgentBrain under Settings. Set a monthly spend
   limit in the [Claude Console](https://platform.claude.com) as well.
6. **Keep access.** In the Tailscale admin console, open the `agentbrain` machine and
   choose **Disable key expiry**. Otherwise it drops off your network after 180 days.

The firewall blocks everything except your Tailscale devices, including SSH from the
internet. If you get locked out, use the web console on your provider's site.

## Updates and backups

Install updates in AgentBrain under Settings, Updates. If a new version does not start, the
previous one and its data are put back. Claude starts a new chat after an update.

History is backed up daily to the server itself. That does not help if the server is lost, so
also turn on your provider's automatic server backups, or download a copy now and then.
Backups leave out your API key and paired devices.

To get back in with a new setup code, run this in your provider's web console as root:

```sh
SETUP_CODE="a-new-code" bash /opt/agentbrain/current/deploy/setup.sh
```
