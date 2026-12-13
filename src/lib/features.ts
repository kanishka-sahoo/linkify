// Team defaults are additive. An explicit personal choice always wins.
export function shortcuts(
  pref: { tools: boolean; hideTools: boolean; studioPin: string } | undefined,
  teams: { tools: boolean; studioPin: boolean }[],
) {
  const inherited = teams.some((t) => t.tools)
  const qrTeam = teams.some((t) => t.studioPin)
  return {
    operations: !pref?.hideTools && (!!pref?.tools || inherited),
    inherited,
    qrTeam,
    studio: pref?.studioPin === 'show' || (pref?.studioPin !== 'hide' && qrTeam),
  }
}
