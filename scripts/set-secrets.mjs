#!/usr/bin/env node
// Asks for API keys one by one and writes them into .env. Never prints a secret value.
// Usage: npm run secrets   (Enter keeps the current value)
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const ENV = path.resolve(process.cwd(), ".env");
const PROMPTS = [
  { key: "ANTHROPIC_API_KEY", label: "Anthropic API key (console.anthropic.com → API keys)", hidden: true },
  { key: "BREVO_API_KEY", label: "Brevo API key (app.brevo.com → SMTP & API → API keys)", hidden: true },
  { key: "BREVO_FROM_EMAIL", label: "Brevo 'from' email (must be a verified sender in Brevo → Senders)", hidden: false },
  { key: "GITHUB_BOT_TOKEN", label: "GitHub token for the bot (contents, issues, pull requests, webhooks: read/write)", hidden: true },
  { key: "ELEVENLABS_API_KEY", label: "ElevenLabs API key (optional)", hidden: true },
  { key: "TAP_SECRET_KEY", label: "Tap TEST secret key, starts with sk_test_ (optional; without it payments use «دفع تجريبي»)", hidden: true },
];

if (!process.stdin.isTTY) {
  console.error("Run this in a terminal: npm run secrets");
  process.exit(1);
}
if (!fs.existsSync(ENV)) {
  const example = path.resolve(process.cwd(), ".env.example");
  fs.copyFileSync(example, ENV);
}

const readEnv = () => fs.readFileSync(ENV, "utf8");
const currentValue = (text, key) => {
  const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m ? m[1].replace(/^"(.*)"$/, "$1").trim() : "";
};
const formatValue = (v) => (/[\s#"'\\]/.test(v) ? `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : v);
const writeValue = (key, value) => {
  let text = readEnv();
  const line = `${key}=${formatValue(value)}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  text = re.test(text) ? text.replace(re, () => line) : `${text.replace(/\n?$/, "\n")}${line}\n`;
  fs.writeFileSync(ENV, text, { mode: 0o600 });
};

function ask(label, hidden) {
  return new Promise((resolve) => {
    process.stdout.write(label);
    if (!hidden) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
      rl.question("", (answer) => {
        rl.close();
        resolve(answer.trim());
      });
      return;
    }
    // Hidden input: raw mode, show one "•" per character, never echo the value.
    const stdin = process.stdin;
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener("data", onData);
          process.stdout.write("\n");
          resolve(value.trim());
          return;
        }
        if (ch === "\u0003") {
          stdin.setRawMode(false);
          process.stdout.write("\nCancelled. Nothing more was written.\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (ch >= " ") {
          value += ch;
          process.stdout.write("•");
        }
      }
    };
    stdin.on("data", onData);
  });
}

console.log("Paste each value and press Enter. Press Enter on its own to keep the current value.\n");
for (const p of PROMPTS) {
  const has = currentValue(readEnv(), p.key) !== "";
  const status = has ? " [already set — Enter keeps it]" : "";
  const answer = await ask(`${p.label}${status}\n${p.key}: `, p.hidden);
  if (answer) {
    writeValue(p.key, answer);
    console.log(`  ✓ ${p.key} saved\n`);
  } else {
    console.log(`  – ${p.key} ${has ? "kept" : "left empty"}\n`);
  }
}
console.log("Done. Values are stored in .env (not committed to git).");
