import { get as _get, isString } from "lodash";

export function hasSubsonicCredentials(user?: SubsonicUser): boolean {
  return Boolean(
    user?.instance_url && user.username && user.md5_auth_token && user.salt
  );
}

// Self-hosted servers usually leave music_service empty and send their name in submission_client.
export default function isListenFromSubsonicServer(
  listen: Listen | JSPFTrack,
  serverNames: string[]
): boolean {
  const additionalInfo = _get(listen, "track_metadata.additional_info");
  const labels = [
    _get(additionalInfo, "music_service"),
    _get(additionalInfo, "submission_client"),
  ];
  return labels.some(
    (label) =>
      isString(label) &&
      serverNames.some((name) => label.toLowerCase().includes(name))
  );
}

const normalize = (value: string) =>
  value.normalize("NFKC").trim().toLowerCase();

// "Artist" matches "Artist feat. Someone" or "Artist & Band", but not "Artistic".
const startsWithName = (full: string, name: string) =>
  full.startsWith(name) && /[^\p{L}\p{N}]/u.test(full.charAt(name.length));

const sameArtist = (a: string, b: string) =>
  a === b ||
  (b !== "" && startsWithName(a, b)) ||
  (a !== "" && startsWithName(b, a));

async function requestSubsonicSearch(
  instanceURL: string,
  authParams: string,
  query: string,
  signal?: AbortSignal
): Promise<SubsonicTrack[]> {
  const params = new URLSearchParams({
    query,
    songCount: "20",
    artistCount: "0",
    albumCount: "0",
  });
  const response = await fetch(
    `${instanceURL}/rest/search3?${params}&${authParams}`,
    { signal }
  );
  if (!response.ok) {
    throw Object.assign(new Error(`Search failed: HTTP ${response.status}`), {
      status: response.status,
    });
  }
  const subsonicResponse = (await response.json())?.["subsonic-response"];
  if (subsonicResponse?.status === "failed") {
    // Subsonic servers report errors with HTTP 200 and an error code.
    const code = subsonicResponse.error?.code;
    throw Object.assign(
      new Error(subsonicResponse.error?.message || "Search failed"),
      { status: [40, 41, 44].includes(code) ? 401 : 500 }
    );
  }
  const songs = subsonicResponse?.searchResult3?.song;
  return Array.isArray(songs) ? songs : [];
}

// Many servers (gonic, Supysonic) match the whole query against one field,
// so search by title as well and only accept a song whose title and artist match.
export async function searchSubsonicTrack(
  instanceURL: string,
  authParams: string,
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<SubsonicTrack | null> {
  const wantedTitle = normalize(title);
  const wantedArtist = normalize(artist);
  const findMatch = (tracks: SubsonicTrack[]) =>
    tracks.find((track) => {
      if (!track.id || !isString(track.title) || !isString(track.artist)) {
        return false;
      }
      return (
        normalize(track.title) === wantedTitle &&
        sameArtist(normalize(track.artist), wantedArtist)
      );
    }) ?? null;

  const match = findMatch(
    await requestSubsonicSearch(
      instanceURL,
      authParams,
      `${title} ${artist}`.trim(),
      signal
    )
  );
  if (match) return match;
  return findMatch(
    await requestSubsonicSearch(instanceURL, authParams, title, signal)
  );
}
