export function responsivePanelState(input = {}) {
  const compact = Number(input.width) <= 900
  if (!compact) return { compact: false, leftCollapsed: Boolean(input.leftCollapsed), rightCollapsed: Boolean(input.rightCollapsed) }
  return {
    compact: true,
    leftCollapsed: input.compactOpen !== 'left',
    rightCollapsed: input.compactOpen !== 'right'
  }
}
