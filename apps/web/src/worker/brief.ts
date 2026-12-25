import { briefMail, readBrief } from "../lib/brief"

/*
 * The form on /consulting (`/consulting/send`): checks what a reader sent, and emails it to the
 * owner with Cloudflare Email Sending. Nothing is stored and nothing is logged: the inbox is the
 * only copy. The reader gets no email from here, so nobody can use the form to write to others.
 */

/** Both addresses are also in `send_email` in wrangler.jsonc, which allows no others. */
const INBOX = "griko@nibras.co"
const SENDER = { email: "consulting@nibras.co", name: "nibras.co" }
/** Larger than the longest form, in bytes. */
const MOST = 16_384

const answer = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } })

export async function handleBrief(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST")
    return new Response("This address takes a form.", { status: 405, headers: { Allow: "POST" } })
  // Only the pages of this site send here. A script can send any Origin: this stops other sites.
  const origin = request.headers.get("Origin")
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== new URL(request.url).host)
    return answer(403, { error: "origin" })
  if (Number(request.headers.get("Content-Length") ?? MOST + 1) > MOST)
    return answer(413, { error: "size" })

  let sent: Record<string, unknown>
  try {
    sent = Object.fromEntries(await request.formData())
  } catch {
    return answer(400, { error: "form" })
  }
  // People do not see this field, and simple bots fill it. They get the usual answer.
  if (sent.website) return answer(200, { sent: true })

  const { brief, problems } = readBrief(sent)
  if (!brief) return answer(422, { problems })

  const { success } = await env.BRIEF_LIMIT.limit({
    key: request.headers.get("CF-Connecting-IP") ?? "local",
  })
  if (!success) return answer(429, { error: "limit" })

  const country = typeof request.cf?.country === "string" ? request.cf.country : ""
  try {
    await env.EMAIL.send({
      from: SENDER,
      to: INBOX,
      replyTo: brief.email,
      ...briefMail(brief, country),
    })
  } catch (error) {
    // The code says what failed. The words of the reader stay out of the logs.
    console.error("The form on /consulting did not send.", (error as { code?: string }).code)
    return answer(502, { error: "send" })
  }
  return answer(200, { sent: true })
}
