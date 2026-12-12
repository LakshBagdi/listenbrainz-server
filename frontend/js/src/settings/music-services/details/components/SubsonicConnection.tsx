import * as React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faServer } from "@fortawesome/free-solid-svg-icons";
import ServicePermissionButton from "./ExternalServiceButton";
import GlobalAppContext from "../../../../utils/GlobalAppContext";
import MusicServiceCard from "./MusicServiceCard";

type SubsonicCredentials = {
  host_url: string;
  username: string;
  password: string;
};

export default function SubsonicConnection({
  connected,
  userHasEmail,
}: {
  connected: boolean;
  userHasEmail: boolean;
}) {
  const { subsonicAuth, currentUser } = React.useContext(GlobalAppContext);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [editing, setEditing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const updateConnection = async (
    action: "connect" | "disconnect",
    credentials?: SubsonicCredentials
  ) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/settings/music-services/subsonic/${action}/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Token ${currentUser.auth_token}`,
          },
          body: JSON.stringify(credentials ?? {}),
        }
      );
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          result.error ?? "Could not update your Subsonic server connection."
        );
      }
      // Reload so the player picks up the new connection.
      window.location.reload();
    } catch (err) {
      setError(
        err.message || "Could not update your Subsonic server connection."
      );
      setBusy(false);
    }
  };

  const connect = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userHasEmail || busy || (connected && !editing)) return;
    const form = event.currentTarget;
    const getInput = (name: string) =>
      form.elements.namedItem(name) as HTMLInputElement;
    const passwordInput = getInput("password");
    const credentials = {
      host_url: getInput("host_url").value.trim(),
      username: getInput("username").value.trim(),
      password: passwordInput.value,
    };
    passwordInput.value = "";
    updateConnection("connect", credentials);
  };

  const readOnly = connected && !editing;

  return (
    <MusicServiceCard
      serviceId="subsonic"
      title="Subsonic"
      icon={
        <FontAwesomeIcon
          icon={faServer}
          color="#f39c12"
          className="service-icon"
        />
      }
      isConnected={connected}
    >
      <p>
        Play music from your own Subsonic-compatible server, such as gonic,
        Airsonic or Supysonic. For Navidrome, use the Navidrome option instead.
      </p>
      <p>
        Your browser plays music directly from your server, so use an https://
        address that your browser can reach. Browsers block http:// servers on
        secure sites.
      </p>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <form ref={formRef} onSubmit={connect}>
        <div className="flex flex-wrap" style={{ gap: "1em" }}>
          <div>
            <label className="form-label" htmlFor="subsonic-host-url">
              Server URL
            </label>
            <input
              id="subsonic-host-url"
              type="url"
              className="form-control"
              name="host_url"
              placeholder="https://music.example.com"
              defaultValue={subsonicAuth?.instance_url ?? ""}
              readOnly={readOnly}
              required
              disabled={busy || !userHasEmail}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="subsonic-username">
              Username
            </label>
            <input
              id="subsonic-username"
              type="text"
              className="form-control"
              name="username"
              defaultValue={subsonicAuth?.username ?? ""}
              autoComplete="off"
              readOnly={readOnly}
              required
              disabled={busy || !userHasEmail}
            />
          </div>
          {!readOnly && (
            <div>
              <label className="form-label" htmlFor="subsonic-password">
                Password
              </label>
              <input
                id="subsonic-password"
                className="form-control"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                disabled={busy || !userHasEmail}
              />
            </div>
          )}
          <div style={{ flex: 0, alignSelf: "end" }}>
            {editing ? (
              <button
                type="submit"
                className="btn btn-success"
                disabled={busy || !userHasEmail}
              >
                Save
              </button>
            ) : (
              <button
                type="button"
                className={`btn ${connected ? "btn-warning" : "btn-default"}`}
                disabled={busy || !userHasEmail || !connected}
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            )}
          </div>
          {editing && (
            <div style={{ flex: 0, alignSelf: "end" }}>
              <button
                type="button"
                className="btn btn-link"
                disabled={busy}
                onClick={() => {
                  formRef.current?.reset();
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
        <br />
        <div className="music-service-selection">
          <ServicePermissionButton
            service="subsonic"
            current={connected ? "listen" : "disable"}
            value="listen"
            title={
              connected
                ? "Connected to your Subsonic server"
                : "Connect to your Subsonic server"
            }
            details="Play music from your Subsonic server on ListenBrainz."
            disabled={busy || !userHasEmail}
            handlePermissionChange={() => formRef.current?.requestSubmit()}
          />
          <ServicePermissionButton
            service="subsonic"
            current={connected ? "listen" : "disable"}
            value="disable"
            title="Disable"
            details="You won't be able to listen to music on ListenBrainz using your Subsonic server."
            disabled={busy}
            handlePermissionChange={() => updateConnection("disconnect")}
          />
        </div>
      </form>
    </MusicServiceCard>
  );
}
