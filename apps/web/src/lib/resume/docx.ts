import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  TextRun,
} from "docx"

import { SECTION_TITLES } from "./markdown"
import { allSkills, contactLinks, displayUrl, formatMonth, type Resume } from "./resume"

/*
 * `/resume.docx`: the resume as a Word file, for a job site that asks for one. It has the same
 * text and order as the page and the PDF (talks have no summary, as in the PDF).
 *
 * A job site reads the text out of the file, so the file is plain:
 * - One column of paragraphs. No tables, text boxes, headers or footers.
 * - A date follows its title on the same line.
 * - An address is text, not a link field: some tools drop the text of a link field.
 * - Section headings have the style "Heading 1", and bullets are a Word list.
 * - The font is Calibri, which Word has. The licensed site font cannot go into the file.
 */

export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const FONT = "Calibri"
/** Word counts font sizes in half points. */
const pt = (points: number) => points * 2
/** Word counts lengths in twentieths of a point. */
const mm = (millimetres: number) => Math.round((millimetres / 25.4) * 1440)

type Part = string | false | null | undefined

const line = (text: string, spacing?: { before?: number; after?: number }) =>
  new Paragraph({ spacing, children: [new TextRun(text)] })

const heading = (title: string) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "888888", space: 1 } },
    children: [new TextRun(title)],
  })

/** A title in bold, then its date, place or address, as one line of text. */
const head = (title: string, ...parts: Part[]) =>
  new Paragraph({
    keepNext: true,
    spacing: { before: 120 },
    children: [
      new TextRun({ text: title, bold: true }),
      ...parts.filter(Boolean).map((part) => new TextRun(` · ${part}`)),
    ],
  })

const bullet = (text: string) =>
  new Paragraph({ numbering: { reference: "bullets", level: 0 }, children: [new TextRun(text)] })

const labelled = (label: string, text: string) =>
  new Paragraph({ children: [new TextRun({ text: `${label}: `, bold: true }), new TextRun(text)] })

function body(resume: Resume): Paragraph[] {
  const { site, profile, experience, education, skills, projects, involvements, talks } = resume
  const updated = formatMonth(resume.updatedAt)
  const section = (title: string, paragraphs: Paragraph[]) =>
    paragraphs.length > 0 ? [heading(title), ...paragraphs] : []

  return [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(profile.name)] }),
    ...(profile.headline ? [line(profile.headline)] : []),
    line(
      [
        profile.location,
        profile.email,
        ...contactLinks(profile).map((link) => displayUrl(link.url)),
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    ...section(SECTION_TITLES.summary, profile.summary ? [line(profile.summary)] : []),
    ...section(
      SECTION_TITLES.experience,
      experience.flatMap((entry) => [
        head(`${entry.role} at ${entry.organization}`, entry.period, entry.location),
        ...entry.bullets.map(bullet),
        ...(entry.technologies.length > 0
          ? [line(`Technologies: ${entry.technologies.join(", ")}`)]
          : []),
        ...(entry.links.length > 0
          ? [line(`Links: ${entry.links.map((link) => displayUrl(link.url)).join(", ")}`)]
          : []),
      ]),
    ),
    ...section(
      SECTION_TITLES.projects,
      projects.flatMap((entry) => [
        head(
          `${entry.name}${entry.discontinued ? " (discontinued)" : ""}`,
          entry.role,
          entry.url && displayUrl(entry.url),
        ),
        ...(entry.summary ? [line(entry.summary)] : []),
        ...(entry.usage ? [line(entry.usage)] : []),
        ...entry.bullets.map(bullet),
        ...(entry.technologies.length > 0
          ? [line(`Technologies: ${entry.technologies.join(", ")}`)]
          : []),
      ]),
    ),
    ...section(SECTION_TITLES.skills, [
      ...skills.map((group) => labelled(group.name, group.skills.join(", "))),
      ...(skills.length > 0 && profile.languages.length > 0
        ? [labelled("Spoken languages", profile.languages.join(", "))]
        : []),
    ]),
    ...section(
      SECTION_TITLES.education,
      education.flatMap((entry) => [
        head(
          entry.field ? `${entry.degree} in ${entry.field}` : entry.degree,
          entry.school,
          entry.period,
        ),
        ...entry.bullets.map(bullet),
      ]),
    ),
    ...section(
      SECTION_TITLES.community,
      involvements.flatMap((entry) => [
        head(
          `${entry.role} at ${entry.organization}`,
          entry.year,
          entry.url && displayUrl(entry.url),
        ),
        ...(entry.summary ? [line(entry.summary)] : []),
        ...entry.bullets.map(bullet),
      ]),
    ),
    ...section(
      SECTION_TITLES.talks,
      talks.map((entry) => head(entry.title, entry.event, entry.date)),
    ),
    line(`${updated ? `Updated ${updated}. ` : ""}Latest version: ${displayUrl(site.url)}`, {
      before: 200,
    }),
  ]
}

/** The whole resume as a Word file. */
export async function resumeDocx(resume: Resume): Promise<ArrayBuffer> {
  const { profile, site } = resume
  const document = new Document({
    title: `${profile.name} – Resume`,
    creator: profile.name,
    lastModifiedBy: profile.name,
    subject: [`Resume of ${profile.name}`, profile.headline].filter(Boolean).join(", "),
    keywords: allSkills(resume.skills).join(", "),
    description: `${site.origin}/resume`,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: pt(10.5) },
          paragraph: { spacing: { line: 252 } },
        },
        title: {
          run: { font: FONT, size: pt(18), bold: true, color: "000000" },
          paragraph: { spacing: { after: 20 } },
        },
        heading1: {
          run: { font: FONT, size: pt(11), bold: true, allCaps: true, color: "000000" },
          paragraph: { keepNext: true, spacing: { before: 180, after: 40 } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 300, hanging: 180 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: mm(210), height: mm(297) },
            margin: { top: mm(14), bottom: mm(14), left: mm(16), right: mm(16) },
          },
        },
        children: body(resume),
      },
    ],
  })
  return Packer.toArrayBuffer(document)
}
