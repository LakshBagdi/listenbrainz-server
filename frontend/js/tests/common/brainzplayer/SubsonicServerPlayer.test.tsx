import * as React from "react";
import { render } from "@testing-library/react";
import SubsonicServerPlayer from "../../../src/common/brainzplayer/SubsonicServerPlayer";
import NavidromePlayer from "../../../src/common/brainzplayer/NavidromePlayer";
import { searchForNavidromeTrack } from "../../../src/utils/utils";
import { searchSubsonicTrack } from "../../../src/utils/subsonic";
import GlobalAppContext, {
  defaultGlobalContext,
} from "../../../src/utils/GlobalAppContext";

const auth = {
  instance_url: "https://music.example.com/",
  username: "user",
  md5_auth_token: "token",
  salt: "salt",
};
const props = {
  playerPaused: false,
  onPlayerPausedChange: jest.fn(),
  onProgressChange: jest.fn(),
  onDurationChange: jest.fn(),
  onTrackInfoChange: jest.fn(),
  onTrackEnd: jest.fn(),
  onTrackNotFound: jest.fn(),
  handleError: jest.fn(),
  handleWarning: jest.fn(),
  handleSuccess: jest.fn(),
  onInvalidateDataSource: jest.fn(),
};

const listenFrom = (additionalInfo: Record<string, string>): Listen => ({
  listened_at: 42,
  track_metadata: {
    additional_info: additionalInfo,
    artist_name: "Artist",
    track_name: "Song",
  },
});

function mount() {
  const ref = React.createRef<SubsonicServerPlayer>();
  render(
    <GlobalAppContext.Provider
      value={{ ...defaultGlobalContext, subsonicAuth: auth }}
    >
      <SubsonicServerPlayer ref={ref} {...props} />
    </GlobalAppContext.Provider>
  );
  return ref.current!;
}

describe("SubsonicServerPlayer", () => {
  it("needs a server URL, token and salt", () => {
    expect(SubsonicServerPlayer.hasPermissions(auth)).toBe(true);
    expect(SubsonicServerPlayer.hasPermissions(undefined)).toBe(false);
    expect(
      SubsonicServerPlayer.hasPermissions({ ...auth, salt: undefined })
    ).toBe(false);
  });

  it.each(["gonic", "Supysonic", "airsonic-advanced"])(
    "recognises listens submitted by %s",
    (client) => {
      const listen = listenFrom({ submission_client: client });
      expect(SubsonicServerPlayer.isListenFromThisService(listen)).toBe(true);
      expect(NavidromePlayer.isListenFromThisService(listen)).toBe(false);
    }
  );

  it("leaves Navidrome and other listens to their own players", () => {
    const navidromeListen = listenFrom({ submission_client: "navidrome" });
    expect(SubsonicServerPlayer.isListenFromThisService(navidromeListen)).toBe(
      false
    );
    expect(NavidromePlayer.isListenFromThisService(navidromeListen)).toBe(true);
    expect(
      SubsonicServerPlayer.isListenFromThisService(
        listenFrom({ music_service: "spotify.com" })
      )
    ).toBe(false);
  });

  it("streams from the user's server without requiring CORS headers", () => {
    const player = mount();
    expect(player.audioRef.current!.hasAttribute("crossorigin")).toBe(false);
    const url = new URL(player.getStreamURL("track1"));
    expect(url.origin + url.pathname).toBe(
      "https://music.example.com/rest/stream"
    );
    expect(url.searchParams.get("id")).toBe("track1");
    expect(url.searchParams.get("u")).toBe("user");
    expect(url.searchParams.get("t")).toBe("token");
    expect(url.searchParams.get("s")).toBe("salt");
    expect(player.getTrackWebUrl()).toBe("https://music.example.com");
  });

  it("only shows cover art when the song has some", () => {
    const player = mount();
    const track = {
      id: "tr-1",
      title: "Test Song",
      artist: "Test Artist",
      album: "Unknown Album",
      albumId: "al-3",
      duration: 30,
    };
    expect(player.getTrackArtworkUrl(track)).toBeNull();
    const url = new URL(
      player.getTrackArtworkUrl({ ...track, coverArt: "al-3" })!
    );
    expect(url.pathname).toBe("/rest/getCoverArt");
    expect(url.searchParams.get("id")).toBe("al-3");
  });

  it("treats a Subsonic login error as an authentication error", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        "subsonic-response": {
          status: "failed",
          error: { code: 40, message: "Wrong username or password" },
        },
      }),
    });
    await expect(
      searchForNavidromeTrack(
        "https://music.example.com",
        "u=user&t=token&s=salt",
        "Song",
        "Artist"
      )
    ).rejects.toMatchObject({
      status: 401,
      message: "Search failed: Wrong username or password",
    });
  });

  describe("search", () => {
    const library = [
      { id: "1", title: "Test Song", artist: "Test Artist", album: "A" },
      { id: "2", title: "Test Song", artist: "Someone Else", album: "B" },
      { id: "3", title: "Other Song", artist: "Test Artist", album: "C" },
    ];
    // Same rule as gonic's search3: the whole query, with spaces as
    // wildcards, must match the title or the artist.
    const gonicSearch = jest.fn(async (url: string) => {
      const query = new URL(url).searchParams.get("query")!.toLowerCase();
      const pattern = new RegExp(query.split(/\s+/).join(".*"));
      const song = library.filter(
        (track) =>
          pattern.test(track.title.toLowerCase()) ||
          pattern.test(track.artist.toLowerCase())
      );
      return {
        ok: true,
        json: async () => ({
          "subsonic-response": { status: "ok", searchResult3: { song } },
        }),
      };
    });

    beforeEach(() => {
      gonicSearch.mockClear();
      global.fetch = gonicSearch as any;
    });

    it("finds the song on servers that search one field at a time", async () => {
      const track = await searchSubsonicTrack(
        "https://music.example.com",
        "u=user&t=token&s=salt&f=json",
        "Test Song",
        "Test Artist"
      );
      expect(track?.id).toBe("1");
      expect(gonicSearch).toHaveBeenCalledTimes(2);
      const lastUrl = new URL(gonicSearch.mock.calls[1][0]);
      expect(lastUrl.pathname).toBe("/rest/search3");
      expect(lastUrl.searchParams.get("query")).toBe("Test Song");
      expect(lastUrl.searchParams.get("u")).toBe("user");
    });

    it("only accepts a song whose title and artist both match", async () => {
      expect(
        await searchSubsonicTrack(
          "https://music.example.com",
          "u=user",
          "Test Song",
          "Nobody"
        )
      ).toBeNull();
      expect(
        await searchSubsonicTrack(
          "https://music.example.com",
          "u=user",
          "test song ",
          "TEST ARTIST"
        )
      ).toMatchObject({ id: "1" });
    });

    it("matches artist credits but not names that only start the same", async () => {
      const search = (artist: string, tracks: object[]) => {
        global.fetch = jest.fn().mockResolvedValue({
          ok: true,
          json: async () => ({
            "subsonic-response": {
              status: "ok",
              searchResult3: { song: tracks },
            },
          }),
        });
        return searchSubsonicTrack(
          "https://m.example.com",
          "u=u",
          "Song",
          artist
        );
      };
      const song = (id: string, artist: string) => ({
        id,
        title: "Song",
        artist,
      });
      expect(await search("AC", [song("1", "ACE")])).toBeNull();
      expect(await search("Artist", [song("2", "")])).toBeNull();
      expect(
        await search("Artist", [song("3", "Artist feat. Guest")])
      ).toMatchObject({ id: "3" });
      expect(
        await search("Artist & Band", [song("4", "Artist")])
      ).toMatchObject({ id: "4" });
      expect(await search("Beyoncé", [song("5", "Beyoncé")])).toMatchObject({
        id: "5",
      });
    });

    it("treats a Subsonic login error as an authentication error", async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          "subsonic-response": {
            status: "failed",
            error: { code: 40, message: "Wrong username or password" },
          },
        }),
      });
      await expect(
        searchSubsonicTrack(
          "https://music.example.com",
          "u=user",
          "Test Song",
          "Test Artist"
        )
      ).rejects.toMatchObject({
        status: 401,
        message: "Wrong username or password",
      });
    });
  });
});
