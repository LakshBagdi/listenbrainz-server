import { faServer } from "@fortawesome/free-solid-svg-icons";
import isListenFromSubsonicServer, {
  hasSubsonicCredentials,
  searchSubsonicTrack,
} from "../../utils/subsonic";
import { dataSourcesInfo } from "../../settings/brainzplayer/BrainzPlayerSettings";
import SubsonicPlayer from "./SubsonicPlayer";

export const subsonicServerNames = [
  "subsonic",
  "airsonic",
  "gonic",
  "supysonic",
];

export default class SubsonicServerPlayer extends SubsonicPlayer {
  static hasPermissions = hasSubsonicCredentials;

  static isListenFromThisService(listen: Listen | JSPFTrack): boolean {
    return isListenFromSubsonicServer(listen, subsonicServerNames);
  }

  public name = "subsonic";
  public serviceLabel = "Subsonic";
  public icon = faServer;
  public iconColor = dataSourcesInfo.subsonic.color;
  // Servers differ in CORS support, so play media without requiring CORS headers.
  protected audioCrossOrigin: "anonymous" | undefined = undefined;

  getUser = () => this.context.subsonicAuth;

  // Only ask for cover art when the server says the song has some.
  getTrackArtworkUrl = (
    track?: SubsonicTrack & { coverArt?: string }
  ): string | null => {
    const auth = this.getAuthParams();
    if (!track?.coverArt || !auth) return null;
    return this.subsonicURL(this.getInstanceURL(), "getCoverArt", auth, {
      id: track.coverArt,
    });
  };

  // The Subsonic API has no standard web page for a song, so link to the server.
  getTrackWebUrl = (): string => {
    try {
      return this.getInstanceURL();
    } catch (error) {
      return "";
    }
  };

  searchTrack = (trackName: string, artistName: string, signal: AbortSignal) =>
    searchSubsonicTrack(
      this.getInstanceURL(),
      this.getAuthParamsString(),
      trackName,
      artistName,
      signal
    );
}
