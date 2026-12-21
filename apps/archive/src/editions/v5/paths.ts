export const BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/v5`

export const postDate = (date: string | null | undefined) =>
  date
    ? new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString("en", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : ""
