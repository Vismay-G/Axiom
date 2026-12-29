export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const platform = (uaData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
  return platform.includes('mac') || platform.includes('iphone') || platform.includes('ipad');
}

export function formatShortcut(key: string, compact = false): string {
  const mac = isMacPlatform();
  const cleanKey = key.toUpperCase();
  if (mac) {
    return compact ? `⌘${cleanKey}` : `Cmd+${cleanKey}`;
  }
  return compact ? `Ctrl ${cleanKey}` : `Ctrl+${cleanKey}`;
}

export function modKeyLabel(): string {
  return isMacPlatform() ? 'Cmd' : 'Ctrl';
}
