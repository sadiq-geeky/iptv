/**
 * Parses an M3U/M3U+ playlist string into an array of channel objects.
 */
export function parseM3U(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const channels = [];
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('#EXTINF:')) {
      current = {};
      // duration
      const durationMatch = line.match(/^#EXTINF:([-\d.]+)/);
      current.duration = durationMatch ? parseFloat(durationMatch[1]) : -1;

      // extract key="value" pairs
      const attrs = line.replace(/^#EXTINF:[-\d.]+/, '');
      const attrRegex = /([\w-]+)="([^"]*?)"/g;
      let m;
      while ((m = attrRegex.exec(attrs)) !== null) {
        current[m[1]] = m[2];
      }

      // channel name is after the last comma
      const commaIdx = line.lastIndexOf(',');
      if (commaIdx !== -1) {
        current.name = line.slice(commaIdx + 1).trim();
      }

      current.group = current['group-title'] || 'Uncategorized';
      current.logo = current['tvg-logo'] || '';
      current.id = current['tvg-id'] || '';
    } else if (line.startsWith('#')) {
      // skip other directives
    } else if (current) {
      current.url = line;
      channels.push(current);
      current = null;
    }
  }

  return channels;
}

/**
 * Build the M3U URL from IPTV credentials
 * Tries Xtream Codes API format → falls back to get.php
 */
export function buildM3UUrl(baseUrl, username, password) {
  const url = baseUrl.trim().replace(/\/$/, '');
  return `${url}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=ts`;
}

/**
 * Build Xtream Codes player API URL
 */
export function buildApiUrl(baseUrl, username, password, action = 'get_live_categories') {
  const url = baseUrl.trim().replace(/\/$/, '');
  return `${url}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&action=${action}`;
}

/**
 * Group channels by their group-title field
 */
export function groupChannels(channels) {
  const groups = {};
  for (const ch of channels) {
    const g = ch.group || 'Uncategorized';
    if (!groups[g]) groups[g] = [];
    groups[g].push(ch);
  }
  return groups;
}
