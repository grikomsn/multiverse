import type { APIRoute } from "astro"

import { getResume } from "../lib/resume/content"
import { DOCX_TYPE, resumeDocx } from "../lib/resume/docx"

/** The resume as a Word file, made in the build. `public/_headers` makes it a download. */
export const GET: APIRoute = async () =>
  new Response(await resumeDocx(await getResume()), { headers: { "Content-Type": DOCX_TYPE } })
