import type { Plugin } from "vite"

/**
 * The redirects of the site (`pages/[file].ts`) in `astro dev`. Live, Cloudflare reads them from
 * `_redirects`; the dev server does not know that file, so `/contact` was a 404 there. It
 * follows the plain rules only, not the ones with `*` or `:name`.
 */
export const devRedirects = (): Plugin => ({
  name: "dev-redirects",
  apply: "serve",
  configureServer(server) {
    let rules: Promise<Map<string, [to: string, status: number]>> | undefined
    const load = async (origin: string) => {
      const text = await (await fetch(`${origin}/_redirects`)).text()
      return new Map<string, [to: string, status: number]>(
        text
          .split("\n")
          .map((line) => line.split(" "))
          .filter(([from, to]) => from && to && !/[*:]/.test(from))
          .map(([from, to, status]): [string, [string, number]] => [
            from!,
            [to!, Number(status) || 302],
          ]),
      )
    }
    server.middlewares.use(async (request, response, next) => {
      const path = request.url?.split("?")[0] ?? ""
      // Only addresses of pages: no files, and nothing of Vite or Astro.
      if (request.method !== "GET" || !/^\/[a-z][a-z/-]*$/.test(path)) return next()
      try {
        const rule = (await (rules ??= load(`http://${request.headers.host}`))).get(path)
        if (!rule) return next()
        response.writeHead(rule[1] === 301 ? 302 : rule[1], { location: rule[0] }).end()
      } catch {
        rules = undefined
        next()
      }
    })
  },
})
