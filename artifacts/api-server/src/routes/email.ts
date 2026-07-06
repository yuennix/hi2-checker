import { Router } from "express";
import { CheckEmailBody } from "@workspace/api-zod";

const router = Router();

const KNOWN_DOMAINS = ["hi2.in", "telegmail.com"];

router.get("/domains", (_req, res) => {
  res.json({ domains: KNOWN_DOMAINS });
});

router.post("/check-email", async (req, res) => {
  const parsed = CheckEmailBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { prefix, recaptchaToken = "" } = parsed.data;
  const rawDomain = parsed.data.domain ?? "random";
  const domain =
    rawDomain === "random" || KNOWN_DOMAINS.includes(rawDomain)
      ? rawDomain
      : "random";

  if (!prefix || prefix.trim().length === 0) {
    res.status(400).json({ error: "prefix is required" });
    return;
  }

  const cleanPrefix = prefix.trim().toLowerCase();

  try {
    const formData = new URLSearchParams();
    formData.append("domain", domain);
    formData.append("prefix", cleanPrefix);
    formData.append("recaptcha", recaptchaToken ?? "");

    const response = await fetch("https://hi2.in/api/custom", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json, text/plain, */*",
        "user-agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_16 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/137.0.7151.107 Mobile/15E148 Safari/604.1",
        referer: "https://hi2.in/",
        origin: "https://hi2.in",
      },
      body: formData.toString(),
    });

    if (response.status === 429) {
      res.json({
        status: "rate_limited",
        prefix: cleanPrefix,
        email: null,
        domain: null,
        message: "Too many requests. Please wait a moment and try again.",
      });
      return;
    }

    const text = await response.text();
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(text);
    } catch {
      req.log.error({ text }, "Non-JSON response from hi2.in");
      res.json({
        status: "error",
        prefix: cleanPrefix,
        email: null,
        domain: null,
        message: "Unexpected response from hi2.in",
      });
      return;
    }

    if (response.status === 200 && data.email) {
      const fullEmail = data.email as string;
      const parts = fullEmail.split("@");
      res.json({
        status: "available",
        prefix: cleanPrefix,
        email: fullEmail,
        domain: parts[1] ?? null,
        message: `${fullEmail} is available`,
      });
      return;
    }

    if (response.status === 400) {
      const errorMsg = (data.error as string) ?? "";

      if (errorMsg.toLowerCase().includes("already taken")) {
        const emailMatch = errorMsg.match(/^(\S+@\S+)\s/);
        const takenEmail = emailMatch
          ? emailMatch[1]
          : `${cleanPrefix}@hi2.in`;
        const domainPart = takenEmail.includes("@")
          ? takenEmail.split("@")[1]
          : "hi2.in";
        res.json({
          status: "taken",
          prefix: cleanPrefix,
          email: takenEmail,
          domain: domainPart ?? null,
          message: `${takenEmail} is already taken`,
        });
        return;
      }

      if (errorMsg.toLowerCase().includes("recaptcha")) {
        const echoedDomain = domain === "random" ? null : domain;
        res.json({
          status: "unverifiable",
          prefix: cleanPrefix,
          email: echoedDomain ? `${cleanPrefix}@${echoedDomain}` : null,
          domain: echoedDomain,
          message:
            "reCAPTCHA could not be verified. Please complete the CAPTCHA and try again.",
        });
        return;
      }
    }

    res.json({
      status: "error",
      prefix: cleanPrefix,
      email: null,
      domain: null,
      message: (data.error as string) ?? "Unexpected error",
    });
  } catch (err) {
    req.log.error({ err }, "Error contacting hi2.in");
    res.json({
      status: "error",
      prefix: cleanPrefix,
      email: null,
      domain: null,
      message: "Could not reach hi2.in. Check your connection and try again.",
    });
  }
});

export default router;
