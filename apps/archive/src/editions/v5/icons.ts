/** Feather icons as react-icons 3.8 (`react-icons/fi`) rendered them. MIT, feathericons.com. */
const PATHS: Record<string, string> = {
  FiFeather:
    '<path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"></path><line x1="16" y1="8" x2="2" y2="22"></line><line x1="17.5" y1="15" x2="9" y2="15"></line>',
  FiCode:
    '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline>',
  FiBookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>',
  FiCircle: '<circle cx="12" cy="12" r="10"></circle>',
}

export function featherIcon(name: string | null | undefined, size: string | number = "1em") {
  const paths = PATHS[name ?? ""] ?? PATHS.FiCircle
  return `<svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" height="${size}" width="${size}" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`
}
