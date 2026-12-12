"""Playback-only connections to any Subsonic-compatible server, using the user's own server URL."""
import json
import logging
from urllib.parse import urlsplit

from data.model.external_service import ExternalServiceType
from listenbrainz.db import external_service_oauth
from listenbrainz.domain.external_service import ExternalServiceError, ExternalServiceAPIError
from listenbrainz.domain.subsonic import SubsonicClient, SubsonicError
from listenbrainz.webserver import db_conn

logger = logging.getLogger(__name__)


def normalize_server_url(url):
    """Keep the scheme, host and path of a server URL, and drop any query string or fragment."""
    parsed = urlsplit(url.strip())
    try:
        parsed.port
    except ValueError:
        raise ExternalServiceError("The server URL has an invalid port.") from None
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ExternalServiceError("Please enter the full server URL, starting with http:// or https://.")
    if parsed.username or parsed.password:
        raise ExternalServiceError("Please enter the server URL without a username or password in it.")
    path = parsed.path.rstrip("/")
    # People often paste the API address; we add /rest ourselves.
    if path.lower().endswith("/rest"):
        path = path[:-len("/rest")]
    return f"{parsed.scheme}://{parsed.netloc}{path}"


class SubsonicServerService:
    service = ExternalServiceType.SUBSONIC

    @staticmethod
    def auth_from_token(token):
        if not token:
            return {}
        return json.loads(token["access_token"])

    def get_user(self, user_id):
        return self.auth_from_token(external_service_oauth.get_token(db_conn, user_id, self.service))

    def connect_user(self, user_id, host_url, username, password):
        host_url = normalize_server_url(host_url)
        username = username.strip()
        if not username or not password:
            raise ExternalServiceError("Username and password are required.")
        token, salt = SubsonicClient.generate_token(password)
        # Store the reusable token pair, not the password.
        auth = {"instance_url": host_url, "username": username, "md5_auth_token": token, "salt": salt}
        client = SubsonicClient(host_url, "Subsonic server", logger=logger)
        try:
            client.request("ping", auth, user_id=user_id)
        except SubsonicError as error:
            if error.code in {41, 42}:
                raise ExternalServiceError(
                    "This server does not support Subsonic token login, so ListenBrainz cannot connect to it."
                ) from None
            if error.is_authentication_error:
                raise ExternalServiceError(
                    "Wrong username or password. Please check your Subsonic server credentials."
                ) from None
            raise ExternalServiceAPIError(str(error)) from None

        external_service_oauth.save_token(
            db_conn, user_id=user_id, service=self.service,
            access_token=json.dumps(auth), refresh_token=None, token_expires_ts=None,
            record_listens=False, scopes=[], external_user_id=username,
        )
        logger.info("Subsonic server connection saved user_id=%s", user_id)
        return auth

    def remove_user(self, user_id):
        external_service_oauth.delete_token(db_conn, user_id, self.service, remove_import_log=True)
