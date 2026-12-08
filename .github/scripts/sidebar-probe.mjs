/**
 * Sidebar endpoint probe (#1051). Builds nothing and asserts one thing: the sidebar groups options
 * under their own headings. The defect it guards against returned one section per option, so the
 * heading name repeated and every section id was an option id.
 *
 * Runs against a server started by the workflow; needs MESSAGE_OUTBOX_FILE for the sign-up code.
 */
import { readFileSync } from "node:fs"

const API = process.env.API_URL ?? "http://localhost:4000"
const OUTBOX = process.env.MESSAGE_OUTBOX_FILE
const PASSWORD = "Passw0rd!-sidebar-probe"

const post = async (path, body, token) => {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`POST ${path} ${res.status}: ${text.slice(0, 400)}`)
  return JSON.parse(text).data
}

const get = async (path, token) => {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } })
  const text = await res.text()
  if (!res.ok) throw new Error(`GET ${path} ${res.status}: ${text.slice(0, 400)}`)
  return JSON.parse(text).data
}

const codeFor = (email) => {
  if (!OUTBOX) throw new Error("MESSAGE_OUTBOX_FILE is not set")
  const lines = readFileSync(OUTBOX, "utf8").split("\n").filter(Boolean)
  for (const line of lines.reverse()) {
    const msg = JSON.parse(line)
    if (msg.kind === "otp" && String(msg.to ?? "").toLowerCase() === email.toLowerCase()) {
      return msg.code
    }
  }
  return null
}

const suffix = Math.random().toString(36).slice(2, 10)
const email = `sidebar-probe-${suffix}@example.com`

const challenge = await post("/api/auth/sign-up/send-otp", { identifier: email })
let code = null
for (let i = 0; i < 100 && !code; i += 1) {
  code = codeFor(email)
  if (!code) await new Promise((resolve) => setTimeout(resolve, 200))
}
if (!code) throw new Error("no OTP appeared in the outbox")

const verified = await post("/api/otp/verify", { challengeId: challenge.challengeId, code })
const auth = await post("/api/auth/sign-up", {
  identifier: email,
  name: "Sidebar Probe",
  password: PASSWORD,
  verificationToken: verified.verificationToken,
})
const token = auth.tokens.accessToken

const org = await post(
  "/api/organizations",
  {
    code: `sb-${suffix}`,
    name: "Sidebar Probe Org",
    defaultCurrency: "EGP",
    ownerUsername: `sb${suffix}`,
  },
  token
)
const orgId = org.id ?? org.organization?.id
if (!orgId) throw new Error("no organization id in the create response")

const sections = await get(`/api/organizations/${orgId}/sidebar`, token)
if (!Array.isArray(sections) || sections.length === 0) {
  throw new Error(`sidebar returned ${JSON.stringify(sections).slice(0, 200)}`)
}

const names = sections.map((section) => section.name)
const repeated = names.filter((name, index) => names.indexOf(name) !== index)
const optionIds = new Set(sections.flatMap((section) => section.options.map((option) => option.id)))
const headingIds = new Set(sections.map((section) => section.id))

const problems = []
if (repeated.length > 0) problems.push(`heading names repeat: ${[...new Set(repeated)].join(", ")}`)
for (const section of sections) {
  if (section.options.length === 0) problems.push(`section ${section.name} has no options`)
  for (const option of section.options) {
    if (option.id === section.id) problems.push(`section ${section.name} uses an option id as its id`)
  }
}
if (optionIds.size !== sections.flatMap((s) => s.options).length) {
  problems.push("an option appears under more than one section")
}

console.log(`sections ${sections.length}, headings ${headingIds.size}, options ${optionIds.size}`)
for (const section of sections) {
  console.log(`  ${section.name} (${section.id}): ${section.options.map((o) => o.name).join(", ")}`)
}
if (problems.length > 0) {
  console.error(`\nFAILED\n- ${problems.join("\n- ")}`)
  process.exit(1)
}
console.log("\nOK: every option sits under its own heading")
