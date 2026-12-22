import { DurableObject } from "cloudflare:workers"

import {
  cleanPath,
  cleanSize,
  type Peer,
  readClient,
  REPLACED,
  type ServerMessage,
} from "../lib/live"

/*
 * Live visitors (`/live`): one Durable Object holds a WebSocket for each visitor of the site,
 * and passes what one says to the others. The protocol is in `src/lib/live.ts`.
 *
 * - The sockets hibernate: the object sleeps while nobody sends anything, and a sleeping object
 *   costs nothing. So it keeps no state in memory that matters. What it knows about a visitor
 *   is the attachment of the socket.
 * - It stores nothing. A line is gone when the next one comes.
 * - A pointer, a click and a line go to the visitors on the same page. Who is on the site goes
 *   to everyone.
 */

/** All visitors are in one object with this name. */
const ROOM = "site"
/** More visitors than this get no connection, and see the site as before. */
const MOST = 100
/** Messages that one visitor can send in a second. A browser sends 20 at most. */
const FAST = 60

const tagOfPath = (path: string) => `path:${path}`
const tagOfId = (id: string) => `id:${id}`

/** The Worker's part: check the request, name the visitor, and pass it to the object. */
export async function handleLive(request: Request, env: Env): Promise<Response> {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("This address is a WebSocket.", { status: 426 })
  }
  const url = new URL(request.url)
  // Only pages of this site connect. A script can send any Origin: this stops other sites.
  const origin = request.headers.get("Origin")
  if (!origin || new URL(origin).host !== url.host) return new Response(null, { status: 403 })

  const path = cleanPath(url.searchParams.get("path"))
  const key = url.searchParams.get("key") ?? ""
  if (!path || !/^[\w-]{16,64}$/.test(key)) return new Response(null, { status: 400 })

  // The id that the others see comes from a key that only this visitor has, so nobody can
  // take the place of another visitor.
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))
  const id = [...new Uint8Array(hash).slice(0, 6)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")

  const peer: Peer = {
    id,
    place: typeof request.cf?.country === "string" ? request.cf.country : "",
    path,
    ...cleanSize(url.searchParams.get("wide"), url.searchParams.get("high")),
    touch: url.searchParams.get("touch") === "1",
  }
  const inner = new URL("https://live/")
  inner.searchParams.set("peer", JSON.stringify(peer))
  return env.LIVE.getByName(ROOM).fetch(new Request(inner, { headers: request.headers }))
}

export class Live extends DurableObject<Env> {
  /** For each socket: the second, and the messages in it. Lost in sleep, which is fine. */
  private pace = new WeakMap<WebSocket, { second: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // The browser's heartbeat gets its answer without a wake of the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"))
  }

  override fetch(request: Request): Response {
    const peer = JSON.parse(new URL(request.url).searchParams.get("peer")!) as Peer
    const all = this.ctx.getWebSockets()
    if (all.length >= MOST) return new Response(null, { status: 503 })

    // The same visitor on a new page: the new socket takes the place of the old one.
    const before = this.ctx.getWebSockets(tagOfId(peer.id))

    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server, [tagOfId(peer.id), tagOfPath(peer.path)])
    server.serializeAttachment(peer)

    const peers = new Map<string, Peer>()
    for (const socket of all) {
      const other = socket.deserializeAttachment() as Peer | null
      if (other && other.id !== peer.id) peers.set(other.id, other)
    }
    this.send(server, { type: "hello", id: peer.id, peers: [...peers.values()] })
    this.tell(this.others(server), { type: "here", peer })
    for (const socket of before) socket.close(REPLACED, "replaced")

    return new Response(null, { status: 101, webSocket: client })
  }

  override webSocketMessage(socket: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== "string" || !this.inPace(socket)) return
    const peer = socket.deserializeAttachment() as Peer | null
    const message = readClient(data)
    if (!peer || !message) return

    if (message.type === "here") {
      const next: Peer = { ...peer, wide: message.wide, high: message.high }
      socket.serializeAttachment(next)
      this.tell(this.others(socket), { type: "here", peer: next })
      return
    }
    // Everything else is for the visitors on the same page.
    const near = this.ctx.getWebSockets(tagOfPath(peer.path)).filter((other) => other !== socket)
    this.tell(near, { ...message, id: peer.id })
  }

  override webSocketClose(socket: WebSocket, code: number) {
    this.leave(socket)
    try {
      socket.close(code === 1005 || code === 1006 ? 1000 : code)
    } catch {
      // It is closed already.
    }
  }

  override webSocketError(socket: WebSocket) {
    this.leave(socket)
  }

  /** A socket is gone. Its visitor is gone too, unless a newer socket took its place. */
  private leave(socket: WebSocket) {
    const peer = socket.deserializeAttachment() as Peer | null
    if (!peer) return
    const again = this.ctx.getWebSockets(tagOfId(peer.id)).some((other) => other !== socket)
    if (!again) this.tell(this.others(socket), { type: "gone", id: peer.id })
  }

  private others(socket: WebSocket) {
    return this.ctx.getWebSockets().filter((other) => other !== socket)
  }

  private tell(sockets: WebSocket[], message: ServerMessage) {
    const text = JSON.stringify(message)
    for (const socket of sockets) {
      try {
        socket.send(text)
      } catch {
        // A socket that is closing. Its own close tells the others.
      }
    }
  }

  private send(socket: WebSocket, message: ServerMessage) {
    this.tell([socket], message)
  }

  /** Whether this socket may send one more message in this second. */
  private inPace(socket: WebSocket) {
    const second = Math.floor(Date.now() / 1000)
    const pace = this.pace.get(socket)
    if (!pace || pace.second !== second) {
      this.pace.set(socket, { second, count: 1 })
      return true
    }
    pace.count += 1
    // A browser never sends this much: end the connection.
    if (pace.count > FAST * 5) socket.close(1008, "too fast")
    return pace.count <= FAST
  }
}
