How ListenBrainz shows cover art
================================

Many people ask why a listen, a playlist track or a release shows a particular piece of cover art,
or why it shows none. This page explains how ListenBrainz chooses it.

Why cover art is tricky
-----------------------

A listen only tells us the artist, the track name and, sometimes, a release name. But one recording
can appear on many releases: the original album, a single, a deluxe edition, a compilation or a
re-issue. Each of these releases can have its own cover, or none at all.

Cover art in ListenBrainz comes from the `Cover Art Archive <https://coverartarchive.org>`_,
where images are attached to MusicBrainz releases. This leads to a few problems:

* Many releases have no images at all.
* A release can have images but none marked as the front cover.
* The release you listened to may be different from the release ListenBrainz matched your listen to.
* Several releases of the same album (a release group) can share one cover.

Because of this, there is no single correct answer, and ListenBrainz uses a short list of rules
instead. The rules are slightly different in a few places, which are listed further down.

Terms used on this page
^^^^^^^^^^^^^^^^^^^^^^^

Release MBID
    The MusicBrainz ID of one specific release, such as a particular CD or digital release.

Release group MBID
    The MusicBrainz ID that groups together all the releases of the same album or single.

Submitted release
    The release MBID that was sent along with the listen by the app that submitted it.
    See :doc:`json` for how listens are submitted.

Matched release
    The release ListenBrainz found by matching the listen to MusicBrainz. It can be different from
    the submitted release. The match includes ``caa_id`` and ``caa_release_mbid``, which
    identify a Cover Art Archive image and the release it belongs to.

How a listen gets its cover art
-------------------------------

Listens are shown as cards in your profile, the feed and other lists. The player at the bottom of
the page uses the same rules.

ListenBrainz goes through these steps and uses the first image it finds:

1. **Spotify.** If the listen is from Spotify and you have connected your Spotify account to
   ListenBrainz with the permissions needed for playback, ListenBrainz asks Spotify for the album image.
2. **The submitted release.** If the listen has a submitted release, ListenBrainz asks the Cover Art Archive for its
   front cover. If the release has no images at all, ListenBrainz tries the cover of its release group.
   If the release has images but none of them is a front cover, this step finds nothing and
   ListenBrainz moves on to step 3.
3. **The matched release.** If ListenBrainz matched the listen to a release that has a cover, that cover is used.
4. **The matched release group.** If there is still nothing, ListenBrainz asks for the front cover of the matched
   release group.
5. **YouTube.** If the listen is from YouTube, the video thumbnail is used as a last resort, because
   thumbnails are usually lower quality than real cover art.

If no image is found, the card shows an icon instead:

* If a release is known, a button to add cover art to that release on MusicBrainz.
* If you are logged in and the listen has not been matched to MusicBrainz yet, a button to link the listen
  with MusicBrainz.
* If only a recording or release group is known, an image icon that links to the track or album page.
* Otherwise a plain image icon.

Good to know
^^^^^^^^^^^^

* Images are loaded by your browser from the Cover Art Archive and archive.org. They are not stored
  on ListenBrainz servers.
* Your browser remembers the results of its Cover Art Archive lookups for up to seven days.
  A cover you have just added on MusicBrainz might therefore take a while to appear.
* If your browser asks sites to save data, listen thumbnails are not loaded.
* If an image fails to load, the card shows a warning icon instead.

Where ListenBrainz does something different
-------------------------------------------

Playlist tracks
^^^^^^^^^^^^^^^

Playlist tracks use the same cards as listens, but a playlist track has no submitted release and no
release group, so steps 2 and 4 above never apply. The cover comes from the ``caa_id`` and
``caa_release_mbid`` that the server provides for the recording (step 3). Steps 1 and 5 only apply if the track
has a Spotify or YouTube link.

This means the same recording can show one cover in your listens, where the release you submitted is
used, and a different cover in a playlist.

Playlist cover
^^^^^^^^^^^^^^

The picture at the top of a playlist page is separate from the track thumbnails. ListenBrainz builds it as a grid
from the covers of the tracks in the playlist:

* Tracks without cover art are skipped.
* If several tracks share the same cover, it is used once.
* The grid layout is picked automatically based on how many different covers there are. The playlist owner
  can choose a different layout when editing the playlist.

If none of the tracks has a cover, a placeholder is shown.

Fresh releases
^^^^^^^^^^^^^^

The Fresh Releases page starts from the cover the server found for each release. That is the front cover of the release itself, or
the cover of another release in the same release group if it has none. If the server found nothing, your browser
asks the Cover Art Archive for the release, like step 2 above, and then for the release group. Here, if the release
has images but none is a front cover, the first image is used.

Album and track pages
^^^^^^^^^^^^^^^^^^^^^

* An **album page** uses the cover the server found for the release group. If there is none, your browser asks the
  Cover Art Archive for the front cover of the release group.
* A **track page** only uses the cover the server found for the recording. If there is none, no cover is shown.

Other pages
^^^^^^^^^^^

Pages such as Year in Music and collections use the ``caa_id`` and ``caa_release_mbid`` provided by the
server and build the image link from them. They do not look for other covers.

Fixing missing or wrong cover art
---------------------------------

* To add a cover, upload it to the release on MusicBrainz and mark it as the front cover.
* If a listen is not matched to MusicBrainz, use the link button on the listen to match it.
* After a change, it can take some time before ListenBrainz shows the new cover.
